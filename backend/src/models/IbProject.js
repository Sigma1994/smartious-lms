/**
 * models/IbProject.js — one student's piece of IB coursework: an Extended
 * Essay, an internal assessment, the Visual Arts artworks, CAS, the MYP
 * Personal Project. Assigned by the IB coordinator from a template
 * (models/IbTemplate.js), whose fields it copies.
 *
 * The student works through the milestones, uploads drafts, artworks and
 * evidence, keeps reflections and (for CAS) experiences. The supervisor
 * records meetings, comments, approves or returns each milestone and keeps
 * a predicted mark against the criteria. Files are private: only the R2 key
 * is stored (ib/<projectId>/…) and they open through short-lived signed
 * links (routes/ib.js).
 */
const mongoose = require('mongoose')
const { PROGRAMMES, KINDS, PROJECT_STATUSES, MILESTONE_STATUSES, FILE_KINDS, EXPERIENCE_STATUSES } = require('../constants/ib')

const Id = mongoose.Schema.Types.ObjectId
const by = { by: { type: Id, ref: 'User', default: null }, name: { type: String, default: '' }, role: { type: String, default: '' }, at: { type: Date, default: Date.now } }

const ibProjectSchema = new mongoose.Schema({
  student:     { type: Id, ref: 'User', required: true, index: true },
  studentName: { type: String, default: '' },
  supervisor:  { type: Id, ref: 'User', default: null, index: true },
  supervisorName: { type: String, default: '' },
  template:    { type: Id, ref: 'IbTemplate', default: null },
  session:     { type: String, default: '', trim: true, maxlength: 40, index: true },   // e.g. "May 2027"

  // Copied from the template when assigned
  templateKey: { type: String, default: '' },
  name:        { type: String, required: true },
  programme:   { type: String, enum: PROGRAMMES, required: true, index: true },
  kind:        { type: String, enum: KINDS, required: true, index: true },
  level:       { type: String, default: '' },
  subjectName: { type: String, default: '', index: true },
  weighting:   { type: String, default: '' },
  wordLimit:   { type: Number, default: null },
  markedBy:    { type: String, default: 'teacher' },
  maxMark:     { type: Number, default: null },
  criteria:    [{ _id: false, key: String, label: String, max: Number }],
  features:    { type: mongoose.Schema.Types.Mixed, default: {} },
  guidance:    { type: String, default: '' },

  // The student's work
  title:            { type: String, default: '', trim: true, maxlength: 300 },
  researchQuestion: { type: String, default: '', trim: true, maxlength: 600 },
  // Extended Essay: subject-focused, or interdisciplinary with a second subject and a framework
  pathway:          { type: String, default: '' },
  secondSubject:    { type: String, default: '', trim: true, maxlength: 120 },
  framework:        { type: String, default: '' },
  rationale:        { type: String, default: '', maxlength: 8000 },
  wordCount:        { type: Number, default: 0 },
  status:   { type: String, enum: PROJECT_STATUSES, default: 'not_started', index: true },
  dueDate:  { type: Date, default: null, index: true },
  milestones: [{
    _id: false, key: String, label: String, dueDate: { type: Date, default: null },
    status: { type: String, enum: MILESTONE_STATUSES, default: 'todo' },
    submittedAt: { type: Date, default: null }, studentNote: { type: String, default: '', maxlength: 1000 },
    reviewedAt: { type: Date, default: null }, reviewedByName: { type: String, default: '' }, feedback: { type: String, default: '', maxlength: 3000 },
  }],
  files: [{
    key: { type: String, required: true }, filename: { type: String, default: '' }, mimeType: { type: String, default: '' }, sizeBytes: { type: Number, default: 0 },
    kind: { type: String, enum: FILE_KINDS, default: 'draft' }, milestoneKey: { type: String, default: '' },
    caption: { type: String, default: '', maxlength: 600 },
    text: { type: String, default: '', maxlength: 6000 },      // the artwork text for a selected piece
    // Artworks
    title: { type: String, default: '', maxlength: 200 }, medium: { type: String, default: '', maxlength: 160 }, size: { type: String, default: '', maxlength: 80 },
    selected: { type: Boolean, default: false },
    uploadedAt: { type: Date, default: Date.now }, uploadedByName: { type: String, default: '' },
  }],
  reflections: [{ stage: { type: String, default: '', maxlength: 80 }, text: { type: String, maxlength: 6000 }, at: { type: Date, default: Date.now } }],
  meetings:    [{ heldAt: { type: Date, default: Date.now }, summary: { type: String, maxlength: 3000 }, ...by }],
  comments:    [{ text: { type: String, maxlength: 3000 }, ...by }],
  // CAS
  experiences: [{
    title: String, description: { type: String, default: '' }, strands: [String], outcomes: [String], stages: [String],
    startDate: { type: Date, default: null }, endDate: { type: Date, default: null }, hours: { type: Number, default: null },
    supervisorName: { type: String, default: '' }, supervisorContact: { type: String, default: '' },
    isProject: { type: Boolean, default: false }, reflection: { type: String, default: '' },
    status: { type: String, enum: EXPERIENCE_STATUSES, default: 'planned' }, feedback: { type: String, default: '' },
  }],
  // The supervisor's working mark; never shown as a final grade.
  predicted: { scores: { type: mongoose.Schema.Types.Mixed, default: {} }, total: { type: Number, default: null }, note: { type: String, default: '', maxlength: 2000 }, byName: { type: String, default: '' }, at: { type: Date, default: null } },
  // Originality check (lib/ibIntegrity.js): the text the student checked, and
  // what it shares with other texts checked at the school. The text itself
  // is never sent to a browser.
  integrity: {
    text: { type: String, default: '', select: false },
    source: { type: String, default: '' },          // 'pasted' or the file's name
    words: { type: Number, default: 0 }, score: { type: Number, default: null },
    matches: { type: mongoose.Schema.Types.Mixed, default: [] },
    checkedAt: { type: Date, default: null }, checkedByName: { type: String, default: '' },
  },
  reminded: [String],                             // deadline reminders already emailed (lib/ibReminders.js)
  uploads: { type: Number, default: 0 },          // upload links issued (capped)
  assignedBy: { type: Id, ref: 'User', default: null },
}, { timestamps: true })

ibProjectSchema.index({ student: 1, templateKey: 1, subjectName: 1 })

module.exports = mongoose.model('IbProject', ibProjectSchema)
