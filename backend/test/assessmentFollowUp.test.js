const test = require('node:test')
const assert = require('node:assert')
const Module = require('node:module')
const http = require('node:http')

process.env.PAYSTACK_SECRET_KEY = 'sk_test_sample'
process.env.JWT_SECRET = 'a-test-secret'

const F = require('../src/lib/assessmentFollowUp')
const R = require('../src/lib/invoiceReminders')

const ID = '64b0000000000000000000a1'
const day = (n) => new Date(Date.UTC(2026, 11, n, 9))
const inv = {
  _id: ID, invoiceNo: 'SM-INV-2026-1201-01', purpose: 'assessment', programmeLabel: 'Diagnostic Assessment',
  currency: 'USD', totalDue: 45, paidAmount: 0, status: 'sent', billedToName: 'A Parent', billedToEmail: 'parent@example.com',
  studentName: 'Sample Student', studentGrade: 'Year 7', createdAt: day(1), issueDate: day(1), dueDate: day(8),
}

test('an assessment invoice is recognised by its purpose, or by its label on older invoices', () => {
  assert.strictEqual(F.isAssessmentInvoice(inv), true)
  assert.strictEqual(F.isAssessmentInvoice({ programmeLabel: 'Diagnostic Assessment' }), true)
  assert.strictEqual(F.isAssessmentInvoice({ programmeLabel: 'Home Tuition Programme' }), false)
})

test('follow-ups go every two days from the day of issue, whatever the due date', () => {
  assert.strictEqual(R.reminderKindFor(inv, day(2)), null)             // too soon after issue
  assert.strictEqual(R.reminderKindFor(inv, day(3)), 'assessment')     // two days on, long before the due date
  assert.strictEqual(R.reminderKindFor({ ...inv, lastReminderAt: day(3) }, day(4)), null)
  assert.strictEqual(R.reminderKindFor({ ...inv, lastReminderAt: day(3) }, day(5)), 'assessment')
  // Past the due date it is still an invitation, never "overdue".
  assert.strictEqual(R.reminderKindFor({ ...inv, lastReminderAt: day(18) }, day(20)), 'assessment')
  // Paid, cancelled or switched off: nothing.
  assert.strictEqual(R.reminderKindFor({ ...inv, status: 'paid' }, day(20)), null)
  assert.strictEqual(R.reminderKindFor({ ...inv, autoRemind: false }, day(20)), null)
  // Tuition invoices keep their own rules.
  assert.strictEqual(R.reminderKindFor({ ...inv, purpose: '', programmeLabel: 'Tuition', lastReminderAt: day(18) }, day(20)), null)
})

test('the follow-up invites; it never says the family owes money or is late', () => {
  const html = R.buildReminderHTML({ ...inv, status: 'overdue' }, 'overdue'), text = R.buildReminderText(inv, 'overdue')
  for (const out of [html, text]) {
    assert.doesNotMatch(out, /overdue|unpaid|outstanding|remains|arrange payment|uninterrupted/i)
    assert.match(out, /nothing is owed until you decide to go ahead/)
    assert.match(out, /M-PESA|M-Pesa/)
    assert.match(out, /Equity Bank Kenya/)
    assert.match(out, /api\/paystack\/pay\/64b0/)
    assert.match(out, /api\/assessment\/withdraw\/64b0/)
  }
  assert.match(html, /place is held for you/)
  assert.match(F.subjectFor(inv), /^Sample Student’s assessment: the place is held for you$/)
})

// ── "We are no longer going ahead" ───────────────────────────────────
let invoice = inv, request = null, deleted = [], updates = [], mail = []
const realLoad = Module._load
Module._load = function (req, ...rest) {
  if (/(^|\/)AssessmentRequest$/.test(req)) return { findOne: async () => request, updateOne: async (q, u) => { updates.push(u.$set) } }
  if (/(^|\/)Invoice$/.test(req)) return { findById: async () => invoice, deleteOne: async (q) => { deleted.push(String(q._id)); invoice = null } }
  if (/(^|\/)issueInvoice$/.test(req)) return { issueInvoice: async () => ({}) }
  if (/(^|\/)middleware\/auth$/.test(req)) return { auth: (q, r, n) => n(), requireRole: () => (q, r, n) => n() }
  if (req === 'nodemailer') return { createTransport: () => ({ sendMail: async (m) => { mail.push(m) } }) }
  return realLoad.call(this, req, ...rest)
}
process.env.EMAIL_USER = 'u'; process.env.EMAIL_PASSWORD = 'p'
const router = require('../src/routes/assessment')
Module._load = realLoad

async function withServer(run) {
  const app = require('express')(); app.use('/api/assessment', router)
  const server = http.createServer(app); await new Promise(r => server.listen(0, r))
  try { await run('http://127.0.0.1:' + server.address().port + '/api/assessment/withdraw/') } finally { await new Promise(r => server.close(r)) }
}
const get = (url) => new Promise((ok, no) => http.get(url, res => { let b = ''; res.on('data', c => b += c); res.on('end', () => ok({ status: res.statusCode, body: b })) }).on('error', no))

test('opening the link only asks; confirming closes the request and removes the invoice', async () => {
  invoice = { ...inv }; request = { _id: 'r1', requestRef: 'ASR-1', internalNotes: 'Called once.' }; deleted = []; updates = []; mail = []
  await withServer(async base => {
    const ask = await get(base + F.withdrawTokenFor(inv))
    assert.strictEqual(ask.status, 200)
    assert.match(ask.body, /Close the assessment request for Sample Student\?/)
    assert.strictEqual(deleted.length, 0)

    const done = await get(base + F.withdrawTokenFor(inv) + '?go=1')
    assert.match(done.body, /Your assessment request is closed/)
    assert.deepStrictEqual(deleted, [ID])
    assert.strictEqual(updates[0].status, 'withdrawn')
    assert.strictEqual(updates[0].invoiceId, null)
    assert.match(updates[0].internalNotes, /Called once\.\n.*withdrew through the follow-up email\. Invoice SM-INV-2026-1201-01 removed\./)
    await new Promise(r => setTimeout(r, 20))
    assert.match(mail[0].subject, /^Assessment withdrawn: Sample Student \(ASR-1\)$/)

    // Opening it again is harmless.
    const again = await get(base + F.withdrawTokenFor(inv) + '?go=1')
    assert.match(again.body, /Your assessment request is closed/)
    assert.strictEqual(deleted.length, 1)

    const forged = await get(base + ID + '.' + 'f'.repeat(32) + '?go=1')
    assert.strictEqual(forged.status, 404)
  })
})

test('an invoice with money on it, or a tuition invoice, is never removed by the link', async () => {
  await withServer(async base => {
    invoice = { ...inv, paidAmount: 20 }; deleted = []
    assert.match((await get(base + F.withdrawTokenFor(inv) + '?go=1')).body, /already received a payment/)
    invoice = { ...inv, purpose: '', programmeLabel: 'Home Tuition Programme' }
    assert.strictEqual((await get(base + F.withdrawTokenFor(inv) + '?go=1')).status, 404)
    assert.strictEqual(deleted.length, 0)
  })
})
