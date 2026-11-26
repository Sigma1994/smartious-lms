const mongoose = require('mongoose')

/**
 * StoryVideo — a short video in which a parent or student tells their
 * Smartious story. The file is private in R2; see lib/storyVideos.js for
 * the consent rules.
 */
const storyVideoSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role: { type: String, enum: ['student', 'parent'], required: true },
  name: { type: String, default: '' },
  title: { type: String, default: '' },
  note:  { type: String, default: '' },

  key:       { type: String, required: true, unique: true },
  filename:  { type: String, default: '' },
  mimeType:  { type: String, default: '' },
  sizeBytes: { type: Number, default: 0 },

  // The sender's own agreement that the school may share the video.
  consent:   { type: Boolean, default: false },
  consentAt: { type: Date, default: null },
  // For a student's video: a parent or guardian's consent.
  parentConsent:       { type: String, enum: ['not_needed', 'pending', 'given'], default: 'not_needed' },
  parentConsentBy:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  parentConsentByName: { type: String, default: '' },
  parentConsentAt:     { type: Date, default: null },
  parentConsentHow:    { type: String, default: '' },   // 'portal', or the admin's note (phone call, signed form)

  status:    { type: String, enum: ['new', 'approved', 'declined'], default: 'new', index: true },
  adminNote: { type: String, default: '' },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decidedAt: { type: Date, default: null },
}, { timestamps: true })

module.exports = mongoose.model('StoryVideo', storyVideoSchema)
