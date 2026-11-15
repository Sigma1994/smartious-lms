/**
 * models/JobOpening.js — a position advertised on the public /careers page.
 *
 * Staff write it in the Careers module (Admin, Dean & Operations, QA). While
 * its status is "open" and its closing date has not passed, it is listed on
 * /careers and has its own page at /careers/<slug>, which the website build
 * also writes as static HTML with JobPosting data so search engines index it.
 * Applications that answer it carry its id (models/JobApplication.js).
 *
 * The picture is public: it is stored in R2 under site-media/careers/ and
 * served from R2_PUBLIC_URL.
 */
const mongoose = require('mongoose')
const { POSITIONS, OPENING_STATUSES, OPENING_EMPLOYMENT, WORKPLACES } = require('../constants/careers')

const lines = [{ type: String, trim: true, maxlength: 400 }]

const jobOpeningSchema = new mongoose.Schema({
  title:      { type: String, required: true, trim: true, maxlength: 140 },
  slug:       { type: String, required: true, unique: true, index: true },
  position:   { type: String, enum: POSITIONS, required: true },          // which application form it uses
  department: { type: String, default: '', trim: true, maxlength: 80 },
  employment: { type: String, enum: OPENING_EMPLOYMENT, default: 'full_time' },
  workplace:  { type: String, enum: WORKPLACES, default: 'remote' },
  city:       { type: String, default: '', trim: true, maxlength: 80 },
  country:    { type: String, default: '', trim: true, maxlength: 80 },
  applicantCountries: [{ type: String, trim: true, maxlength: 80 }],      // remote roles: where applicants may live
  pay:        { type: String, default: '', trim: true, maxlength: 160 },  // shown only when filled in
  summary:    { type: String, default: '', trim: true, maxlength: 320 },
  description: { type: String, default: '', trim: true, maxlength: 6000 },
  responsibilities: lines,
  requirements: lines,
  niceToHave: lines,
  offer: lines,
  image: {
    key: { type: String, default: '' },
    alt: { type: String, default: '', trim: true, maxlength: 200 },
  },
  closingDate: { type: Date, default: null },
  status:      { type: String, enum: OPENING_STATUSES, default: 'draft', index: true },
  publishedAt: { type: Date, default: null },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true })

module.exports = mongoose.model('JobOpening', jobOpeningSchema)
