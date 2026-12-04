const test = require('node:test')
const assert = require('node:assert')
const Module = require('node:module')
const http = require('node:http')

const B = require('../src/lib/bankDetails')

const LOCAL = { transferType: 'local', accountName: ' Sample  Teacher ', bankName: 'Equity Bank Kenya', branch: 'Westlands', accountNumber: '0123 4567 89012', bankCode: '68', mpesa: '0700000000' }
const SWIFT = { transferType: 'swift', accountName: 'Sample Abroad', bankName: 'Sample International Bank', swiftCode: 'sampgb2l', iban: 'gb29 nwbk 6016 1331 9268 19', bankCountry: 'United Kingdom', accountCurrency: 'usd' }

test('bank details are tidied, and anything that is not a bank account is dropped', () => {
  const d = B.cleanBankDetails(LOCAL)
  assert.deepStrictEqual(d, { transferType: 'local', accountName: 'Sample Teacher', bankName: 'Equity Bank Kenya', branch: 'Westlands', accountNumber: '0123456789012', bankCode: '68' })
  assert.deepStrictEqual(B.bankDetailProblems(d), [])
  const s = B.cleanBankDetails(SWIFT)
  assert.strictEqual(s.swiftCode, 'SAMPGB2L')
  assert.strictEqual(s.iban, 'GB29NWBK60161331926819')
  assert.strictEqual(s.accountCurrency, 'USD')
  assert.deepStrictEqual(B.bankDetailProblems(s), [])
})

test('incomplete details are explained in words', () => {
  assert.deepStrictEqual(B.bankDetailProblems(null), ['No bank details have been added.'])
  const p = B.bankDetailProblems(B.cleanBankDetails({ transferType: 'local', accountName: 'A', bankName: 'B', accountNumber: '12' }))
  assert.match(p.join(' '), /Add the branch\./)
  assert.match(p.join(' '), /account number/)
  const q = B.bankDetailProblems(B.cleanBankDetails({ transferType: 'swift', accountName: 'A', bankName: 'B', swiftCode: 'BAD', iban: '123' }))
  assert.match(q.join(' '), /SWIFT or BIC code/)
  assert.match(q.join(' '), /IBAN does not look right/)
  assert.match(q.join(' '), /country of the bank/)
  assert.strictEqual(B.bankDetailsComplete(B.cleanBankDetails(SWIFT)), true)
})

test('an account is quoted back by its last four characters only', () => {
  assert.strictEqual(B.maskedAccount(B.cleanBankDetails(LOCAL)), '•••• 9012')
  assert.strictEqual(B.maskedAccount(B.cleanBankDetails(SWIFT)), '•••• 6819')
})

test('the bank schedule builds with local and SWIFT payments', async () => {
  const { buildBankSchedulePdfBuffer } = require('../src/lib/bankSchedulePdf')
  const pdf = await buildBankSchedulePdfBuffer({ periodLabel: 'December 2026', reference: 'SM-SAL-2026-12', approvedByName: 'A Principal', approvedAt: new Date(), records: [
    { teacherName: 'Sample Teacher', currency: 'KES', netPay: 85000, bankSnapshot: B.cleanBankDetails(LOCAL) },
    { teacherName: 'Sample Abroad', currency: 'USD', netPay: 900, bankSnapshot: B.cleanBankDetails(SWIFT) },
  ] })
  assert.strictEqual(pdf.subarray(0, 4).toString(), '%PDF')
  assert.ok(pdf.length > 5000)
})

// ── The flow: draft, approved by the Principal, paid ─────────────────
let me = { _id: 'u-admin', role: 'admin', firstName: 'Ada', lastName: 'Principal' }
const people = { t1: { _id: 't1', role: 'teacher', firstName: 'Sample', lastName: 'Teacher', bankDetails: B.cleanBankDetails(LOCAL) }, t2: { _id: 't2', role: 'teacher', firstName: 'No', lastName: 'Bank' } }
let records = [], mail = [], userUpdates = []
const rec = (id, teacherId, status = 'draft') => { const r = { _id: id, teacherId, teacherName: people[teacherId].firstName + ' ' + people[teacherId].lastName, teacherEmail: teacherId + '@example.com', periodLabel: 'December 2026', periodMonth: 12, periodYear: 2026, basicSalary: 90000, currency: 'KES', deductions: [{ label: 'Tax', amount: 5000 }], tuitionExtras: [], status }; r.save = async () => r; r.toObject = () => ({ ...r }); return r }
const chain = (v) => ({ select: () => chain(v), sort: () => chain(v), lean: async () => v, then: (ok) => ok(v) })
const realLoad = Module._load
Module._load = function (req, ...rest) {
  if (/(^|\/)models\/Payroll$/.test(req)) return {
    findById: (id) => chain(records.find(r => r._id === id) || null),
    find: (q) => chain(records.filter(r => (!q.periodMonth || r.periodMonth === q.periodMonth) && (!q.status || (q.status.$in ? q.status.$in.includes(r.status) : r.status === q.status)))),
  }
  if (/(^|\/)models\/User$/.test(req)) return {
    findById: (id) => chain(people[id] || null),
    find: () => chain(Object.values(people)),
    updateOne: async (q, u) => { userUpdates.push({ id: q._id, set: u.$set }); if (people[q._id]) people[q._id].bankDetails = u.$set.bankDetails },
  }
  if (/(^|\/)middleware\/auth$/.test(req)) return { auth: (q, r, n) => { q.user = me; n() }, requireRole: (...roles) => (q, r, n) => roles.includes(q.user.role) ? n() : r.status(403).json({ success: false, message: 'Not allowed.' }) }
  if (req === 'nodemailer') return { createTransport: () => ({ sendMail: async (m) => { mail.push(m) } }) }
  return realLoad.call(this, req, ...rest)
}
process.env.EMAIL_USER = 'u'; process.env.EMAIL_PASSWORD = 'p'
const router = require('../src/routes/payroll')
Module._load = realLoad

