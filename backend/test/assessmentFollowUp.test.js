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
let invoice = inv, request = null, deleted = [], updates = [], mail = [], booked = [], byId = null, reminded = [], record = null, markedPaid = [], invUpdates = [], lastFind = null
const realLoad = Module._load
Module._load = function (req, ...rest) {
  if (/(^|\/)AssessmentRequest$/.test(req)) return {
    findOne: async () => request, updateOne: async (q, u) => { updates.push(u.$set) },
    find: (q) => { lastFind = q; return { select: () => ({ lean: async () => booked }) } },
    findById: async () => record,
  }
  if (/(^|\/)markInvoicePaid$/.test(req)) return { markInvoicePaid: async (id, o) => { markedPaid.push(o) } }
  if (/(^|\/)Invoice$/.test(req)) return { findById: async (id) => (byId ? byId[String(id)] || null : invoice), deleteOne: async (q) => { deleted.push(String(q._id)); invoice = null }, updateOne: async (q, u) => { invUpdates.push(u.$set) } }
  if (/(^|\/)invoiceReminders$/.test(req)) return { sendReminder: async (i, o) => { if (i.billedToEmail === 'bad@example.com') throw new Error('mailbox refused'); reminded.push({ no: i.invoiceNo, kind: o.kind, purpose: i.purpose, autoRemind: i.autoRemind, status: i.status, restarted: i.followUpRestartedAt instanceof Date }) } }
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
    assert.strictEqual(updates[0].outcome, 'pulled_out')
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

const post = (url, body) => new Promise((ok, no) => {
  const data = JSON.stringify(body || {}); const u = new URL(url)
  const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
    res => { let b = ''; res.on('data', c => b += c); res.on('end', () => ok({ status: res.statusCode, json: JSON.parse(b) })) })
  r.on('error', no); r.end(data)
})

test('following up every booked assessment: a look first, then the send', async () => {
  booked = [
    { requestRef: 'ASR-1', studentFirstName: 'Asha', studentLastName: 'K', parent1FirstName: 'P', parent1LastName: 'One', parent1Email: 'one@example.com', invoiceId: 'i1', invoiceNo: 'INV-1' },
    { requestRef: 'ASR-2', studentFirstName: 'Ben', studentLastName: 'M', parent1Email: 'two@example.com', invoiceId: 'i2', invoiceNo: 'INV-2' },
    { requestRef: 'ASR-3', studentFirstName: 'Cy', studentLastName: 'N', parent1Email: 'three@example.com', invoiceId: 'i3', invoiceNo: 'INV-3' },
    { requestRef: 'ASR-4', studentFirstName: 'Di', studentLastName: 'O', parent1Email: 'bad@example.com', invoiceId: 'i4', invoiceNo: 'INV-4' },
  ]
  byId = {
    // Stopped by the old three-week rule and marked overdue: followed up again, as an invitation.
    i1: { invoiceNo: 'INV-1', totalDue: 45, paidAmount: 0, status: 'overdue', autoRemind: false, billedToEmail: 'one@example.com', createdAt: day(1) },
    i2: { invoiceNo: 'INV-2', totalDue: 45, paidAmount: 45, status: 'paid', billedToEmail: 'two@example.com' },
    // i3 has no invoice left.
    i4: { invoiceNo: 'INV-4', totalDue: 45, paidAmount: 0, status: 'sent', billedToEmail: 'bad@example.com', createdAt: day(1) },
  }
  reminded = []; mail = []
  const app = require('express')(); app.use(require('express').json()); app.use('/api/assessment', router)
  const server = http.createServer(app); await new Promise(r => server.listen(0, r))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/assessment/follow-ups'
  try {
    const look = await post(url, {})
    // Families already marked enrolled, waiting or pulled out are not written to.
    assert.deepStrictEqual(lastFind.outcome, { $in: ['', null] })
    assert.deepStrictEqual(look.json.data.ready.map(r => r.invoiceNo), ['INV-1', 'INV-4'])
    assert.deepStrictEqual(look.json.data.skipped.map(r => r.reason), ['already paid', 'invoice not found'])
    assert.strictEqual(reminded.length, 0)

    const go = await post(url, { send: true })
    assert.match(go.json.message, /^Sending 2 follow-ups now/)
    await new Promise(r => setTimeout(r, 1400))
    assert.deepStrictEqual(reminded, [{ no: 'INV-1', kind: 'assessment', purpose: 'assessment', autoRemind: true, status: 'sent', restarted: true }])
    assert.match(mail.at(-1).subject, /^Assessment follow-ups sent: 1 of 2$/)
    assert.match(mail.at(-1).text, /Di O \(INV-4\): mailbox refused/)
  } finally { await new Promise(r => server.close(r)); byId = null }
})

