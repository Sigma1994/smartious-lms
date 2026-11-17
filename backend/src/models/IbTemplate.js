/**
 * models/IbTemplate.js — one kind of IB coursework the school sets:
 * the Extended Essay, a subject's internal assessment, the Visual Arts
 * artworks, the MYP Personal Project. The IB coordinator (the Dean) edits
 * templates in the IB Projects module; the starting set comes from
 * constants/ib.js DEFAULT_TEMPLATES. A project copies its template when it
 * is assigned (lib/ib.js snapshot), so editing a template later does not
 * rewrite work in progress.
 */
const mongoose = require('mongoose')
const { PROGRAMMES, KINDS, LEVELS, MARKED_BY } = require('../constants/ib')

const ibTemplateSchema = new mongoose.Schema({
  seedVersion: { type: Number, default: 0 },                   // which constants/ib.js SEED_VERSION a starting template was written from
  key:       { type: String, default: '', index: true },      // the starting templates' own key; '' for ones the school adds
  name:      { type: String, required: true, trim: true, maxlength: 120 },
  programme: { type: String, enum: PROGRAMMES, required: true, index: true },
  kind:      { type: String, enum: KINDS, required: true },
  level:     { type: String, enum: LEVELS, default: '' },
  weighting: { type: String, default: '', maxlength: 80 },
  wordLimit: { type: Number, default: null },
  markedBy:  { type: String, enum: MARKED_BY, default: 'teacher' },
  maxMark:   { type: Number, default: null },
  criteria:  [{ _id: false, key: String, label: String, max: Number }],
  milestones: [{ _id: false, key: String, label: String }],
  features:  { type: mongoose.Schema.Types.Mixed, default: {} },
  guidance:  { type: String, default: '', maxlength: 3000 },
  active:    { type: Boolean, default: true, index: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true })

module.exports = mongoose.model('IbTemplate', ibTemplateSchema)
