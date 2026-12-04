/**
 * models/Invoice.js
 * Persistent invoice records — one per issued invoice.
 */
const mongoose = require('mongoose')

const lineItemSchema = new mongoose.Schema({
  description: { type: String, required: true },
  sessions:    { type: String, default: '' },   // e.g. "3 sessions"
  duration:    { type: String, default: '' },   // e.g. "1 hr"
  ratePerHr:   { type: Number, default: 0 },
  amount:      { type: Number, required: true },
}, { _id: false })

// One row per reminder actually sent, so the accountant can see the
// full history rather than just a count.
const reminderSchema = new mongoose.Schema({
  sentAt:   { type: Date, default: Date.now },
  sentTo:   { type: String, default: '' },
  kind:     { type: String, enum: ['upcoming', 'due', 'overdue', 'manual', 'assessment'], default: 'manual' },
  // 'auto' for the scheduler, otherwise the user who pressed Send.
  sentBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  automatic:{ type: Boolean, default: false },
  note:     { type: String, default: '' },
}, { _id: false })

const invoiceSchema = new mongoose.Schema({
  invoiceNo:    { type: String, required: true, unique: true, index: true },
  issueDate:    { type: Date,   required: true },
  dueDate:      { type: Date,   default: null },

  // ── Bill To ──────────────────────────────────────────────
  billedToName:    { type: String, required: true },
  billedToAddress: { type: String, default: '' },
  billedToEmail:   { type: String, default: '' },

  // ── Student ───────────────────────────────────────────────
  studentName:  { type: String, default: '' },
  studentGrade: { type: String, default: '' },
  subject:      { type: String, default: '' },

  // Link to the student record, so reminders can check whether the
  // student is on a break before chasing the parent.
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },

  // ── Service period ────────────────────────────────────────
  // The stretch of tuition this invoice pays for. The reminder
  // scheduler works from servicePeriodEnd: the next invoice is due
  // as the current period runs out, so a reminder goes three days
  // before that date.
  servicePeriodStart: { type: Date, default: null },
  servicePeriodEnd:   { type: Date, default: null, index: true },

  // ── Reminders ─────────────────────────────────────────────
  // Set false to exclude an invoice from automatic chasing, e.g. a
  // scholarship place or an account in dispute.
  autoRemind:      { type: Boolean, default: true },
  reminders:       { type: [reminderSchema], default: [] },
  lastReminderAt:  { type: Date, default: null },
  reminderCount:   { type: Number, default: 0 },

  // ── Programme ─────────────────────────────────────────────
  // What the invoice is for, where that changes how it is followed up:
  // 'assessment' for the fee offered when an assessment request is accepted.
  purpose: { type: String, default: '' },
  // When staff restarted the follow-ups on an assessment invoice (the
  // 45-day long stop is then counted from here, not from the issue date).
  followUpRestartedAt: { type: Date, default: null },
  programmeLabel: { type: String, default: '' },  // e.g. "HOME TUITION PROGRAMME · 13 July – 21 August 2026 (6 weeks)"

  // ── Line items ────────────────────────────────────────────
  lineItems: [lineItemSchema],
  currency:  { type: String, enum: ['USD','KES','UGX','TZS','GBP','EUR','AED'], default: 'USD' },

  // ── Totals ────────────────────────────────────────────────
  subtotal:    { type: Number, default: 0 },
  discount:    { type: Number, default: 0 },
  vatPct:      { type: Number, default: 0 },
  vatAmount:   { type: Number, default: 0 },
  totalDue:    { type: Number, required: true },

  // ── Status ───────────────────────────────────────────────
  status: {
    type: String,
    enum: ['draft', 'sent', 'paid', 'overdue', 'cancelled'],
    default: 'sent',
    index: true,
  },
  paidAt:     { type: Date, default: null },
  paidAmount: { type: Number, default: 0 },
  // How the invoice came to be marked paid ('manual', 'paystack',
  // 'paystack-legacy', 'fee-collection') and by whom. Absent on
  // invoices paid before these fields existed.
  paidSource:   { type: String, default: '' },
  paidMarkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // Set when a person cancels an invoice (PATCH /:id/status). Cancelled
  // invoices are kept as records, never deleted.
  cancelledAt:  { type: Date, default: null },
  cancelledBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  cancelReason: { type: String, default: '' },     // 'manual' when a person cancelled it
  // The three-week rule: an invoice still unpaid three weeks after it was
  // issued stops being chased automatically, but stays OPEN (unpaid, in
  // "Who has not paid", markable as paid whenever the money comes in).
  // Staff can still send a reminder by hand, or resume automatic ones.
  remindersStoppedAt:     { type: Date, default: null },
  remindersStoppedReason: { type: String, default: '' },

  // ── Notes ────────────────────────────────────────────────
  paymentNote: { type: String, default: '' },
  notes:       { type: String, default: '' },

  // ── Meta ─────────────────────────────────────────────────
  issuedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // Signature shown on the invoice email and PDF. Set from the
  // creator's role: sales/admissions invoices are signed by the
  // Head of Admission Team, all others by the Head of Finance.
  issuedByName:  { type: String, default: '' },
  issuedByTitle: { type: String, default: '' },
  emailSentTo: { type: String, default: '' },
  emailSentAt: { type: Date, default: null },

}, { timestamps: true })

invoiceSchema.index({ status: 1, createdAt: -1 })
invoiceSchema.index({ billedToEmail: 1 })
invoiceSchema.index({ issueDate: -1 })
// Drives the nightly reminder scan.
invoiceSchema.index({ status: 1, autoRemind: 1, servicePeriodEnd: 1 })
invoiceSchema.index({ dueDate: 1, status: 1 })

module.exports = mongoose.model('Invoice', invoiceSchema)
