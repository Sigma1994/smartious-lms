const router = require('express').Router();
const { senderFrom } = require('../lib/composedEmail');
const { teachersWhere, isTeacher } = require('../lib/teachers');
const GroupRoom = require('../models/GroupRoom');
const User   = require('../models/User');
const Teacher = require('../models/Teacher');
const { auth, requireRole } = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const { sendVerificationEmail, sendTeacherMemoEmail } = require('../services/emailService');
const { sendWelcomeEmail, sendPasswordResetByAdminEmail } = require('../lib/email');
const { sendAdmissionPack } = require('../lib/admissionPack');

// ── Avatar upload setup ───────────────────────────────────
// Uses in-memory multer + Cloudflare R2 (same proven path as
// communication attachments), NOT Cloudinary — that module is not
// installed on the server and made this endpoint 503. Wrapped
// defensively so a missing multer never crashes the server at boot:
// the endpoint degrades to a clear message and every other
// /api/users route keeps working.
let uploadAvatar = null;
let avatarUploadError = null;
try {
  const multer = require('multer');
  uploadAvatar = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },   // 5 MB cap
    fileFilter: (req, file, cb) => {
      if (/^image\/(jpe?g|png|webp|gif)$/i.test(file.mimetype)) return cb(null, true);
      cb(new Error('Please choose a JPG, PNG, WEBP or GIF image.'));
    },
  });
} catch (e) {
  avatarUploadError = e.message;
  console.error('[users] avatar upload disabled —', e.message);
}