const patch = (url, body) => new Promise((ok, no) => {
  const data = JSON.stringify(body || {}); const u = new URL(url)
  const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'PATCH', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
    res => { let b = ''; res.on('data', c => b += c); res.on('end', () => ok({ status: res.statusCode, json: JSON.parse(b) })) })
  r.on('error', no); r.end(data)
})
const fresh = (over = {}) => { const d = { _id: 'r9', requestRef: 'ASR-9', status: 'payment_pending', invoiceId: ID, outcome: '', saved: 0, ...over }; d.save = async () => { d.saved++ }; d.toObject = () => ({ ...d }); return d }

test('marking what became of a family: enrolled, waiting, pulled out, cleared', async () => {
  const app = require('express')(); app.use(require('express').json()); app.use('/api/assessment', router)
  const server = http.createServer(app); await new Promise(r => server.listen(0, r))
  const url = 'http://127.0.0.1:' + server.address().port + '/api/assessment/requests/r9/outcome'
  try {
    // Enrolled, fee paid in cash: the invoice is marked paid and the request follows.
    record = fresh(); invoice = { ...inv }; markedPaid = []; invUpdates = []; deleted = []
    let r = await patch(url, { outcome: 'enrolled', feePaid: true, feeMethod: 'Cash', note: 'Starts in January' })
    assert.match(r.json.message, /^Marked enrolled\. Invoice SM-INV-2026-1201-01 marked paid \(Cash\)\.$/)
    assert.strictEqual(markedPaid[0].paidAmount, 45)
    assert.match(markedPaid[0].note, /^Cash, recorded when the student was marked enrolled/)
    assert.deepStrictEqual([record.outcome, record.status, record.outcomeNote], ['enrolled', 'payment_received', 'Starts in January'])

    // Enrolled, fee not yet paid: the invoice stays, only the follow-ups stop.
    record = fresh(); invoice = { ...inv }; markedPaid = []; invUpdates = []
    r = await patch(url, { outcome: 'enrolled' })
    assert.strictEqual(markedPaid.length, 0)
    assert.strictEqual(invUpdates[0].autoRemind, false)
    assert.strictEqual(record.status, 'payment_pending')

    // Waiting: follow-ups pause, nothing else changes.
    record = fresh(); invoice = { ...inv }; invUpdates = []
    r = await patch(url, { outcome: 'waiting' })
    assert.match(r.json.message, /Follow-ups are paused\.$/)
    assert.match(invUpdates[0].remindersStoppedReason, /waiting for the right time/)

    // Clearing the mark resumes the follow-ups it paused.
    record = fresh({ outcome: 'waiting' }); invoice = { ...inv, autoRemind: false, remindersStoppedReason: 'The family is waiting for the right time: follow-ups paused' }; invUpdates = []
    r = await patch(url, { outcome: '' })
    assert.strictEqual(invUpdates[0].autoRemind, true)
    assert.deepStrictEqual([record.outcome, record.outcomeAt], ['', null])

    // Pulled out: the unpaid invoice goes and the request is closed.
    record = fresh(); invoice = { ...inv }; deleted = []
    r = await patch(url, { outcome: 'pulled_out' })
    assert.deepStrictEqual(deleted, [ID])
    assert.deepStrictEqual([record.outcome, record.status, record.invoiceId], ['pulled_out', 'withdrawn', null])

    // Pulled out with money already received: the invoice is kept.
    record = fresh(); invoice = { ...inv, paidAmount: 20 }; deleted = []; invUpdates = []
    r = await patch(url, { outcome: 'pulled_out' })
    assert.strictEqual(deleted.length, 0)
    assert.match(r.json.message, /has a payment on it, so it was kept/)

    assert.strictEqual((await patch(url, { outcome: 'graduated' })).status, 400)
  } finally { await new Promise(r => server.close(r)) }
})
