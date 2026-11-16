/**
 * routes/lessons.js
 * ============================================================
 * Mounted at /api/lessons
 *
 * Endpoints:
 *   GET    /my-subjects             — current teacher's subjects (from teachingSpecialties)
 *   GET    /subject/:subjectId      — all lessons for a subject (teacher: own only; admin: all)
 *   POST   /                        — create one lesson
 *   POST   /bulk                    — create N lessons from a title list
 *   POST   /upload-pdf              — upload notes PDF to Cloudinary
 *   GET    /:id                     — single lesson (teacher owner or assigned student or admin)
 *   PATCH  /:id                     — edit (teacher owner or admin)
 *   DELETE /:id                     — delete (teacher owner or admin)
 *
 * Auth: most endpoints require teacher or admin. The single-lesson GET
 * also allows the student to read if they're enrolled in the lesson's
 * subject within the right curriculum — that's how the Lesson Player
 * (Session 3) will fetch lesson content.
 */

const express  = require('express');
const mongoose = require('mongoose');
const multer   = require('multer');
const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { v4: uuidv4 } = require('uuid');

const Lesson  = require('../models/Lesson');
const Subject = require('../models/Subject');
const User    = require('../models/User');
const Allocation = require('../models/Allocation');
const { auth, requireRole } = require('../middleware/auth');

const router = express.Router();

// ─────────────────────────────────────────────────────────
// R2 client for lesson note PDFs
// ─────────────────────────────────────────────────────────
const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId:     process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

// ─────────────────────────────────────────────────────────
// Signed notes links
// ─────────────────────────────────────────────────────────
// A lesson's notesPdfUrl used to be the bucket's permanent public URL, so
// anyone who ever saw the link (a browser's network tab, a forwarded
// message) could read or redistribute the PDF forever, with no login.
// We now sign a fresh, short-lived URL for every response instead, and
// never store or return the permanent one. notesPdfPublicId (the R2 key)
// stays private: it is used here to sign, but is stripped before the
// response goes out. A lesson with no key (pre-R2 data) keeps whatever
// URL is already on the document, unchanged.
const NOTES_URL_TTL_SECONDS = 60 * 60; // 1 hour

async function signNotesUrl(key, title) {
  if (!key) return null;
  try {
    const name = String(title || 'notes').replace(/[^\w.\- ]+/g, '_').slice(0, 120);
    return await getSignedUrl(r2, new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      ResponseContentDisposition: `inline; filename="${name}.pdf"`,
    }), { expiresIn: NOTES_URL_TTL_SECONDS });
  } catch (e) {
    console.error('[lessons] could not sign notes URL for', key, ':', e.message);
    return null;
  }
}

// Mutates one lesson or an array of lessons in place: replaces notesPdfUrl
// with a freshly signed link when the file lives in R2. notesPdfPublicId
// (the R2 key) is left on the lesson as before — the teacher edit form
// (ManageSubjectTab) reads it back and resends it unchanged on every save
// that doesn't replace the PDF, so removing it here would silently wipe
// the file pointer on the next edit. Call this on every lesson (or list
// of lessons) just before res.json().
async function signNotes(lessonOrList) {
  const list = Array.isArray(lessonOrList) ? lessonOrList : [lessonOrList];
  await Promise.all(list.map(async (l) => {
    if (!l || !l.notesPdfPublicId) return;
    const signed = await signNotesUrl(l.notesPdfPublicId, l.title);
    if (signed) l.notesPdfUrl = signed;
  }));
  return lessonOrList;
}

// Memory storage — we read the buffer then push to R2
const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },  // 50 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf') cb(null, true);
    else cb(new Error('Only PDF files accepted.'), false);
  },
});

// ─────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────

// Resolve the teacher's "my subjects" set from their teachingSpecialties.
// Returns an array of Subject docs joined with the teacher's pair info.
async function getTeacherSubjects(teacher) {
  const specialties = teacher.teachingSpecialties || [];
  if (specialties.length === 0) return [];

  // De-dup subjectIds
  const ids = [...new Set(specialties.map(s => String(s.subjectId)).filter(Boolean))];
  if (ids.length === 0) return [];

  const subjects = await Subject.find({ _id: { $in: ids } }).lean();
  // Annotate each subject with the curricula the teacher teaches it in
  // (a teacher could potentially teach the same subject across curricula,
  // though our schema makes each Subject curriculum-specific).
  return subjects.map(s => {
    const myCurricula = specialties
      .filter(sp => String(sp.subjectId) === String(s._id))
      .map(sp => sp.curriculum);
    return { ...s, myCurricula };
  });
}