// Push an image buffer to R2, returning a public URL. Falls back to
// a base64 data URL if R2 is not configured, so uploads still work
// in every environment (the avatar field simply stores the data URL).
async function storeAvatarBuffer(file) {
  try {
    const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
    const { v4: uuid } = require('uuid');
    if (!process.env.R2_ACCOUNT_ID || !process.env.R2_BUCKET_NAME) throw new Error('R2 not configured');
    const s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
    });
    const ext = (file.originalname || 'img').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const key = `avatars/${Date.now()}-${uuid()}.${ext}`;
    await s3.send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key, Body: file.buffer, ContentType: file.mimetype }));
    return `${(process.env.R2_PUBLIC_URL || '').replace(/\/+$/, '')}/${key}`;
  } catch (e) {
    console.warn('[users avatar] R2 unavailable, using data URL:', e.message);
    return `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
  }
}

// ─────────────────────────────────────────────────────────
// HELPER: Sync a student's GroupRoom enrollments based on
// their curriculum + gradeLevel + subjects.
// Adds to rooms they now match, removes from rooms they don't.
// ─────────────────────────────────────────────────────────
async function syncStudentEnrollments(studentId) {
  const student = await User.findById(studentId);
  if (!student || student.role !== 'student' || !student.isActive) {
    return { matched: 0, addedTo: 0, removedFrom: 0 };
  }

  // Find rooms matching this student's enrollment criteria
  const matchingRooms = await GroupRoom.find({
    status: 'Active',
    curriculum: student.curriculum,
    grade: student.gradeLevel,
    subject: { $in: student.subjects || [] },
  }).select('_id students');

  const matchingIds = matchingRooms.map(r => r._id.toString());

  // Find rooms where this student is currently enrolled (any room)
  const currentRooms = await GroupRoom.find({
    students: student._id,
  }).select('_id');

  const currentIds = currentRooms.map(r => r._id.toString());

  // Add to: rooms they match but aren't in
  const toAdd = matchingIds.filter(id => !currentIds.includes(id));
  // Remove from: rooms they're in but don't match anymore
  const toRemove = currentIds.filter(id => !matchingIds.includes(id));

  if (toAdd.length > 0) {
    await GroupRoom.updateMany(
      { _id: { $in: toAdd } },
      { $addToSet: { students: student._id } }
    );
  }
  if (toRemove.length > 0) {
    await GroupRoom.updateMany(
      { _id: { $in: toRemove } },
      { $pull: { students: student._id } }
    );
  }

  return {
    matched: matchingIds.length,
    addedTo: toAdd.length,
    removedFrom: toRemove.length,
  };
}

// Validation helper for role-specific fields
// Fill in defaults for a NEW account. On an update the body only holds
// the fields being changed, so defaulting there wiped data: saving a
// teacher's profile emptied their subjects, and editing a student
// without sending the plan reset them to Basic.
function validateRoleFields(user, role, { creating = true } = {}) {
  const errors = [];
  if (!creating) {
    if (user.subjects !== undefined && !Array.isArray(user.subjects)) user.subjects = [];
    return errors;
  }

  switch(role.toLowerCase()) {
    case 'student':
      if (!user.plan) user.plan = 'Basic';
      if (!Array.isArray(user.subjects)) {
        user.subjects = [];
      }
      break;
    case 'teacher':
      if (!Array.isArray(user.subjects)) {
        user.subjects = [];
      }
      if (!user.plan) user.plan = 'Staff';
      break;
    case 'parent':
      if (!user.plan) user.plan = 'Basic';
      break;
    case 'admin':
      if (!user.plan) user.plan = 'Staff';
      break;
  }

  return errors;
}

// GET /stats — Get total user count for sidebar badge
router.get('/stats', auth, requireRole('admin', 'ops_manager', 'dos', 'accountant', 'sales'), async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    res.json({ success: true, totalUsers });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// GET /programmes-summary — students per programme (live), and for the
// Principal and Finance this year's invoiced and paid totals per programme.
const PROGRAMMES = ['Homeschool', 'Tuition', 'IUFP', 'Study Abroad', 'Pre-University'];
router.get('/programmes-summary', auth, requireRole('admin', 'ops_manager', 'dos', 'accountant', 'sales'), async (req, res) => {
  try {
    const counts = await User.aggregate([
      { $match: { role: 'student' } },
      { $group: { _id: { programme: { $ifNull: ['$programme', ''] }, active: { $ne: ['$isActive', false] } }, n: { $sum: 1 } } },
    ]);
    const yearStart = new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
    const rows = [...PROGRAMMES, ''].map(programme => ({
      programme,
      active: counts.filter(c => c._id.programme === programme && c._id.active).reduce((a, c) => a + c.n, 0),
      inactive: counts.filter(c => c._id.programme === programme && !c._id.active).reduce((a, c) => a + c.n, 0),
      newThisYear: 0,
    }));
    const fresh = await User.aggregate([
      { $match: { role: 'student', createdAt: { $gte: yearStart } } },
      { $group: { _id: { $ifNull: ['$programme', ''] }, n: { $sum: 1 } } },
    ]);
    fresh.forEach(f => { const r = rows.find(x => x.programme === f._id); if (r) r.newThisYear = f.n; });

    let fees = null;
    if (['admin', 'accountant'].includes(req.user.role)) {
      const Invoice = require('../models/Invoice');
      fees = await Invoice.aggregate([
        { $match: { issueDate: { $gte: yearStart }, status: { $in: ['sent', 'paid', 'overdue'] } } },
        { $lookup: { from: 'users', localField: 'studentId', foreignField: '_id', as: 'student' } },
        { $group: {
          _id: { programme: { $ifNull: [{ $first: '$student.programme' }, ''] }, currency: '$currency' },
          invoiced: { $sum: '$totalDue' },
          // A paid invoice counts in full (older ones have no paidAmount); part-payments on open ones count as paid so far.
          paid: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, { $cond: [{ $gt: ['$paidAmount', 0] }, '$paidAmount', '$totalDue'] }, { $ifNull: ['$paidAmount', 0] }] } },
          count: { $sum: 1 },
        } },
        { $project: { _id: 0, programme: '$_id.programme', currency: '$_id.currency', invoiced: 1, paid: 1, count: 1 } },
      ]);
    }
    res.json({ success: true, programmes: rows, fees, since: yearStart });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// GET all users (admin only) with advanced search and filtering
router.get('/', auth, requireRole('admin', 'ops_manager', 'teacher'), async (req, res) => {
  try {
    const { search, role, curriculum, view } = req.query;
    // Clean archive: the working list never shows archived accounts;
    // view=archived returns exactly them for the Archived tab.
    let query = view === 'archived' ? { archived: true } : { archived: { $ne: true } };

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    if (role && role !== 'All Roles') {
      query.role = role.toLowerCase();
    }

    if (curriculum && curriculum !== 'All') {
      query.curriculum = curriculum;
    }

    // Teachers see only workable accounts: paused (on break) and
    // deactivated users stay off the teacher portal entirely.
    // Admin and ops keep the full working list for management.
    if (req.user.role === 'teacher') {
      query.onBreak = { $ne: true };
      query.isActive = { $ne: false };
    }

    const users = await User.find(query)
      .select('-password')
      .populate('subjects', 'subjectName curriculum')
      .populate('teachingSpecialties.subjectId', 'subjectName')
      .sort('-createdAt')
      .limit(200);

    res.json({ success: true, users });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// GET student by admission number (for parent linking in admin form)
router.get('/students/by-admission/:admissionNumber', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const { admissionNumber } = req.params;
    if (!admissionNumber) {
      return res.status(400).json({ success: false, message: 'Admission number is required' });
    }
    const student = await User.findOne({
      role: 'student',
      admissionNumber: admissionNumber.trim(),
    }).select('_id firstName lastName email curriculum gradeLevel admissionNumber');

    if (!student) {
      return res.status(404).json({ success: false, message: 'No student found with admission number ' + admissionNumber });
    }
    res.json({ success: true, student });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// GET all students (for parent selection)
router.get('/students/list', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const students = await User.find({ role: 'student', archived: { $ne: true } })
      .select('_id firstName lastName email curriculum grade gradeLevel subjects admissionNumber programme deliveryMode isActive status')
      .sort('-createdAt')
      .limit(500);
    res.json({ success: true, students });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// GET all teachers (for allocations)
router.get('/teachers/list', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const teachers = await User.find(teachersWhere())
      .select('_id firstName lastName email phone curriculum subjects createdAt status isActive isOnLeave leaveStartDate leaveEndDate jobTitle teacherCategory avatar bio yearsOfExperience teachingSpecialties statusReason sentEmails')
      .sort('firstName')
      .limit(500);
    res.json({ success: true, teachers });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// ═════════════════════════════════════════════════════════
// MY PROFILE — every member of staff edits their own profile.
// The admin-only routes below (/:id, /:id/avatar) must not be used
// for this: the Settings page used to call /users/me, which fell
// through to /:id with id "me" and failed.
// Registered before any /:id route so "me" is never read as an id.
// ═════════════════════════════════════════════════════════
const { TEAM_ROLES, teamTitle } = require('../constants/qa');
const SELF_FIELDS = 'firstName lastName email phone avatar bio jobTitle role teacherCategory qualifications certifications specializations yearsOfExperience dateOfBirth homeAddress defaultMeetingLink emailPrefs createdAt lastLogin';
const meView = (u) => ({ ...u, teamTitle: teamTitle(u) });

router.get('/me', auth, requireRole(...TEAM_ROLES), async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select(SELF_FIELDS).lean();
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    return res.json({ success: true, data: { user: meView(user) } });
  } catch (e) {
    console.error('[users me]', e.message);
    return res.status(500).json({ success: false, message: 'Could not load your profile.' });
  }
});

router.patch('/me', auth, requireRole(...TEAM_ROLES), async (req, res) => {
  try {
    const b = req.body || {};
    const set = {};
    const text = (v, max) => String(v ?? '').trim().slice(0, max);
    const list = (v) => (Array.isArray(v) ? v : String(v || '').split('\n'))
      .map(x => String(x).trim()).filter(Boolean).slice(0, 30).map(x => x.slice(0, 200));
    if (b.firstName !== undefined) {
      if (!text(b.firstName, 60)) return res.status(400).json({ success: false, message: 'First name is required.' });
      set.firstName = text(b.firstName, 60);
    }
    if (b.lastName !== undefined) {
      if (!text(b.lastName, 60)) return res.status(400).json({ success: false, message: 'Last name is required.' });
      set.lastName = text(b.lastName, 60);
    }
    if (b.phone !== undefined) set.phone = text(b.phone, 40);
    if (b.bio !== undefined) set.bio = text(b.bio, 1500);
    if (b.jobTitle !== undefined) set.jobTitle = text(b.jobTitle, 80);
    if (b.homeAddress !== undefined) set.homeAddress = text(b.homeAddress, 500);
    if (b.qualifications !== undefined) set.qualifications = list(b.qualifications);
    if (b.certifications !== undefined) set.certifications = list(b.certifications);
    if (b.specializations !== undefined) set.specializations = list(b.specializations);
    if (b.yearsOfExperience !== undefined) set.yearsOfExperience = Math.max(0, Math.min(70, parseInt(b.yearsOfExperience, 10) || 0));
    if (b.dateOfBirth !== undefined) {
      const d = b.dateOfBirth ? new Date(b.dateOfBirth) : null;
      set.dateOfBirth = d && !isNaN(d.getTime()) ? d : null;
    }
    if (b.defaultMeetingLink !== undefined) {
      const u = text(b.defaultMeetingLink, 500);
      if (u && !/^https:\/\//i.test(u)) return res.status(400).json({ success: false, message: 'The meeting link must start with https://' });
      set.defaultMeetingLink = u;
    }
    const user = await User.findByIdAndUpdate(req.user._id, { $set: set }, { new: true, runValidators: true }).select(SELF_FIELDS).lean();
    return res.json({ success: true, message: 'Profile saved.', data: { user: meView(user) } });
  } catch (e) {
    console.error('[users me patch]', e.message);
    return res.status(500).json({ success: false, message: 'Could not save your profile.' });
  }
});

router.post('/me/avatar', auth, requireRole(...TEAM_ROLES), (req, res) => {
  if (!uploadAvatar) {
    return res.status(503).json({ success: false, message: 'Image upload is unavailable on the server: ' + (avatarUploadError || 'upload module not installed.') });
  }
  // Accept the image under "file" or "avatar".
  uploadAvatar.any()(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message });
    const file = (req.files || [])[0];
    if (!file) return res.status(400).json({ success: false, message: 'Choose an image to upload.' });
    try {
      const avatar = await storeAvatarBuffer(file);
      await User.updateOne({ _id: req.user._id }, { $set: { avatar } });
      return res.json({ success: true, message: 'Profile photo updated.', data: { avatar, avatarUrl: avatar } });
    } catch (e) {
      console.error('[users me avatar]', e.message);
      return res.status(500).json({ success: false, message: 'Could not save your photo.' });
    }
  });
});

router.delete('/me/avatar', auth, requireRole(...TEAM_ROLES), async (req, res) => {
  try {
    await User.updateOne({ _id: req.user._id }, { $set: { avatar: '' } });
    return res.json({ success: true, message: 'Profile photo removed.' });
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Could not remove your photo.' });
  }
});


// POST /api/users/avatar — upload a profile image and get a URL back
// WITHOUT needing a user to exist yet. This is what the create form
// uses: admin picks a file, we return the URL, the form includes it
// in the create payload. No pasting required.
router.post('/avatar', auth, requireRole('admin', 'ops_manager'), (req, res) => {
  if (!uploadAvatar) {
    return res.status(503).json({ success: false, message: 'Image upload is unavailable on the server: ' + (avatarUploadError || 'upload module not installed.') });
  }
  uploadAvatar.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message || 'Upload failed.' });
    if (!req.file) return res.status(400).json({ success: false, message: 'No file received.' });
    try {
      const url = await storeAvatarBuffer(req.file);
      return res.json({ success: true, message: 'Image uploaded.', data: { avatar: url, url } });
    } catch (e) {
      console.error('[users avatar upload]', e.message);
      return res.status(500).json({ success: false, message: 'Could not process the image. Try again.' });
    }
  });
});

// POST /api/users/:id/avatar — upload a profile image for an existing
// user and save it to their record in one step (used when editing).
router.post('/:id/avatar', auth, requireRole('admin', 'ops_manager'), (req, res) => {
  if (!uploadAvatar) {
    return res.status(503).json({ success: false, message: 'Image upload is unavailable on the server: ' + (avatarUploadError || 'upload module not installed.') });
  }
  uploadAvatar.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message || 'Upload failed.' });
    if (!req.file) return res.status(400).json({ success: false, message: 'No file received.' });
    try {
      const avatar = await storeAvatarBuffer(req.file);
      const user = await User.findByIdAndUpdate(req.params.id, { $set: { avatar } }, { new: true }).select('-password');
      if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
      return res.json({ success: true, message: 'Avatar updated.', data: { avatar } });
    } catch (e) {
      console.error('[users avatar save]', e.message);
      return res.status(500).json({ success: false, message: 'Failed to save avatar.' });
    }
  });
});

// GET /api/users/teachers/qualified?subjectId=...&curriculum=...
// Returns active teachers whose teachingSpecialties include this
// subject+curriculum pair. Used by the admin Manage Students module
// to populate the teacher-allocation dropdown after the admin has
// chosen a (student, subject) pair to allocate.
router.get('/teachers/qualified', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const { subjectId, curriculum } = req.query;

    if (!subjectId || !mongoose.isValidObjectId(subjectId))
      return res.status(400).json({ success: false, message: 'Valid subjectId is required.' });
    if (!curriculum)
      return res.status(400).json({ success: false, message: 'curriculum is required.' });

    const teachers = await User.find({
      role: 'teacher',
      isActive: true,
      isOnLeave: { $ne: true },
      teachingSpecialties: {
        $elemMatch: { subjectId, curriculum }
      }
    })
      .select('_id firstName lastName email phone teachingSpecialties')
      .sort('firstName')
      .lean();

    res.json({ success: true, teachers });
  } catch (e) {
    console.error('[users teachers/qualified]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// PATCH /api/users/teachers/:id/specialties
// Admin sets a teacher's teachingSpecialties directly.
// Body: { curricula: [...], subjectIds: [...] } — builds the cartesian
// product, same shape the teacher self-service endpoint produces.
// This is separate from PATCH /:id so the admin can manage specialties
// without triggering the legacy subjectRefs-based rebuild.
router.patch('/teachers/:id/specialties', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const Subject  = require('../models/Subject');
    const { curricula, subjectIds } = req.body;

    const teacher = await User.findById(req.params.id);
    if (!isTeacher(teacher))
      return res.status(404).json({ success: false, message: 'Teacher not found.' });

    if (!Array.isArray(curricula) || !Array.isArray(subjectIds))
      return res.status(400).json({ success: false, message: 'curricula and subjectIds must be arrays.' });

    const VALID = require('../constants/curriculum').TEACHER_CURRICULUM_IDS;
    const cleanCurricula = curricula.filter(c => VALID.includes(c));
    const unknown = curricula.filter(c => !VALID.includes(c));
    if (unknown.length)
      return res.status(400).json({ success: false, message: `Unknown curriculum: ${unknown.join(', ')}.` });
    const cleanIds = subjectIds.filter(id => mongoose.isValidObjectId(id));

    // Empty is allowed — admin may want to clear specialties
    if (cleanIds.length > 0) {
      const found = await Subject.countDocuments({ _id: { $in: cleanIds } });
      if (found !== cleanIds.length)
        return res.status(400).json({ success: false, message: 'One or more subjectIds do not exist.' });
    }

    const pairs = [];
    for (const sid of cleanIds) {
      for (const curr of cleanCurricula) {
        pairs.push({ subjectId: sid, curriculum: curr });
      }
    }

    teacher.teachingSpecialties = pairs;
    await teacher.save();

    res.json({
      success: true,
      message: `Saved ${pairs.length} specialty pair${pairs.length === 1 ? '' : 's'}.`,
      data: { teachingSpecialties: teacher.teachingSpecialties },
    });
  } catch (e) {
    console.error('[users teachers/:id/specialties]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});


// A student can only be assigned subjects that exist in their own
// curriculum (and grade, where the catalog is graded). Anything else
// is rejected by name so the mistake is visible, not silent.
async function assertSubjectsMatch(curriculum, gradeLevel, subjectNames) {
  if (!Array.isArray(subjectNames) || !subjectNames.length) return;
  const { aliasSet } = require('../lib/academic');
  const Subject = require('../models/Subject');
  if (!curriculum) throw new Error('Set the student\u2019s curriculum before assigning subjects.');
  const curFilter = { curriculum: { $in: aliasSet(curriculum) }, isActive: true };
  let catalog = gradeLevel ? await Subject.find({ ...curFilter, grade: gradeLevel }).select('subjectName').lean() : [];
  if (!catalog.length) catalog = await Subject.find(curFilter).select('subjectName').lean();
  const names = new Set(catalog.map(x => x.subjectName));
  const bad = subjectNames.filter(n => !names.has(n));
  if (bad.length) {
    const err = new Error('Cannot assign: ' + bad.join(', ') + ' - not offered in ' + curriculum + (gradeLevel ? ' ' + gradeLevel : '') + '.');
    err.status = 400;
    throw err;
  }
}

// CREATE user (admin only) with role-specific logic and auto-generated temp password
router.post('/', auth, requireRole('admin','ops_manager'), async (req, res) => {
  try {
    validateRoleFields(req.body, req.body.role);

    if (req.body.subjects && !Array.isArray(req.body.subjects)) {
      req.body.subjects = [];
    } else if (!req.body.subjects) {
      req.body.subjects = [];
    }

    // Auto-generate temporary password
    const tempPassword = User.generateTempPassword();
    req.body.password = tempPassword;
    req.body.isActive = true;
    req.body.mustChangePassword = true;

    if (req.body.role === 'student') {
      await assertSubjectsMatch(req.body.curriculum, req.body.gradeLevel || req.body.grade, req.body.subjects);
    }
    const user = await User.create(req.body);

    // Generate verification JWT
    const verificationToken = jwt.sign(
      { userId: user._id, action: 'verify_email' },
      process.env.JWT_SECRET || 'dev-secret-key',
      { expiresIn: '24h' }
    );

    user.verificationToken = verificationToken;
    await user.save();

    await user.populate('subjects', 'subjectName curriculum');
    await user.populate('teachingSpecialties.subjectId', 'subjectName');

    const safe = user.toObject();
    delete safe.password;

    const credentials = {
      email: user.email,
      tempPassword: tempPassword
    };

    // If user is a parent, link to selected students
    if (user.role === 'parent' && req.body.linkedStudents && Array.isArray(req.body.linkedStudents)) {
      try {
        user.linkedStudents = req.body.linkedStudents;
        for (const studentId of req.body.linkedStudents) {
          await User.findByIdAndUpdate(
            studentId,
            { $addToSet: { linkedParents: user._id } },
            { new: true }
          );
        }
        await user.save();
        console.log(`✓ Parent ${user.firstName} ${user.lastName} linked to ${req.body.linkedStudents.length} students`);
      } catch (linkError) {
        console.error('Failed to link parent to students:', linkError.message);
      }
    }

    // If a STUDENT was created with a parentId, link both ways.
    // (Inline parent creation is a separate endpoint — see
    //  POST /:id/create-and-link-parent below.)
    if (user.role === 'student' && req.body.parentId) {
      try {
        const parent = await User.findById(req.body.parentId);
        if (parent && parent.role === 'parent') {
          await User.findByIdAndUpdate(user._id, {
            $addToSet: { linkedParents: parent._id },
            $set: { parentId: parent._id },
          });
          await User.findByIdAndUpdate(parent._id, {
            $addToSet: { linkedStudents: user._id },
          });
          console.log(`✓ Student ${user.firstName} linked to parent ${parent.firstName}`);
        }
      } catch (linkErr) {
        console.error('Failed to link student to parent:', linkErr.message);
      }
    }

    // Save teacher subjects (plain strings) — teachingSpecialties uses ObjectId refs separately
    if (user.role === 'teacher') {
      try {
        const subjectStrings = (Array.isArray(req.body.subjects) ? req.body.subjects : []).filter(s => typeof s === 'string' && s.trim());
        if (subjectStrings.length > 0) {
          user.subjects = subjectStrings;
          await user.save();
        }
        console.log(`✓ Teacher ${user.firstName} ${user.lastName} subjects: ${subjectStrings.join(', ') || 'none'}`);
      } catch (e) {
        console.error('Failed to save teacher subjects:', e.message);
      }
    }

    // If user role is 'teacher', also create a Teacher record
    if (user.role === 'teacher') {
      try {
        const teacherData = {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone || '',
          curriculum: user.curriculum || [],
          subjects: Array.isArray(user.subjects) && user.subjects.length > 0 ? user.subjects : [],
          status: 'Active',
        };

        const teacher = await Teacher.create(teacherData);
        safe.teacherId = teacher._id;
        console.log(`✓ Teacher record created for ${user.firstName} ${user.lastName}`);
      } catch (teacherError) {
        console.error('Failed to create Teacher record:', teacherError.message);
      }
    }

    // Auto-sync GroupRoom enrollments for newly created students
    if (user.role === 'student') {
      try {
        const enrollment = await syncStudentEnrollments(user._id);
        console.log('[users POST] Synced enrollments for new student', user.firstName, '· matched', enrollment.matched, '· added', enrollment.addedTo);
      } catch (enrollError) {
        console.error('[users POST] Enrollment sync failed:', enrollError.message);
      }
    }

    // Send welcome email with login credentials
    let emailStatus = { sent: false, error: null };
    if (req.body.sendWelcomeEmail !== false) {
      try {
        const fullName = (user.firstName + ' ' + user.lastName).trim();
        const loginUrl = (process.env.FRONTEND_URL || 'https://smartioushomeschool.com') + '/login';
        const emailResult = await sendWelcomeEmail({
          to: user.email,
          name: fullName,
          role: user.role,
          username: user.email,
          tempPassword: tempPassword,
          admissionNumber: user.admissionNumber || null,
          loginUrl,
        });
        if (emailResult.success) {
          emailStatus.sent = true;
          user.lastCredentialsSentAt = new Date();
          user.credentialsSentCount = (user.credentialsSentCount || 0) + 1;
          await user.save();
          console.log('[users POST] Welcome email sent to', user.email);
        } else {
          emailStatus.error = emailResult.message;
          console.warn('[users POST] Welcome email failed:', emailResult.message);
        }
      } catch (emailErr) {
        emailStatus.error = emailErr.message;
        console.error('[users POST] Welcome email error:', emailErr.message);
      }
    }

    // Admission Pack: a second email with the PDF to read, sign and return.
    let admissionPack = { sent: false, reason: null };
    if (['student', 'parent'].includes(user.role) && req.body.sendAdmissionPack !== false) {
      admissionPack = await sendAdmissionPack(user);
    }

    res.status(201).json({
      success: true,
      user: safe,
      credentials,
      emailStatus,
      admissionPack,
      message: emailStatus.sent
        ? 'User created successfully. Credentials sent to email.'
        : 'User created successfully. Email delivery failed — share credentials manually.'
    });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
});

// ── STUDENT ↔ PARENT LINKING ──────────────────────────────
// POST /api/users/:id/link-parent
// Links an EXISTING parent account to a student (both ways).
// Body: { parentId }
router.post('/:id/link-parent', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const { parentId } = req.body;

    if (!mongoose.isValidObjectId(parentId))
      return res.status(400).json({ success: false, message: 'Valid parentId is required.' });

    const student = await User.findById(req.params.id);
    if (!student || student.role !== 'student')
      return res.status(404).json({ success: false, message: 'Student not found.' });

    const parent = await User.findById(parentId);
    if (!parent || parent.role !== 'parent')
      return res.status(404).json({ success: false, message: 'Parent not found.' });

    // One parent per student — clear any previous link first
    const prevParentIds = [
      ...(student.linkedParents || []).map(String),
      ...(student.parentId ? [String(student.parentId)] : []),
    ];
    for (const pid of [...new Set(prevParentIds)]) {
      if (pid !== String(parent._id)) {
        await User.findByIdAndUpdate(pid, { $pull: { linkedStudents: student._id } });
      }
    }

    student.linkedParents = [parent._id];
    student.parentId = parent._id;
    await student.save();
    await User.findByIdAndUpdate(parent._id, { $addToSet: { linkedStudents: student._id } });

    res.json({
      success: true,
      message: 'Parent linked.',
      data: {
        parent: {
          _id: parent._id,
          name: `${parent.firstName || ''} ${parent.lastName || ''}`.trim(),
          email: parent.email,
        },
      },
    });
  } catch (e) {
    console.error('[users link-parent]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// POST /api/users/:id/create-and-link-parent
// Creates a NEW parent account and links it to the student.
// Body: { firstName, lastName, email, phone }
// The parent gets a real account (temp password, welcome email)
// via the same path as any admin-created parent.
router.post('/:id/create-and-link-parent', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const { firstName, lastName, email, phone } = req.body;

    if (!firstName || !firstName.trim())
      return res.status(400).json({ success: false, message: 'Parent first name is required.' });
    if (!email || !email.trim())
      return res.status(400).json({ success: false, message: 'Parent email is required.' });

    const student = await User.findById(req.params.id);
    if (!student || student.role !== 'student')
      return res.status(404).json({ success: false, message: 'Student not found.' });

    // Reuse an existing parent account if this email already exists
    let parent = await User.findOne({ email: email.trim().toLowerCase() });
    let createdNew = false;

    if (parent) {
      if (parent.role !== 'parent')
        return res.status(400).json({
          success: false,
          message: 'That email already belongs to a non-parent account.',
        });
    } else {
      const tempPassword = User.generateTempPassword();
      parent = await User.create({
        firstName: firstName.trim(),
        lastName: (lastName || '').trim(),
        email: email.trim().toLowerCase(),
        phone: (phone || '').trim(),
        role: 'parent',
        password: tempPassword,
        isActive: true,
        mustChangePassword: true,
      });
      createdNew = true;

      // Welcome email — best-effort, mirrors the normal parent-create flow
      try {
        await sendWelcomeEmail({
          to: parent.email,
          name: `${parent.firstName} ${parent.lastName}`.trim(),
          tempPassword,
          role: 'parent',
        });
      } catch (mailErr) {
        console.error('Parent welcome email failed:', mailErr.message);
      }
      await sendAdmissionPack(parent, { studentName: `${student.firstName || ''} ${student.lastName || ''}`.trim() });
    }

    // Link both ways — one parent per student
    const prevParentIds = [
      ...(student.linkedParents || []).map(String),
      ...(student.parentId ? [String(student.parentId)] : []),
    ];
    for (const pid of [...new Set(prevParentIds)]) {
      if (pid !== String(parent._id)) {
        await User.findByIdAndUpdate(pid, { $pull: { linkedStudents: student._id } });
      }
    }
    student.linkedParents = [parent._id];
    student.parentId = parent._id;
    await student.save();
    await User.findByIdAndUpdate(parent._id, { $addToSet: { linkedStudents: student._id } });

    res.json({
      success: true,
      message: createdNew ? 'Parent account created and linked.' : 'Existing parent linked.',
      data: {
        parent: {
          _id: parent._id,
          name: `${parent.firstName || ''} ${parent.lastName || ''}`.trim(),
          email: parent.email,
        },
        createdNew,
      },
    });
  } catch (e) {
    console.error('[users create-and-link-parent]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// DELETE /api/users/:id/parent — unlink a student's parent (both ways)
router.delete('/:id/parent', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const student = await User.findById(req.params.id);
    if (!student || student.role !== 'student')
      return res.status(404).json({ success: false, message: 'Student not found.' });

    const parentIds = [
      ...(student.linkedParents || []).map(String),
      ...(student.parentId ? [String(student.parentId)] : []),
    ];
    for (const pid of [...new Set(parentIds)]) {
      await User.findByIdAndUpdate(pid, { $pull: { linkedStudents: student._id } });
    }
    student.linkedParents = [];
    student.parentId = undefined;
    await student.save();

    res.json({ success: true, message: 'Parent unlinked.' });
  } catch (e) {
    console.error('[users unlink-parent]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// UPDATE user (admin only) — demo users cannot be deleted or have role/isDemo changed
// ═══════════════════════════════════════════════════════════
// AVAILABILITY
// ═══════════════════════════════════════════════════════════
// The weekly hours a teacher can teach, or a student can learn. The
// auto-timetable scores every candidate slot against these, so a
// timetable built without them is a guess rather than an agreement.
// The schema field has existed all along but nothing ever wrote to it.

const DAYS_OK = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Validate, sort and merge a submitted availability array. */
function cleanAvailability(raw) {
  if (!Array.isArray(raw)) return { error: 'availability must be an array of slots.' };
  const out = [];
  for (const s of raw) {
    if (!s || !DAYS_OK.includes(s.dayOfWeek))
      return { error: `Invalid day: ${s?.dayOfWeek}. Use Mon to Sun.` };
    if (!HHMM.test(s.startTime) || !HHMM.test(s.endTime))
      return { error: `Invalid time on ${s.dayOfWeek}. Use 24-hour HH:MM.` };
    const toM = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
    if (toM(s.endTime) <= toM(s.startTime))
      return { error: `On ${s.dayOfWeek}, the end time must be after the start time.` };
    out.push({ dayOfWeek: s.dayOfWeek, startTime: s.startTime, endTime: s.endTime });
  }
  // Merge windows that touch or overlap on the same day, so two
  // adjacent entries do not look like a gap to the slot matcher.
  const toM = t => { const [h,m] = t.split(':').map(Number); return h*60+m; };
  const merged = [];
  for (const day of DAYS_OK) {
    const win = out.filter(w => w.dayOfWeek === day).sort((a,b) => toM(a.startTime) - toM(b.startTime));
    for (const w of win) {
      const last = merged[merged.length - 1];
      if (last && last.dayOfWeek === day && toM(w.startTime) <= toM(last.endTime)) {
        if (toM(w.endTime) > toM(last.endTime)) last.endTime = w.endTime;
      } else merged.push({ ...w });
    }
  }
  return { value: merged };
}

// ── GET /api/users/me/availability ─────────────────────────
router.get('/me/availability', auth, async (req, res) => {
  try {
    const me = await User.findById(req.user._id).select('availability').lean();
    return res.json({ success: true, data: { availability: me?.availability || [] } });
  } catch (e) { return res.status(e.status || 500).json({ success: false, message: e.message }); }
});

// ── PATCH /api/users/me/availability ───────────────────────
// Anyone sets their own. A teacher declaring Saturday mornings is the
// single most useful thing they can do for scheduling.
router.patch('/me/availability', auth, async (req, res) => {
  try {
    const { error, value } = cleanAvailability(req.body?.availability);
    if (error) return res.status(400).json({ success: false, message: error });

    await User.findByIdAndUpdate(req.user._id, { availability: value });
    const hours = value.reduce((t, w) => {
      const toM = x => { const [h,m] = x.split(':').map(Number); return h*60+m; };
      return t + (toM(w.endTime) - toM(w.startTime)) / 60;
    }, 0);
    return res.json({
      success: true,
      data: { availability: value },
      message: value.length
        ? `Saved ${value.length} window${value.length === 1 ? '' : 's'}, ${hours} hours a week.`
        : 'Availability cleared. Scheduling will fall back to default hours.',
    });
  } catch (e) { return res.status(e.status || 500).json({ success: false, message: e.message }); }
});

// ── PATCH /api/users/:id/availability ──────────────────────
// Staff setting it on someone's behalf, typically for a student at
// enrolment when the parent gives their preferred times over the phone.
router.patch('/:id/availability', auth, requireRole('admin','ops_manager','dos'), async (req, res) => {
  try {
    const { error, value } = cleanAvailability(req.body?.availability);
    if (error) return res.status(400).json({ success: false, message: error });

    const target = await User.findByIdAndUpdate(req.params.id, { availability: value }, { new: true })
      .select('firstName lastName availability');
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    return res.json({
      success: true, data: { availability: target.availability },
      message: `Availability saved for ${target.firstName} ${target.lastName}.`,
    });
  } catch (e) { return res.status(e.status || 500).json({ success: false, message: e.message }); }
});

// ── GET /api/users/availability-gaps ───────────────────────
// Who has not declared any availability. These are the people whose
// timetable slots are guesses, so this is the list to work through.
router.get('/availability-gaps', auth, requireRole('admin','ops_manager','dos'), async (req, res) => {
  try {
    const { role } = req.query;
    const filter = { isActive: { $ne: false }, $or: [{ availability: { $size: 0 } }, { availability: { $exists: false } }] };
    if (role) filter.role = role;
    const rows = await User.find(filter).select('firstName lastName role grade programme').limit(300).lean();
    const byRole = {};
    rows.forEach(r => { byRole[r.role] = (byRole[r.role] || 0) + 1; });
    return res.json({ success: true, data: { total: rows.length, byRole, users: rows },
      message: rows.length
        ? `${rows.length} people have no availability set, so their timetable slots are guesses.`
        : 'Everyone has declared their availability.' });
  } catch (e) { return res.status(e.status || 500).json({ success: false, message: e.message }); }
});

router.patch('/:id', auth, requireRole('admin','ops_manager'), async (req, res) => {
  try {
    if (req.body.subjects !== undefined || req.body.curriculum !== undefined || req.body.gradeLevel !== undefined) {
      const target = await User.findById(req.params.id).select('role curriculum gradeLevel grade subjects').lean();
      if (target && target.role === 'student') {
        const cur = req.body.curriculum !== undefined ? req.body.curriculum : target.curriculum;
        const gl = req.body.gradeLevel !== undefined ? req.body.gradeLevel : (target.gradeLevel || target.grade);
        const subj = req.body.subjects !== undefined ? req.body.subjects : target.subjects;
        await assertSubjectsMatch(cur, gl, subj);
      }
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    if (target.isDemo) {
      delete req.body.role;
      delete req.body.isDemo;
      delete req.body.isActive;
    }

    delete req.body.password;
    delete req.body.staffPause;   // only through /pause and /resume

    const newRole = req.body.role || target.role;
    validateRoleFields(req.body, newRole, { creating: false });

    // Handle parent-student linking on update
    if (req.body.linkedStudents && Array.isArray(req.body.linkedStudents)) {
      try {
        const oldLinkedStudents = target.linkedStudents || [];

        for (const studentId of oldLinkedStudents) {
          if (!req.body.linkedStudents.includes(studentId.toString())) {
            await User.findByIdAndUpdate(
              studentId,
              { $pull: { linkedParents: target._id } },
              { new: true }
            );
          }
        }

        for (const studentId of req.body.linkedStudents) {
          await User.findByIdAndUpdate(
            studentId,
            { $addToSet: { linkedParents: target._id } },
            { new: true }
          );
        }
        console.log(`✓ Parent ${target.firstName} ${target.lastName} link updated`);
      } catch (linkError) {
        console.error('Failed to update parent-student links:', linkError.message);
      }
    }

    const updateOpts = { new: true };
    let user = await User.findByIdAndUpdate(req.params.id, req.body, updateOpts).select('-password');

    if (user.role === 'teacher') {
      try { user = await user.populate('subjectRefs', 'subjectName curriculum'); } catch (e) { /* ignore */ }
    }

    const safe = user.toObject();

    // Subjects are already saved by findByIdAndUpdate above — just log
    if (user.role === 'teacher' && req.body.subjects !== undefined) {
      try {
        const subs = (Array.isArray(req.body.subjects) ? req.body.subjects : []).filter(s => typeof s === 'string');
        console.log(`✓ Teacher ${user.firstName} ${user.lastName} subjects updated: ${subs.join(', ') || 'none'}`);
      } catch (e) {
        console.error('Teacher subjects update log error:', e.message);
      }

      try {
        const teacher = await Teacher.findOne({ email: user.email });
        if (teacher) {
          teacher.curriculum = user.curriculum || teacher.curriculum;
          teacher.subjects = Array.isArray(req.body.subjects) && req.body.subjects.length > 0
            ? req.body.subjects
            : [];
          teacher.phone = user.phone || teacher.phone;
          await teacher.save();
          console.log(`✓ Teacher record updated for ${user.firstName} ${user.lastName}`);
        }
      } catch (teacherError) {
        console.error('Failed to sync Teacher record:', teacherError.message);
      }
    }

    // Learning mode changed: bring this student's timetable slots and upcoming lessons in line.
    if (user.role === 'student' && req.body.deliveryMode !== undefined) {
      try {
        const { syncDeliveryModes } = require('../lib/deliverySync');
        const r = await syncDeliveryModes({ studentIds: [user._id] });
        console.log('[users PATCH] Delivery mode', user.deliveryMode, '·', r.slots.length, 'slots,', r.lessons.length, 'lessons updated');
      } catch (e) { console.error('[users PATCH] Delivery sync failed:', e.message); }
    }

    // Auto-sync GroupRoom enrollments if this is a student and curriculum/grade/subjects changed
    if (user.role === 'student' && (
      req.body.curriculum !== undefined ||
      req.body.gradeLevel !== undefined ||
      req.body.subjects !== undefined
    )) {
      try {
        const enrollment = await syncStudentEnrollments(user._id);
        console.log('[users PATCH] Synced enrollments for', user.firstName, '· matched', enrollment.matched, '· added', enrollment.addedTo, '· removed', enrollment.removedFrom);
      } catch (enrollError) {
        console.error('[users PATCH] Enrollment sync failed:', enrollError.message);
      }
    }

    res.json({ success: true, user: safe });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// PATCH /api/users/:id/pause — pause a staff account: the account and its
// records stay, portal access stops until resumed or the return date passes.
router.patch('/:id/pause', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const { pauseRefusal, cleanPause } = require('../lib/staffPause');
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const no = pauseRefusal(req.user, user);
    if (no) return res.status(400).json({ success: false, message: no });
    user.staffPause = cleanPause(req.body, req.user._id);
    await user.save();
    let activeAllocations = 0;
    try { activeAllocations = await require('../models/Allocation').countDocuments({ teacherId: user._id, status: 'Active' }); } catch (e) { /* count is a courtesy */ }
    const name = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    console.log(`[staff pause] ${user.email} paused by ${req.user.email}`);
    const safe = user.toObject(); delete safe.password;
    res.json({
      success: true, user: safe, activeAllocations,
      message: `${name} is paused and cannot use the portal.`
        + (activeAllocations ? ` They still have ${activeAllocations} active student allocation${activeAllocations === 1 ? '' : 's'}: arrange cover for their classes.` : ''),
    });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// PATCH /api/users/:id/resume — lift a staff pause.
router.patch('/:id/resume', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const { pauseRefusal, CLEARED } = require('../lib/staffPause');
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const no = pauseRefusal(req.user, user);
    if (no) return res.status(400).json({ success: false, message: no });
    user.staffPause = { ...CLEARED };
    await user.save();
    console.log(`[staff pause] ${user.email} resumed by ${req.user.email}`);
    const safe = user.toObject(); delete safe.password;
    res.json({ success: true, user: safe, message: `${`${user.firstName || ''} ${user.lastName || ''}`.trim()} can use the portal again.` });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// PATCH /api/users/:id/leave - Set teacher on leave or return from leave (admin only)
router.patch('/:id/leave', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (user.role !== 'teacher') {
      return res.status(400).json({ success: false, message: 'Only teachers can be set on leave' });
    }

    const { isOnLeave, leaveStartDate, leaveEndDate } = req.body;

    if (isOnLeave) {
      user.isOnLeave = true;
      user.leaveStartDate = leaveStartDate || new Date();
      user.leaveEndDate = leaveEndDate;
    } else {
      user.isOnLeave = false;
      user.leaveStartDate = null;
      user.leaveEndDate = null;
    }

    await user.save();
    const safe = user.toObject();
    delete safe.password;

    res.json({
      success: true,
      user: safe,
      message: isOnLeave ? `${user.firstName} ${user.lastName} is now on leave` : `${user.firstName} ${user.lastName} has returned from leave`
    });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// POST /api/users/:id/admission-pack — (re)send the Admission Pack email
router.post('/:id/admission-pack', auth, requireRole('admin', 'ops_manager', 'sales'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    let studentName = null;
    if (user.role === 'parent' && Array.isArray(user.linkedStudents) && user.linkedStudents.length) {
      const kid = await User.findById(user.linkedStudents[0]).select('firstName lastName');
      if (kid) studentName = `${kid.firstName || ''} ${kid.lastName || ''}`.trim();
    }
    const r = await sendAdmissionPack(user, { studentName, force: true });
    if (!r.sent) return res.status(400).json({ success: false, message: r.reason || 'Could not send the admission pack.' });
    res.json({ success: true, message: 'Admission pack sent to ' + user.email + '.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users/:id/send-email — admin sends a branded email to a teacher
// Body: { subject, body, kind }
// Records the send in the teacher's sentEmails history.
router.post('/:id/send-email', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const { subject, body, kind = 'memo' } = req.body;

    if (!subject || !subject.trim())
      return res.status(400).json({ success: false, message: 'Subject is required.' });
    if (!body || !body.trim())
      return res.status(400).json({ success: false, message: 'Message body is required.' });

    const teacher = await User.findById(req.params.id);
    if (!teacher)
      return res.status(404).json({ success: false, message: 'Teacher not found.' });
    if (!teacher.email)
      return res.status(400).json({ success: false, message: 'This teacher has no email address.' });

    const senderName = `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim() || 'Smartious Administration';

    const result = await sendTeacherMemoEmail({
      to: teacher.email,
      teacherName: `${teacher.firstName || ''} ${teacher.lastName || ''}`.trim(),
      subject: subject.trim(),
      bodyText: body,
      kind,
      senderName,
      sender: senderFrom(req.user),
    });

    if (!result.success) {
      return res.status(502).json({
        success: false,
        message: 'Email could not be sent: ' + (result.error || 'unknown error'),
      });
    }

    // Record in history (append-only)
    teacher.sentEmails = teacher.sentEmails || [];
    teacher.sentEmails.push({
      subject: subject.trim(),
      kind,
      sentAt: new Date(),
      sentBy: req.user._id,
      sentByName: senderName,
    });
    await teacher.save();

    res.json({
      success: true,
      message: 'Email sent to ' + teacher.email,
      data: { sentEmails: teacher.sentEmails },
    });
  } catch (e) {
    console.error('[users send-email]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// GET /api/users/:id/delete-impact — preview what deleting a teacher affects
// MODEL A: lessons/questions belong to subjects and are NOT deleted.
// Only the teacher's Allocations need handling. This endpoint reports
// the counts so the admin can confirm with full information.
router.get('/:id/delete-impact', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const Allocation = require('../models/Allocation');
    const Lesson = require('../models/Lesson');

    const target = await User.findById(req.params.id).lean();
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    const activeAllocations = await Allocation.countDocuments({
      teacherId: req.params.id, status: 'Active',
    });
    // Lessons this teacher authored (kept — shown for transparency)
    const authoredLessons = await Lesson.countDocuments({ teacherId: req.params.id });
    // Their weekly timetable slots are deleted with them, and so are the
    // students' upcoming classes in those slots.
    const timetableSlots = await require('../models/TimetableEntry').countDocuments({ teacherId: req.params.id });

    res.json({
      success: true,
      data: {
        teacherName: `${target.firstName || ''} ${target.lastName || ''}`.trim(),
        activeAllocations,    // these will be deactivated
        authoredLessons,      // these are KEPT (belong to the subject)
        timetableSlots,       // these are DELETED, with their upcoming classes
        blocked: !!target.isMainAdmin || !!target.isDemo,
      },
    });
  } catch (e) {
    console.error('[users delete-impact]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

router.delete('/:id', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const Allocation = require('../models/Allocation');
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    if (target.isMainAdmin) {
      return res.status(403).json({ success: false, message: 'Main admin account cannot be deleted.' });
    }

    if (target.isDemo) {
      return res.status(403).json({ success: false, message: 'Demo users cannot be deleted.' });
    }

    let deactivatedAllocations = 0, deletedSlots = 0;

    if (target.role === 'teacher') {
      // MODEL A: the teacher's lessons, questions, and other content
      // belong to their subjects — they are NOT deleted and stay
      // available to whoever teaches the subject next.
      //
      // Their Allocations DO need handling: deactivate them so no
      // student points at a deleted teacher. Admin can then allocate
      // a replacement teacher for those (student, subject) pairs.
      try {
        const result = await Allocation.updateMany(
          { teacherId: req.params.id, status: 'Active' },
          { $set: { status: 'Inactive', updatedBy: req.user._id, updatedAt: new Date() } }
        );
        deactivatedAllocations = result.modifiedCount || 0;
        console.log(`✓ Deactivated ${deactivatedAllocations} allocation(s) for deleted teacher ${target.email}`);
      } catch (allocErr) {
        console.error('Failed to deactivate allocations:', allocErr.message);
      }

      // The teacher's timetable goes with them: their weekly slots are
      // deleted, and the materializer then removes the upcoming classes
      // those slots made (past lessons are kept).
      try {
        const r = await require('../models/TimetableEntry').deleteMany({ teacherId: target._id });
        deletedSlots = r.deletedCount || 0;
        console.log(`✓ Deleted ${deletedSlots} timetable slot(s) of deleted teacher ${target.email}`);
      } catch (ttErr) {
        console.error('Failed to delete the teacher\'s timetable slots:', ttErr.message);
      }

      try {
        await Teacher.deleteOne({ email: target.email });
        console.log(`✓ Teacher record deleted for ${target.firstName} ${target.lastName}`);
      } catch (teacherError) {
        console.error('Failed to delete Teacher record:', teacherError.message);
      }
    }

    // A deleted student comes off upcoming lessons and timetable slots
    // (past lessons keep their record), as when a student leaves.
    if (target.role === 'student') {
      try {
        const r = await require('../lib/studentExit').detachFromSchedule([target._id]);
        console.log(`✓ Deleted student ${target.email}: off ${r.lessons} upcoming lesson(s), ${r.slots} timetable slot(s)`);
      } catch (e) { console.error('Failed to take the deleted student off the schedule:', e.message); }
    }

    await target.deleteOne();
    if (deletedSlots) require('../lib/timetableMaterializer').reconcileSoon();
    res.json({
      success: true,
      message: 'User deleted.' + (deletedSlots ? ` ${deletedSlots} timetable slot(s) and their upcoming classes removed.` : ''),
      data: { deactivatedAllocations, deletedSlots },
    });
  } catch (e) {
    console.error('[users delete]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/users/public-teachers   — PUBLIC (no auth)
// Powers the public "Meet Our Team" page on the landing site.
// Returns ONLY safe, public profile fields for every teacher —
// never email, phone, or any private/contact data.
// ─────────────────────────────────────────────────────────
router.get('/public-teachers', async (req, res) => {
  // The website's "Meet Our Team": every active member of staff with
  // their title, years of experience, bio and qualifications. Subjects,
  // curricula and teaching specialities are internal (they drive
  // student and subject allocation) and are not published.
  try {
    const { TEAM_ROLES, teamTitle, teamGroup } = require('../constants/qa');
    const people = await User.find({
      role: { $in: TEAM_ROLES }, isActive: { $ne: false }, isDemo: { $ne: true }, teacherStatus: { $ne: 'Left' },
    }).select('firstName lastName role teacherCategory additionalRoles jobTitle bio avatar qualifications certifications yearsOfExperience').lean();

    // The website draws the team as a pyramid: Principal, management,
    // teachers (incl. teachers in training), then support teachers.
    const tierOf = (u) => u.role === 'admin' ? 'principal'
      : u.role !== 'teacher' ? 'management'
        : (u.teacherCategory || 'teacher') === 'support' ? 'support' : 'teachers';
    const TIER_ORDER = { principal: 0, management: 1, teachers: 2, support: 3 };

    // Explicitly whitelist the public fields — nothing else leaves the server.
    const team = people.map(t => ({
      id: String(t._id),
      name: `${t.firstName || ''} ${t.lastName || ''}`.trim(),
      title: t.jobTitle || teamTitle(t),
      role: teamTitle(t),
      group: teamGroup(t.role),
      tier: tierOf(t),
      principal: t.role === 'admin',
      bio: t.bio || '',
      avatar: t.avatar || '',
      qualifications: [...(t.qualifications || []), ...(t.certifications || [])].filter(Boolean),
      yearsOfExperience: t.yearsOfExperience || 0,
    }));

    // Principal first, then leadership, teaching, operations; within a
    // group the most experienced first.
    team.sort((a, b) => (TIER_ORDER[a.tier] - TIER_ORDER[b.tier])
      || (b.yearsOfExperience - a.yearsOfExperience) || a.name.localeCompare(b.name));

    res.set('Cache-Control', 'public, max-age=300');
    res.json({ success: true, data: { team, teachers: team } });
  } catch (e) {
    console.error('[users public-teachers]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// GET /api/users/:id — single user by id.
// MUST stay at the bottom of this file: a bare '/:id' pattern would
// otherwise shadow the single-segment routes above it ('/stats',
// '/availability-gaps', '/public-teachers').
//
// linkedParents and parentId are populated so the admin edit-user screen
// can show who a student is linked to. Previously this route did not
// exist at all, so the parent-link panel's lookup 404'd, the error was
// swallowed as non-fatal, and every student appeared to have no parent
// linked even immediately after linking one.
router.get('/:id', auth, requireRole('admin', 'ops_manager', 'dos'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid user id.' });

    const user = await User.findById(req.params.id)
      .select('-password')
      .populate('linkedParents', 'firstName lastName email phone role')
      .populate('parentId', 'firstName lastName email phone role')
      .populate('linkedStudents', 'firstName lastName email admissionNumber role')
      .populate('subjects', 'subjectName curriculum')
      .lean();

    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    res.json({ success: true, user });
  } catch (e) {
    console.error('[users get by id]', e.message);
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
});

// POST /api/users/:id/reset-password — admin resets a parent's or
// student's password (the Users list "Reset password" button).
// Sets a readable temporary password, flags it to be changed at next
// sign-in, emails it, and returns it so the admin can pass it on
// directly (WhatsApp, phone) when the family's email is unreliable.
// Staff passwords are not reset here.
const TEMP_PW_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
function readableTempPassword(len = 10) {
  const crypto = require('crypto');
  let out = '';
  for (let i = 0; i < len; i++) out += TEMP_PW_CHARS[crypto.randomInt(TEMP_PW_CHARS.length)];
  return out;
}
router.post('/:id/reset-password', auth, requireRole('admin', 'ops_manager'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (!['parent', 'student'].includes(user.role))
      return res.status(403).json({ success: false, message: 'Only parent and student passwords can be reset here.' });
    if (user.archived) return res.status(400).json({ success: false, message: 'This account is archived. Reinstate it first.' });

    const tempPassword = readableTempPassword();
    user.password = tempPassword;            // hashed by the pre-save hook
    user.mustChangePassword = true;
    user.otpCode = undefined; user.otpExpires = undefined; user.otpVerified = false;
    user.passwordResetToken = undefined; user.passwordResetExpires = undefined;
    await user.save();

    const name = `${user.firstName || ''} ${user.lastName || ''}`.trim();
    let emailed = false;
    if (user.email) {
      const r = await sendPasswordResetByAdminEmail({ to: user.email, name, tempPassword }).catch(() => ({ success: false }));
      emailed = !!r.success;
    }
    console.log(`[users] password reset for ${user.email} (${user.role}) by ${req.user.email}; emailed: ${emailed}`);
    return res.json({
      success: true,
      tempPassword,
      emailed,
      message: emailed ? `Temporary password set and emailed to ${user.email}.` : 'Temporary password set. The email could not be sent, so pass it on directly.',
    });
  } catch (err) {
    console.error('[users/reset-password]', err.message);
    return res.status(500).json({ success: false, message: 'Could not reset the password.' });
  }
});

// POST /api/users/change-password — any signed-in user changes their own
// password (staff Settings). Body: { currentPassword, newPassword }
router.post('/change-password', auth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || typeof currentPassword !== 'string')
      return res.status(400).json({ success: false, message: 'Current password is required.' });
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
    if (newPassword === currentPassword)
      return res.status(400).json({ success: false, message: 'New password must differ from the current one.' });
    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (!(await user.comparePassword(currentPassword)))
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    user.password = newPassword; // hashed by the User pre-save hook
    user.mustChangePassword = false;
    await user.save();
    return res.json({ success: true, message: 'Password changed.' });
  } catch (e) {
    console.error('[users change-password]', e.message);
    return res.status(500).json({ success: false, message: 'Could not change password.' });
  }
});

module.exports = router;