const call = (base, method, path, body) => new Promise((ok, no) => {
  const data = body ? JSON.stringify(body) : ''; const u = new URL(base + path)
  const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
    res => { const c = []; res.on('data', x => c.push(x)); res.on('end', () => { const buf = Buffer.concat(c); let json = null; try { json = JSON.parse(buf.toString()) } catch (e) { /* a PDF */ } ok({ status: res.statusCode, json, buf, type: res.headers['content-type'] }) }) })
  r.on('error', no); r.end(data)
})
async function withServer(run) {
  const app = require('express')(); app.use(require('express').json()); app.use('/api/payroll', router)
  const server = http.createServer(app); await new Promise(r => server.listen(0, r))
  try { await run('http://127.0.0.1:' + server.address().port + '/api/payroll') } finally { await new Promise(r => server.close(r)) }
}

test('a salary is paid only after the Principal approves it, and each step tells the staff member', async () => {
  records = [rec('p1', 't1'), rec('p2', 't2')]; mail = []
  await withServer(async base => {
    // Nothing approved yet: no bank schedule, and nothing can be marked paid.
    me = { _id: 'u-fin', role: 'accountant', firstName: 'Fin', lastName: 'Ance' }
    assert.strictEqual((await call(base, 'GET', '/bank-schedule.pdf?month=12&year=2026')).status, 409)
    assert.match((await call(base, 'POST', '/p1/mark-paid', {})).json.message, /not been approved by the Principal/)
    // Finance cannot approve.
    assert.strictEqual((await call(base, 'POST', '/p1/approve', {})).status, 403)

    // The Principal approves the month: payslips go out, the account is fixed on each record.
    me = { _id: 'u-admin', role: 'admin', firstName: 'Ada', lastName: 'Principal' }
    const ap = await call(base, 'POST', '/approve-month', { month: 12, year: 2026 })
    assert.match(ap.json.message, /^2 salaries approved for December 2026\. 2 payslips emailed\. No complete bank details for: No Bank\.$/)
    assert.deepStrictEqual(records.map(r => r.status), ['approved', 'approved'])
    assert.strictEqual(records[0].netPay, 85000)
    assert.strictEqual(records[0].bankSnapshot.accountNumber, '0123456789012')
    assert.strictEqual(records[0].approvedByName, 'Ada Principal')
    assert.match(mail[0].subject, /^Your payslip: December 2026/)
    assert.match(mail[0].html, /approved for payment/)
    assert.match(mail[0].html, /Equity Bank Kenya, account •••• 9012/)

    // A later change to someone's details does not touch what was approved.
    me = { ...people.t1 }
    const put = await call(base, 'PUT', '/my/bank', { ...LOCAL, accountNumber: '9999999999' })
    assert.strictEqual(put.status, 200)
    assert.strictEqual(records[0].bankSnapshot.accountNumber, '0123456789012')
    assert.match((await call(base, 'PUT', '/my/bank', { transferType: 'local', accountName: 'X' })).json.message, /Add the name of the bank/)

    // Finance: the schedule names who is missing, then downloads without them.
    me = { _id: 'u-fin', role: 'accountant', firstName: 'Fin', lastName: 'Ance' }
    const miss = await call(base, 'GET', '/bank-schedule.pdf?month=12&year=2026')
    assert.strictEqual(miss.status, 409)
    assert.deepStrictEqual(miss.json.missing, ['No Bank'])
    const pdf = await call(base, 'GET', '/bank-schedule.pdf?month=12&year=2026&skipMissing=1')
    assert.strictEqual(pdf.type, 'application/pdf')
    assert.strictEqual(pdf.buf.subarray(0, 4).toString(), '%PDF')
    // An approved salary cannot be edited by Finance.
    assert.match((await call(base, 'PATCH', '/p1', { basicSalary: 1 })).json.message, /return it to draft/)

    // Marked paid: the staff member is told, with the three-day notice.
    mail = []
    const paid = await call(base, 'POST', '/p1/mark-paid', { paymentRef: 'TRX-1' })
    assert.match(paid.json.message, /up to 3 working days/)
    assert.strictEqual(records[0].status, 'paid')
    assert.match(mail[0].subject, /^Salary paid: December 2026/)
    assert.match(mail[0].html, /has been sent to your bank account/)
    assert.match(mail[0].html, /Please allow up to 3 working days/)
    assert.match(mail[0].html, /TRX-1/)
  })
})