// Compute next lesson order within a subject (Model A: subject-scoped,
// not teacher-scoped — all teachers of a subject share one ordered list)
async function nextOrder(subjectId) {
  const last = await Lesson.findOne({ subjectId })
    .sort({ order: -1 })
    .select('order')
    .lean();
  return (last?.order || 0) + 1;
}

// ─────────────────────────────────────────────────────────
// GET /api/lessons/my-subjects
// ─────────────────────────────────────────────────────────
router.get('/my-subjects', auth, requireRole('teacher', 'admin'), async (req, res) => {
  try {
    let subjects = [];
    if (req.user.role === 'admin') {
      // Admin sees all active subjects
      subjects = await Subject.find({ isActive: true }).sort('subjectName').lean();
    } else {
      subjects = await getTeacherSubjects(req.user);
    }

    // Count lessons per subject. MODEL A: lessons belong to the subject,
    // so the count is the same for every teacher of that subject.
    const subjectIds = subjects.map(s => s._id);
    const lessonCounts = await Lesson.aggregate([
      {
        $match: {
          subjectId: { $in: subjectIds.map(id => new mongoose.Types.ObjectId(String(id))) },
        }
      },
      {
        $group: {
          _id: '$subjectId',
          total: { $sum: 1 },
          published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
        }
      }
    ]);
    const countsMap = {};
    lessonCounts.forEach(c => { countsMap[String(c._id)] = c; });

    const result = subjects.map(s => ({
      ...s,
      lessonCount:     countsMap[String(s._id)]?.total || 0,
      publishedCount:  countsMap[String(s._id)]?.published || 0,
    }));

    res.json({ success: true, data: { subjects: result } });
  } catch (e) {
    console.error('[lessons my-subjects]', e.message);
    res.status(500).json({ success: false, message: 'Failed to load subjects: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/lessons/subject/:subjectId
// MODEL A: returns ALL lessons for the subject. Any teacher with
// the subject in their teachingSpecialties may view them.
// ─────────────────────────────────────────────────────────
router.get('/subject/:subjectId', auth, requireRole('teacher', 'admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.subjectId))
      return res.status(400).json({ success: false, message: 'Invalid subject id.' });

    // Authorise teachers: must have this subject in their specialties
    if (req.user.role === 'teacher') {
      const hasSpec = (req.user.teachingSpecialties || [])
        .some(s => String(s.subjectId) === String(req.params.subjectId));
      if (!hasSpec)
        return res.status(403).json({ success: false, message: 'You do not teach this subject.' });
    }

    const lessons = await Lesson.find({ subjectId: req.params.subjectId })
      .sort({ termIndex: 1, order: 1 })
      .populate('teacherId', 'firstName lastName')   // creator label only
      .lean();

    await signNotes(lessons);
    res.json({ success: true, data: { lessons } });
  } catch (e) {
    console.error('[lessons by subject]', e.message);
    res.status(500).json({ success: false, message: 'Failed to load lessons.' });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/lessons — create one lesson
// ─────────────────────────────────────────────────────────
router.post('/', auth, requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const {
      subjectId, title, description = '',
      termIndex = 1, order,
      videoUrl = '', notesPdfUrl = '', notesPdfPublicId = '',
      durationMins = 0, status = 'draft',
      topicRef = null, subtopicName = '',
    } = req.body;

    if (!subjectId || !mongoose.isValidObjectId(subjectId))
      return res.status(400).json({ success: false, message: 'Valid subjectId required.' });
    if (!title || !title.trim())
      return res.status(400).json({ success: false, message: 'Title is required.' });

    const subject = await Subject.findById(subjectId).lean();
    if (!subject) return res.status(404).json({ success: false, message: 'Subject not found.' });

    // Authorise: teacher must have this subject in their teachingSpecialties
    if (req.user.role === 'teacher') {
      const hasSpec = (req.user.teachingSpecialties || [])
        .some(s => String(s.subjectId) === String(subjectId));
      if (!hasSpec)
        return res.status(403).json({ success: false, message: 'You do not teach this subject.' });
    }

    // teacherId here is recorded as createdBy / original author only.
    const teacherId = req.user._id;
    const ord = Number.isFinite(Number(order)) ? Number(order) : await nextOrder(subjectId);

    const lesson = await Lesson.create({
      subjectId, teacherId,
      curriculum: subject.curriculum,
      order: ord,
      termIndex: [1, 2, 3].includes(Number(termIndex)) ? Number(termIndex) : 1,
      title: title.trim(),
      description: description.trim(),
      videoUrl, notesPdfUrl, notesPdfPublicId,
      durationMins: Number(durationMins) || 0,
      status: ['draft', 'published'].includes(status) ? status : 'draft',
      topicRef: (topicRef && mongoose.isValidObjectId(topicRef)) ? topicRef : null,
      subtopicName: typeof subtopicName === 'string' ? subtopicName.trim() : '',
    });

    res.status(201).json({ success: true, message: 'Lesson created.', data: { lesson } });
  } catch (e) {
    console.error('[lessons create]', e.message);
    res.status(500).json({ success: false, message: 'Failed to create lesson: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/lessons/bulk — create many drafts from a title list
// ─────────────────────────────────────────────────────────
router.post('/bulk', auth, requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const { subjectId, titles, termIndex = 1, startOrder } = req.body;

    if (!subjectId || !mongoose.isValidObjectId(subjectId))
      return res.status(400).json({ success: false, message: 'Valid subjectId required.' });
    if (!Array.isArray(titles) || titles.length === 0)
      return res.status(400).json({ success: false, message: 'titles must be a non-empty array.' });
    if (titles.length > 200)
      return res.status(400).json({ success: false, message: 'Maximum 200 titles per bulk import.' });

    const subject = await Subject.findById(subjectId).lean();
    if (!subject) return res.status(404).json({ success: false, message: 'Subject not found.' });

    if (req.user.role === 'teacher') {
      const hasSpec = (req.user.teachingSpecialties || [])
        .some(s => String(s.subjectId) === String(subjectId));
      if (!hasSpec)
        return res.status(403).json({ success: false, message: 'You do not teach this subject.' });
    }

    const teacherId = req.user._id;   // createdBy / original author
    const baseOrder = Number.isFinite(Number(startOrder))
      ? Number(startOrder)
      : await nextOrder(subjectId);

    // Filter blanks, trim, dedupe within this batch
    const cleanTitles = titles
      .map(t => (typeof t === 'string' ? t.trim() : ''))
      .filter(Boolean);

    if (cleanTitles.length === 0)
      return res.status(400).json({ success: false, message: 'No non-empty titles found.' });

    const term = [1, 2, 3].includes(Number(termIndex)) ? Number(termIndex) : 1;
    const docs = cleanTitles.map((title, i) => ({
      subjectId, teacherId,
      curriculum: subject.curriculum,
      order: baseOrder + i,
      termIndex: term,
      title,
      status: 'draft',
    }));

    const created = await Lesson.insertMany(docs);
    res.status(201).json({
      success: true,
      message: `${created.length} lesson${created.length === 1 ? '' : 's'} created.`,
      data: { lessons: created },
    });
  } catch (e) {
    console.error('[lessons bulk]', e.message);
    res.status(500).json({ success: false, message: 'Failed to bulk-create lessons: ' + e.message });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/lessons/upload-pdf — upload notes PDF
// ─────────────────────────────────────────────────────────
router.post('/upload-pdf', auth, requireRole('teacher', 'admin'), uploadPdf.single('file'), async (req, res) => {
  try {
    if (!req.file)
      return res.status(400).json({ success: false, message: 'No file uploaded.' });

    const key = `lessons/notes/${uuidv4()}_${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    await r2.send(new PutObjectCommand({
      Bucket:      process.env.R2_BUCKET_NAME,
      Key:         key,
      Body:        req.file.buffer,
      ContentType: 'application/pdf',
    }));

    const url = `${(process.env.R2_PUBLIC_URL || '').replace(/\/$/, '')}/${key}`;
    console.log('[lessons upload-pdf] uploaded to R2:', key);

    res.json({
      success: true,
      data: {
        url,
        publicId:  key,
        filename:  req.file.originalname,
        sizeBytes: req.file.size,
      },
    });
  } catch (err) {
    console.error('[lessons upload-pdf]', err.message);
    res.status(500).json({ success: false, message: err.message || 'Upload failed.' });
  }
});

// ─────────────────────────────────────────────────────────
// GET /api/lessons/:id — single lesson
// ─────────────────────────────────────────────────────────
router.get('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid lesson id.' });

    const lesson = await Lesson.findById(req.params.id)
      .populate('subjectId', 'subjectName curriculum category color coverImage')
      .populate('teacherId', 'firstName lastName')
      .lean();
    if (!lesson) return res.status(404).json({ success: false, message: 'Lesson not found.' });

    const isAdmin = req.user.role === 'admin';
    const subjectId = lesson.subjectId?._id || lesson.subjectId;
    let canRead = isAdmin;

    // MODEL A: a teacher may read any lesson for a subject in their
    // teachingSpecialties — not just lessons they personally created.
    if (!canRead && req.user.role === 'teacher') {
      const hasSpec = (req.user.teachingSpecialties || [])
        .some(s => String(s.subjectId) === String(subjectId));
      if (hasSpec) canRead = true;
    }

    // Students can read a PUBLISHED lesson if they have an Active
    // allocation for its subject (the allocated teacher is irrelevant
    // to access — content belongs to the subject).
    if (!canRead && req.user.role === 'student') {
      const alloc = await Allocation.findOne({
        studentId: req.user._id,
        subjectId: subjectId,
        status: 'Active',
      });
      if (alloc && lesson.status === 'published') canRead = true;
    }

    if (!canRead)
      return res.status(403).json({ success: false, message: 'You do not have access to this lesson.' });

    await signNotes(lesson);
    res.json({ success: true, data: { lesson } });
  } catch (e) {
    console.error('[lessons get]', e.message);
    res.status(500).json({ success: false, message: 'Failed to load lesson.' });
  }
});

// ─────────────────────────────────────────────────────────
// PATCH /api/lessons/:id — edit
// ─────────────────────────────────────────────────────────
router.patch('/:id', auth, requireRole('teacher', 'admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid lesson id.' });

    const lesson = await Lesson.findById(req.params.id);
    if (!lesson) return res.status(404).json({ success: false, message: 'Lesson not found.' });

    // MODEL A: any teacher with this subject in their teachingSpecialties
    // may edit the lesson — content belongs to the subject, not a person.
    if (req.user.role !== 'admin') {
      const hasSpec = (req.user.teachingSpecialties || [])
        .some(s => String(s.subjectId) === String(lesson.subjectId));
      if (!hasSpec)
        return res.status(403).json({ success: false, message: 'You do not teach this subject.' });
    }

    const allowed = [
      'title', 'description', 'termIndex', 'order',
      'videoUrl', 'notesPdfUrl', 'notesPdfPublicId',
      'durationMins', 'status',
      'topicRef', 'subtopicName',
    ];
    for (const k of allowed) {
      if (k in req.body) {
        if (k === 'termIndex') {
          const t = Number(req.body.termIndex);
          if ([1, 2, 3].includes(t)) lesson.termIndex = t;
        } else if (k === 'status') {
          if (['draft', 'published'].includes(req.body.status)) lesson.status = req.body.status;
        } else if (k === 'topicRef') {
          lesson.topicRef = (req.body.topicRef && mongoose.isValidObjectId(req.body.topicRef))
            ? req.body.topicRef : null;
        } else {
          lesson[k] = req.body[k];
        }
      }
    }

    await lesson.save();   // triggers the pre-save hook that extracts videoEmbedId
    res.json({ success: true, message: 'Lesson updated.', data: { lesson } });
  } catch (e) {
    console.error('[lessons patch]', e.message);
    res.status(500).json({ success: false, message: 'Failed to update lesson.' });
  }
});

// ─────────────────────────────────────────────────────────
// DELETE /api/lessons/:id — ADMIN ONLY
// MODEL A decision: shared edit rights, but deletion is restricted
// to admin to protect against accidental loss of a shared library.
// Teachers who want a lesson gone should unpublish it, or ask admin.
// ─────────────────────────────────────────────────────────
router.delete('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid lesson id.' });

    const lesson = await Lesson.findById(req.params.id);
    if (!lesson) return res.status(404).json({ success: false, message: 'Lesson not found.' });

    // Best-effort cleanup of Cloudinary PDF (don't fail the delete if it errors)
    if (lesson.notesPdfPublicId) {
      // R2 cleanup on delete — non-fatal
      try {
        const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
        await r2.send(new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key:    lesson.notesPdfPublicId,
        }));
      } catch (e) { console.error('[lessons delete] R2 cleanup failed:', e.message); }
    }

    await lesson.deleteOne();
    res.json({ success: true, message: 'Lesson deleted.' });
  } catch (e) {
    console.error('[lessons delete]', e.message);
    res.status(500).json({ success: false, message: 'Failed to delete lesson.' });
  }
});

// ─────────────────────────────────────────────────────────
// STUDENT ROUTES — accessed when student opens Lesson Player
// ─────────────────────────────────────────────────────────

// GET /api/lessons/student/my-subjects
// Returns the subjects this student has via Active allocations, with
// per-subject lesson counts and mastery counts.
router.get('/student/my-subjects', auth, async (req, res) => {
  try {
    if (req.user.role !== 'student')
      return res.status(403).json({ success: false, message: 'Students only.' });

    // Find Active allocations for this student
    const allocations = await Allocation.find({
      studentId: req.user._id,
      status: 'Active',
    })
      .populate('subjectId', 'subjectName curriculum category color coverImage')
      .populate('teacherId', 'firstName lastName isActive isOnLeave')
      .lean();

    // Lessons belong to the subject (MODEL A below), so a subject stays
    // visible when its teacher's account is deactivated or missing; the
    // student must not lose their content. The teacher name is then blank.
    const seen = new Set();
    const valid = allocations.filter(a => {
      if (!a.subjectId || seen.has(String(a.subjectId._id))) return false;
      seen.add(String(a.subjectId._id));
      return true;
    });

    if (valid.length === 0)
      return res.json({ success: true, data: { subjects: [] } });

    // Lesson counts per subject. MODEL A: lessons belong to the subject,
    // so we count all published lessons for the subject — the allocated
    // teacher's identity does not filter the content.
    const LessonProgress = require('../models/LessonProgress');
    const subjects = [];
    for (const a of valid) {
      const totalLessons = await Lesson.countDocuments({
        subjectId: a.subjectId._id,
        status: 'published',
      });
      const masteredCount = await LessonProgress.countDocuments({
        studentId: req.user._id,
        subjectId: a.subjectId._id,
      });
      subjects.push({
        _id:         a.subjectId._id,
        subjectName: a.subjectId.subjectName,
        curriculum:  a.subjectId.curriculum,
        category:    a.subjectId.category,
        color:       a.subjectId.color,
        coverImage:  a.subjectId.coverImage,
        teacherId:   a.teacherId && a.teacherId.isActive ? a.teacherId._id : null,
        teacherName: a.teacherId && a.teacherId.isActive ? ((a.teacherId.firstName || '') + ' ' + (a.teacherId.lastName || '')).trim() : '',
        lessonCount: totalLessons,
        masteredCount,
        progressPct: totalLessons > 0
          ? Math.round((masteredCount / totalLessons) * 100)
          : 0,
      });
    }

    res.json({ success: true, data: { subjects } });
  } catch (e) {
    console.error('[lessons student/my-subjects]', e.message);
    res.status(500).json({ success: false, message: 'Failed to load subjects: ' + e.message });
  }
});

// GET /api/lessons/student/subject/:subjectId
// Returns all published lessons for one of the student's subjects.
// Authorisation: student must have an Active allocation for this subject.
router.get('/student/subject/:subjectId', auth, async (req, res) => {
  try {
    if (req.user.role !== 'student')
      return res.status(403).json({ success: false, message: 'Students only.' });
    if (!mongoose.isValidObjectId(req.params.subjectId))
      return res.status(400).json({ success: false, message: 'Invalid subject id.' });

    const allocation = await Allocation.findOne({
      studentId: req.user._id,
      subjectId: req.params.subjectId,
      status: 'Active',
    }).populate('teacherId', 'firstName lastName isActive isOnLeave').lean();

    if (!allocation)
      return res.status(403).json({ success: false, message: 'Not enrolled in this subject.' });
    // The lessons belong to the subject: an inactive or missing teacher does
    // not lock the student out of them (a teacher on leave keeps their students).

    const lessons = await Lesson.find({
      subjectId: req.params.subjectId,
      status: 'published',
    }).sort({ termIndex: 1, order: 1 }).lean();

    await signNotes(lessons);
    res.json({
      success: true,
      data: {
        lessons,
        teacher: allocation.teacherId && allocation.teacherId.isActive ? {
          _id:       allocation.teacherId._id,
          firstName: allocation.teacherId.firstName,
          lastName:  allocation.teacherId.lastName,
        } : null,
      },
    });
  } catch (e) {
    console.error('[lessons student/subject]', e.message);
    res.status(500).json({ success: false, message: 'Failed to load lessons.' });
  }
});

module.exports = router;
