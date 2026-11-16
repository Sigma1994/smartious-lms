/**
 * models/DocumentDownload.js — one record per email address that asked
 * for a gated document on the website (routes/downloads.js).
 *
 * The address is only trusted once the visitor has typed the six digit
 * code we emailed to it (verifiedAt). Every file they then take is
 * appended to `downloads`. `consent` records whether they agreed to
 * receive marketing emails; only consenting addresses are copied into
 * the CRM as an enquiry, which is what lead campaigns send to.
 */
const mongoose = require('mongoose')

const documentDownloadSchema = new mongoose.Schema({
  email:       { type: String, required: true, unique: true, lowercase: true, trim: true },
  name:        { type: String, trim: true, maxlength: 120 },
  phone:       { type: String, trim: true, maxlength: 40 },
  country:     { type: String, trim: true, maxlength: 60 },

  consent:     { type: Boolean, default: false },
  consentAt:   { type: Date, default: null },

  // Email verification: a hash of the current code, never the code itself.
  codeHash:    { type: String, default: '' },
  codeExpires: { type: Date, default: null },
  codeSentAt:  { type: Date, default: null },
  attempts:    { type: Number, default: 0 },
  verifiedAt:  { type: Date, default: null },

  downloads: [{
    _id: false,
    doc: { type: String, required: true },
    at:  { type: Date, default: Date.now },
    ip:  { type: String, default: '' },
  }],
  lastDownloadAt: { type: Date, default: null, index: true },
}, { timestamps: true })

module.exports = mongoose.model('DocumentDownload', documentDownloadSchema)
