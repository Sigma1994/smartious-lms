const mongoose = require('mongoose')

/**
 * SchoolReview — a rating of the school given by a parent or student from
 * the portal's "How are we doing?" box. Kept by the school; nothing is
 * shown publicly unless the person allowed it AND an administrator
 * approved it. See lib/reviewPrompt.js.
 */
const schoolReviewSchema = new mongoose.Schema({
  user:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role:  { type: String, enum: ['student', 'parent'], required: true },
  name:  { type: String, default: '' },
  stars: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '', maxlength: 1500 },
  // Consent given by the person: may this be shown on the website, and how signed.
  allowPublish: { type: Boolean, default: false },
  showAs: { type: String, enum: ['first_name', 'anonymous'], default: 'anonymous' },
  // Set by an administrator.
  status: { type: String, enum: ['new', 'approved', 'hidden'], default: 'new', index: true },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decidedAt: { type: Date, default: null },
}, { timestamps: true })

module.exports = mongoose.model('SchoolReview', schoolReviewSchema)
