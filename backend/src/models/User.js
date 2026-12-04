const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['admin','accountant','sales','ops_manager','dos','teacher','student','parent','demo','qa'], default: 'student' },
  grade: String,

  // ── PROGRAMME ENROLMENT (students) ──
  // Which Smartious programme the student is enrolled in.
  //   Academic programmes  — Homeschool, Tuition, IUFP — have a
  //     curriculum + subjects + teacher allocations + lessons.
  //   Advisory programmes  — Study Abroad, Pre-University — are
  //     advisory services with no curriculum/subjects/teaching.
  programme: {
    type: String,
    enum: ['Homeschool', 'Tuition', 'IUFP', 'Study Abroad', 'Pre-University'],
  },
  // How the student learns (lib/learningMode.js): Virtual = online,
  // In-person = at a centre (records only, no online-lesson emails),
  // Hybrid = per lesson (LiveClass.deliveryMode).
  deliveryMode: {
    type: String,
    enum: ['Virtual', 'In-person', 'Hybrid'],
  },
  // The Nairobi day (YYYY-MM-DD) whose timetable was last emailed to an
  // In-person / Hybrid family (lib/dailyTimetable.js), so a restart never
  // sends it twice.
  timetableEmailedFor: { type: String, default: '' },

  // Student enrollment fields (only relevant when role === 'student')
  // - curriculum: string for students (one curriculum), array for teachers (multi-curriculum)
  // - gradeLevel: student's current grade/year (e.g., 'Year 10', 'Grade 11')
  // - subjects: list of subject NAMES the student is enrolled in (string array)
  // - studentSubjects: same as subjects, kept for clarity (legacy alias)
  curriculum: {
    type: mongoose.Schema.Types.Mixed,  // string OR array depending on role
    default: ''
  },
  gradeLevel: {
    type: String,
    default: null,
  },
  // The class teacher the Dean assigned (students). Shown on term reports.
  classTeacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // Student subjects (strings, e.g. "Mathematics", "Physics")
  subjects: {
    type: [String],
    default: [],
  },
  // Teacher subject ObjectId references (used by Allocation/Subject system)
  // Renamed from old `subjects` field to avoid collision
  subjectRefs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Subject' }],
  // ── Password reset ───────────────────────────────────────
  avatar: { type: String, default: '' },   // profile photo URL (R2 or base64)
  // 2FA — email OTP for password change verification
  otpCode:      { type: String,  default: undefined },
  otpExpires:   { type: Date,    default: undefined },
  otpVerified:  { type: Boolean, default: false },

  passwordResetToken:   { type: String, default: undefined },
  passwordResetExpires: { type: Date,   default: undefined },

  // ── Teacher weekly availability ──────────────────────────
  // Array of time windows the teacher is available to teach.
  // Used to auto-generate timetable entries on student enrollment.
  // Each slot: { dayOfWeek: 'Mon', startTime: '09:00', endTime: '10:00' }
  availability: [{
    dayOfWeek:  { type: String, enum: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], required: true },
    startTime:  { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    endTime:    { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    _id: false,
  }],

  // PHASE 3-5 REFACTOR: Teacher teaching specialties (multi-curriculum support)
  teachingSpecialties: [{
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject' },
    curriculum: { type: String, enum: [
      // New 15-curriculum catalog
      'CambridgePrimary', 'CambridgeLowerSec', 'CambridgeIGCSE', 'CambridgeALevel',
      'EdexcelPrimary', 'EdexcelLowerSec', 'EdexcelIGCSE', 'EdexcelALevel',
      'AQALowerSec', 'AQAGCSE', 'AQAALevel',
      'IBPYP', 'IBMYP', 'IBDP',
      'BNC', 'American', 'Canadian', 'KenyaCBE', 'KCSE',
      // Legacy — pre-2026-08 name for CBE. Retained so existing records
      // stay valid; migrate-cbc-to-cbe.js converts them.
      'KenyaCBC',
      // Legacy values (backwards-compat for existing records — not used for new writes)
      'IB', 'IGCSE', 'A-Level', 'IB Diploma', 'IB MYP', 'Kenya CBC', 'IUFP',
    ] }
  }],
  phone: String,
  bio: String,
  avatar: String,
  // ── Parent contact (for students) ────────────────────────
  // parentEmail is used for fee reminders and class notifications
  // even if the parent doesn't have a portal account.
  parentEmail:   { type: String, default: '' },
  parentName:    { type: String, default: '' },
  parentPhone:   { type: String, default: '' },

  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  children: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  linkedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // For parents: students they manage
  linkedParents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // For students: parents managing them

  // ── TEACHER PROFILE FIELDS (Phase: profiles) ──
  qualifications: [{ type: String, trim: true }],          // e.g. ["B.Ed. Mathematics, University of Nairobi 2022"]
  certifications: [{ type: String, trim: true }],          // e.g. ["Cambridge IGCSE Mathematics certified", "TSC registered"]
  specializations: [{ type: String, trim: true }],         // e.g. ["Calculus", "Mechanics"]
  yearsOfExperience: { type: Number, min: 0, max: 70, default: 0 },

  // Display title / job role (distinct from `role` which is the system
  // permission level). e.g. "Senior Mathematics Teacher", "Head of Sciences",
  // "Lead Tutor". Free-text but admin picks from suggested presets in the UI.
  jobTitle: { type: String, trim: true, default: '' },
  // Teachers only: 'teacher' (qualified), 'trainee' (in training) or
  // 'support' (lesson preparation and resources). See constants/qa.js.
  teacherCategory: { type: String, enum: ['teacher', 'trainee', 'support'], default: 'teacher' },
  // Extra responsibilities on top of the main role, e.g. a Dean &
  // Operations account that also holds Quality Assurance, or an
  // accountant who also teaches. requireRole honours these
  // (middleware/auth.js); 'teacher' also lets the account work in the
  // teacher portal in teaching mode, and lists it with the teachers
  // (lib/teachers.js).
  additionalRoles: { type: [{ type: String, enum: ['qa', 'teacher'] }], default: [] },

  // ── ADMIN → TEACHER EMAIL HISTORY ──
  // A record of branded emails an admin has sent this teacher from the
  // Teacher Management "Email" tab. Append-only audit trail.
  sentEmails: [{
    subject:   { type: String, trim: true },
    kind:      { type: String, trim: true },     // memo / meeting / commendation / notice / custom
    sentAt:    { type: Date, default: Date.now },
    sentBy:    { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    sentByName:{ type: String, trim: true },
  }],

  // Default meeting URL (Zoom personal room, Google Meet, etc.) pre-filled
  // when teacher schedules a new live class. Overridable per-class.
  defaultMeetingLink: { type: String, trim: true, default: '' },

  // ── STUDENT-SPECIFIC PROFILE FIELDS (Phase: profiles) ──
  admissionNumber: {
    type: String,
    trim: true,
    sparse: true,   // allows null, enforces uniqueness when set
    unique: true,
    index: true,
  },
  dateOfBirth: { type: Date, default: null },
  lastBirthdayEmailYear: { type: Number, default: null }, // year the community birthday email was last sent
  homeAddress: { type: String, trim: true, maxlength: 500 },
  medicalNotes: { type: String, trim: true, maxlength: 500 },
  
  // STUDENT STATUS MANAGEMENT
  studentStatus: { 
    type: String, 
    enum: ['Active', 'Graduated', 'Inactive', 'Removed', 'Non-Paying'], 
    default: 'Active'
  },
  statusChangedAt: Date,
  statusChangedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Admin who made the change
  statusReason: String,
  // CLEAN ARCHIVE: set when a student is marked left or graduated,
  // and on their parents once no active child remains. Archived
  // accounts vanish from every active list but keep every record,
  // and reinstatement clears the flag with history intact.
  archived:   { type: Boolean, default: false, index: true },
  archivedAt: Date,
  academicYear: { type: String, default: '' },   // current cohort, e.g. '2026/2027' // Reason for status change (graduation, parent removal, fee default, etc.)

  // Per-user email notification preferences, managed from the profile.
  // Every send site checks these; operational mail (welcome, billing,
  // show cause, password) is never optional.
  // The user's own IANA time zone (e.g. Europe/London), detected by the
  // browser at sign-in. Lesson emails add the time in this zone when it is
  // not Nairobi time. Empty = unknown (Nairobi assumed).
  timezone: { type: String, default: '' },

  emailPrefs: {
    classReminders: { type: Boolean, default: true },   // 30 minute class reminders
    classUpdates:   { type: Boolean, default: true },   // manual class created or changed
    examNotices:    { type: Boolean, default: true },   // exam scheduled notices
    resultsEmails:  { type: Boolean, default: true },   // results and report digests
  },
  
  // TEACHER STATUS & LEAVE MANAGEMENT
  teacherStatus: {
    type: String,
    enum: ['Active', 'On Leave Pending', 'On Leave Approved', 'Left'],
    default: 'Active'
  },
  
  isActive:       { type: Boolean, default: true },

  // ── Fee / Billing ────────────────────────────────────────
  // Agreed monthly fee for this student's programme
  agreedFee:      { type: Number, default: 0 },          // e.g. 400 (USD)
  feeCurrency:    { type: String, enum: ['USD','KES','UGX','TZS','GBP','EUR','AED'], default: 'USD' },
  // Billing cycle: day of month fees are due (1-28)
  billingDay:     { type: Number, default: 15, min: 1, max: 28 },
  // Last payment date and next due date (auto-computed but stored for quick access)
  lastPaidDate:   { type: Date, default: null },
  nextDueDate:    { type: Date, default: null },
  // Billing note (e.g. "Pays via M-Pesa", "Discount applied")
  billingNote:    { type: String, default: '' },
  // Reminder preference
  feeReminderSent:{ type: Date, default: null }, // last reminder sent

  // ── Break / Leave ──────────────────────────────────────
  // DOS sets onBreak=true to deactivate reminders & check-in for a student.
  // Admin can do the same for staff.
  onBreak:        { type: Boolean, default: false },
  breakType:      { type: String, enum: ['holiday','mid_term_break','end_term_break','summer_break','medical_leave','fee_hold','other',''], default: '' },
  breakStart:     { type: Date, default: null },
  breakEnd:       { type: Date, default: null },
  breakNote:      { type: String, default: '' },
  breakBlocksAccess: { type: Boolean, default: false }, // true only when the pause suspends portal access (e.g. fee hold)
  // ── Review and story pop-up ────────────────────────────
  // When this parent or student was last asked for a Google review or a story video
  // (lib/reviewPrompt.js).
  reviewPrompt: {
    lastShownAt:       { type: Date, default: null },   // any pop-up answered
    lastDismissedAt:   { type: Date, default: null },   // "Not now" on the Google ask
    googleOpenedAt:    { type: Date, default: null },   // opened the Google review page
    videoDismissedAt:  { type: Date, default: null },   // "Not now" on the story video ask
  },
  // ── Staff pause ────────────────────────────────────────
  // Staff on a break keep their account but cannot use the portal until
  // the pause is lifted or endAt passes (lib/staffPause.js).
  staffPause: {
    active:  { type: Boolean, default: false },
    reason:  { type: String, enum: ['break', 'leave', 'medical_leave', 'review', 'other', ''], default: '' },
    note:    { type: String, default: '' },
    startAt: { type: Date, default: null },
    endAt:   { type: Date, default: null },
    by:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  isDemo: { type: Boolean, default: false }, // PHASE 3: Protect main admin from deletion
  isMainAdmin: { type: Boolean, default: false }, // PHASE 3: Protect main admin from deletion
  isOnLeave: { type: Boolean, default: false }, // Teacher on approved leave (their students stay with them; lessons in the leave are cancelled)
  leaveStartDate: Date,
  leaveEndDate: Date,
  
  plan: { type: String, enum: ['Basic','Premium','IGCSE Pack','Staff'], default: 'Basic' },
  xp: { type: Number, default: 0 },
  streak: { type: Number, default: 0 },
  lastActive: Date,
  lastLogin:  Date,
  verificationToken: { type: String },
  verificationTokenExpiry: { type: Date },
  isEmailVerified: { type: Boolean, default: false },
  mustChangePassword: { type: Boolean, default: false }, // Only true for student/parent accounts created by admin
  credentialsSentCount: { type: Number, default: 0 },
  lastCredentialsSentAt: { type: Date },
  admissionPackSentAt: { type: Date },      // when the Admission Pack email went out (lib/admissionPack.js)
  // The bank account salary is paid into (lib/bankDetails.js). Private:
  // left out of every query unless asked for by name, so it never rides
  // along where a user record is sent to a screen.
  bankDetails: { type: new mongoose.Schema({
    transferType:  { type: String, enum: ['local', 'swift'], default: 'local' },
    accountName:   { type: String, default: '' },
    bankName:      { type: String, default: '' },
    branch:        { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    bankCode:      { type: String, default: '' },
    swiftCode:     { type: String, default: '' },
    iban:          { type: String, default: '' },
    routingNumber: { type: String, default: '' },
    bankAddress:   { type: String, default: '' },
    bankCountry:   { type: String, default: '' },
    beneficiaryAddress: { type: String, default: '' },
    accountCurrency:    { type: String, default: '' },
    intermediaryBank:   { type: String, default: '' },
    updatedAt:     { type: Date, default: null },
    updatedByName: { type: String, default: '' },
  }, { _id: false }), default: undefined, select: false },
}, { timestamps: true });

// Hash password before saving (existing hook — DO NOT REMOVE)
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Auto-generate admission number for students on first save (Phase: profiles)
userSchema.pre('save', async function(next) {
  if (this.role === 'student' && !this.admissionNumber) {
    try {
      const Counter = require('./Counter')
      const year = new Date().getFullYear()
      const counter = await Counter.findOneAndUpdate(
        { _id: 'admission-' + year },
        { $inc: { seq: 1 } },
        { new: true, upsert: true }
      )
      const padded = String(counter.seq).padStart(3, '0')
      this.admissionNumber = 'SH/' + year + '/' + padded
    } catch (err) {
      console.error('[admission-number] generation failed:', err.message)
      // Don't block save — admission number can be assigned later
    }
  }
  next()
});

userSchema.methods.comparePassword = async function(pw) {
  return bcrypt.compare(pw, this.password);
};

// PHASE 3-5: Helper method to generate temporary password
userSchema.statics.generateTempPassword = function() {
  return Math.random().toString(36).substring(2, 14) + Math.random().toString(36).substring(2, 8);
};

module.exports = mongoose.model('User', userSchema);
