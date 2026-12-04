/**
 * routes/payroll.js
 * Payroll management for accountants + teacher earnings.
 * Mounted at /api/payroll
 *
 * Accountant endpoints:
 *   GET    /api/payroll                      — list all payroll records (with filters)
 *   GET    /api/payroll/teachers             — list teachers for payroll setup
 *   POST   /api/payroll                      — create payroll record for a teacher/month
 *   PATCH  /api/payroll/:id                  — update salary, deductions
 *   POST   /api/payroll/:id/mark-paid        — mark paid + send payslip email
 *   DELETE /api/payroll/:id                  — delete draft
 *   GET    /api/payroll/:id/payslip-html     — get printable payslip HTML
 *   PATCH  /api/payroll/:id/extras/:extraId  — approve/reject a tuition extra
 *
 * Teacher endpoints:
 *   GET    /api/payroll/my                   — my payroll history
 *   POST   /api/payroll/my/extras            — submit a tuition extra claim
 *   DELETE /api/payroll/my/extras/:extraId   — delete pending claim
 *   GET    /api/payroll/:id/payslip-html     — download my payslip (must be own)
 *   GET    /api/payroll/my/bank              — my bank account for salary
 *   PUT    /api/payroll/my/bank              — add or change it
 *
 * The flow: Finance prepares a record (draft). The Principal approves it:
 * the payslip is emailed and the record joins the month's bank schedule,
 * a signed PDF Finance takes to the bank. Finance then marks it paid, and
 * the staff member is told the payment has been sent.
 *   POST   /api/payroll/:id/approve          — Principal
 *   POST   /api/payroll/approve-month        — Principal, every draft of a month
 *   POST   /api/payroll/:id/return-to-draft  — Principal, before payment
 *   GET    /api/payroll/bank-details         — Finance: everyone's bank account
 *   PUT    /api/payroll/bank-details/:userId — Finance: edit one
 *   GET    /api/payroll/bank-schedule.pdf    — Finance: the signed schedule
 */

const express  = require('express')
const router   = express.Router()
const nodemailer = require('nodemailer')
const { auth, requireRole } = require('../middleware/auth')
const User     = require('../models/User')
const Payroll  = require('../models/Payroll')
const { cleanBankDetails, bankDetailProblems, bankDetailsComplete, maskedAccount } = require('../lib/bankDetails')
const { buildBankSchedulePdfBuffer } = require('../lib/bankSchedulePdf')


// Branded payslip PDF. Guarded: if pdfkit is unavailable the payroll run
// must still complete and the email still send, just without the attachment.
let buildPayslipPdfBuffer = null
try { ({ buildPayslipPdfBuffer } = require('../lib/payslipPdf')) }
catch (e) { console.error('[payroll] payslip PDF disabled —', e.message) }
// Salaries are Finance's and the Principal's only.
const ACCT  = requireRole('admin', 'accountant')
// Approving a salary for payment is the Principal's alone.
const PRINCIPAL = requireRole('admin')
const DOS   = requireRole('admin', 'dos', 'accountant', 'ops_manager')
// A payslip is read by its owner, Finance and the Principal: nobody else.
const canReadRecord = (user, record) => ['admin', 'accountant'].includes(user.role) || String(record.teacherId) === String(user._id)
// Everyone who works for the school can be on payroll and read their own
// payslips: teachers and every other staff role.
const STAFF_ROLES = ['admin', 'accountant', 'sales', 'ops_manager', 'dos', 'teacher', 'qa']
const ROLE_LABEL = { admin:'Principal', accountant:'Finance', sales:'Admissions & Sales', ops_manager:'Dean & Operations', dos:'Dean of Studies', teacher:'Teacher', qa:'Quality Assurance' }
const isStaff = (user) => STAFF_ROLES.includes(user?.role) || (user?.additionalRoles || []).includes('teacher')
const roleLabel = (role) => ROLE_LABEL[role] || 'Staff'
const ok    = (res, data, msg) => res.json({ success:true, data, message:msg })
const fail  = (res, code, msg) => res.status(code).json({ success:false, message:msg })

function getTransporter() {
  const u = process.env.EMAIL_USER, p = process.env.EMAIL_PASSWORD
  if (!u||!p) return null
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST||'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT||'587',10),
    secure: parseInt(process.env.EMAIL_PORT||'587',10)===465,
    auth:{ user:u, pass:p },
  })
}

const money = (n, cur='KES') => {
  const s = ({KES:'KES ',USD:'$',GBP:'£'})[cur]||''
  return s+(n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
}

function computeNet(rec) {
  const extras = (rec.tuitionExtras||[]).filter(e=>e.status==='approved').reduce((s,e)=>s+e.totalAmount,0)
  const ded    = (rec.deductions||[]).reduce((s,d)=>s+d.amount,0)
  return { net:(rec.basicSalary||0)-ded+extras, totalDeductions:ded, totalApprovedExtras:extras }
}

// ── GET /api/payroll/staff (alias /teachers) ──────────────
// Everyone who can be put on payroll: teachers and all other staff.
async function listStaff(req, res) {
  try {
    const staff = await User.find({ role:{ $in:STAFF_ROLES }, isActive:true })
      .select('firstName lastName email currency role')
      .sort({ firstName:1, lastName:1 })
      .lean()
    const out = staff.map(s => ({ ...s, roleLabel: roleLabel(s.role) }))
    return ok(res, { staff: out, teachers: out })
  } catch(e) { return fail(res,500,e.message) }
}
router.get('/staff', auth, ACCT, listStaff)
router.get('/teachers', auth, ACCT, listStaff)

// ── GET /api/payroll/my ───────────────────────────────────
// Teacher: my payroll history + pending extras
router.get('/my', auth, async (req, res) => {
  try {
    if (!isStaff(req.user)) return fail(res,403,'Staff only.')
    const records = await Payroll.find({ teacherId:req.user._id })
      .sort({ periodYear:-1, periodMonth:-1 })
      .lean()
    return ok(res, { records })
  } catch(e) { return fail(res,500,e.message) }
})

// ── Bank details ──────────────────────────────────────────
// Salaries go to bank accounts only. Each member of staff keeps their own
// account up to date; Finance can correct it. Read by its owner, Finance
// and the Principal, and by nobody else.
async function saveBankDetails(userId, input, byName) {
  const details = cleanBankDetails(input || {})
  const problems = bankDetailProblems(details)
  if (problems.length) return { problems }
  details.updatedAt = new Date()
  details.updatedByName = byName
  await User.updateOne({ _id: userId }, { $set: { bankDetails: details } })
  return { details }
}
const nameOf = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(' ') || u?.email || 'staff'

router.get('/my/bank', auth, async (req, res) => {
  try {
    if (!isStaff(req.user)) return fail(res,403,'Staff only.')
    const me = await User.findById(req.user._id).select('+bankDetails').lean()
    return ok(res, { bankDetails: me?.bankDetails || null, problems: bankDetailProblems(me?.bankDetails) })
  } catch(e) { return fail(res,500,e.message) }
})

router.put('/my/bank', auth, async (req, res) => {
  try {
    if (!isStaff(req.user)) return fail(res,403,'Staff only.')
    const out = await saveBankDetails(req.user._id, req.body, nameOf(req.user))
    if (out.problems) return fail(res,400,out.problems.join(' '))
    return ok(res, { bankDetails: out.details, problems: [] }, 'Bank details saved. They will be used from the next payroll that is approved.')
  } catch(e) { return fail(res,500,e.message) }
})

router.get('/bank-details', auth, ACCT, async (req, res) => {
  try {
    const staff = await User.find({ role:{ $in:STAFF_ROLES }, isActive:true })
      .select('firstName lastName email role +bankDetails').sort({ firstName:1, lastName:1 }).lean()
    return ok(res, { staff: staff.map(u => ({
      _id: u._id, name: nameOf(u), email: u.email, roleLabel: roleLabel(u.role),
      bankDetails: u.bankDetails || null, complete: bankDetailsComplete(u.bankDetails),
    })) })
  } catch(e) { return fail(res,500,e.message) }
})

router.put('/bank-details/:userId', auth, ACCT, async (req, res) => {
  try {
    const target = await User.findById(req.params.userId).select('role additionalRoles firstName lastName').lean()
    if (!target || !isStaff(target)) return fail(res,404,'Staff member not found.')
    const out = await saveBankDetails(target._id, req.body, nameOf(req.user) + ' (Finance)')
    if (out.problems) return fail(res,400,out.problems.join(' '))
    return ok(res, { bankDetails: out.details }, `Bank details saved for ${nameOf(target)}.`)
  } catch(e) { return fail(res,500,e.message) }
})

// ── The bank schedule ─────────────────────────────────────
// The signed document Finance takes to the bank: every salary the
// Principal has approved for the month, with the account it goes to.
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
router.get('/bank-schedule.pdf', auth, ACCT, async (req, res) => {
  try {
    const month = parseInt(req.query.month,10), year = parseInt(req.query.year,10)
    if (!(month >= 1 && month <= 12) || !(year > 2000)) return fail(res,400,'Choose the month and year.')
    const all = await Payroll.find({ periodMonth:month, periodYear:year }).sort({ teacherName:1 }).lean()
    const approved = all.filter(r => r.status === 'approved' || r.status === 'paid')
    if (!approved.length) return fail(res,409,`No salaries for ${MONTHS[month-1]} ${year} have been approved by the Principal yet. The bank schedule is available once they are.`)
    const missing = approved.filter(r => !bankDetailsComplete(r.bankSnapshot))
    if (missing.length && !req.query.skipMissing)
      return res.status(409).json({ success:false, code:'MISSING_BANK_DETAILS', missing: missing.map(r => r.teacherName),
        message:`${missing.length} approved salar${missing.length===1?'y has':'ies have'} no complete bank details: ${missing.map(r=>r.teacherName).join(', ')}. Add the details and ask the Principal to approve again, or download the schedule without them.` })
    const records = approved.filter(r => bankDetailsComplete(r.bankSnapshot))
    if (!records.length) return fail(res,409,'None of the approved salaries has complete bank details yet.')
    const last = records.reduce((a,r) => (!a || new Date(r.approvedAt) > new Date(a.approvedAt) ? r : a), null)
    const pdf = await buildBankSchedulePdfBuffer({
      periodLabel:`${MONTHS[month-1]} ${year}`, reference:`SM-SAL-${year}-${String(month).padStart(2,'0')}`,
      records, approvedByName:last?.approvedByName || '', approvedAt:last?.approvedAt || new Date(),
    })
    res.setHeader('Content-Type','application/pdf')
    res.setHeader('Content-Disposition',`attachment; filename="Smartious-Salary-Schedule-${year}-${String(month).padStart(2,'0')}.pdf"`)
    return res.send(pdf)
  } catch(e) { return fail(res,500,e.message) }
})

// ── POST /api/payroll/my/extras ───────────────────────────
// Teacher submits a tuition extra claim (pending DOS/accountant approval)
router.post('/my/extras', auth, async (req, res) => {
  try {
    if (!isStaff(req.user)) return fail(res,403,'Staff only.')
    const { description, studentName, subject, sessions, ratePerSession, totalAmount, date, periodMonth, periodYear } = req.body

    if (!description || !totalAmount) return fail(res,400,'Description and amount required.')

    // Find or create payroll record for this period
    const month = parseInt(periodMonth,10) || new Date().getMonth()+1
    const year  = parseInt(periodYear,10)  || new Date().getFullYear()

    let record = await Payroll.findOne({ teacherId:req.user._id, periodMonth:month, periodYear:year })
    if (!record) {
      const teacher = await User.findById(req.user._id).select('firstName lastName email role').lean()
      const months  = ['January','February','March','April','May','June','July','August','September','October','November','December']
      record = await Payroll.create({
        teacherId:    req.user._id,
        teacherName:  teacher.firstName+' '+teacher.lastName,
        teacherEmail: teacher.email,
        staffRole:    roleLabel(teacher.role),
        periodLabel:  months[month-1]+' '+year,
        periodMonth:  month,
        periodYear:   year,
        basicSalary:  0,
        currency:     'KES',
        createdBy:    req.user._id,
      })
    }

    const extra = {
      description, studentName:studentName||'', subject:subject||'',
      sessions:parseInt(sessions,10)||1,
      ratePerSession:parseFloat(ratePerSession)||0,
      totalAmount:parseFloat(totalAmount),
      date:date?new Date(date):new Date(),
      status:'pending',
    }

    record.tuitionExtras.push(extra)
    const computed = computeNet(record)
    record.totalApprovedExtras = computed.totalApprovedExtras
    record.totalDeductions     = computed.totalDeductions
    record.netPay              = computed.net
    await record.save()

    return ok(res, { record }, 'Tuition extra submitted. Pending approval.')
  } catch(e) { return fail(res,500,e.message) }
})

// ── DELETE /api/payroll/my/extras/:extraId ────────────────
// Teacher deletes a pending extra
router.delete('/my/extras/:extraId', auth, async (req, res) => {
  try {
    if (!isStaff(req.user)) return fail(res,403,'Staff only.')
    const record = await Payroll.findOne({ teacherId:req.user._id, 'tuitionExtras._id':req.params.extraId })
    if (!record) return fail(res,404,'Not found.')
    const extra = record.tuitionExtras.id(req.params.extraId)
    if (!extra) return fail(res,404,'Extra not found.')
    if (extra.status !== 'pending') return fail(res,400,'Can only delete pending claims.')
    extra.deleteOne()
    const computed = computeNet(record)
    record.totalApprovedExtras = computed.totalApprovedExtras
    record.netPay = computed.net
    await record.save()
    return ok(res, {}, 'Claim deleted.')
  } catch(e) { return fail(res,500,e.message) }
})

// ── GET /api/payroll ──────────────────────────────────────
// Accountant: list all payroll records
router.get('/', auth, ACCT, async (req, res) => {
  try {
    const { month, year, status, teacherId } = req.query
    const filter = {}
    if (month)     filter.periodMonth = parseInt(month,10)
    if (year)      filter.periodYear  = parseInt(year,10)
    if (status)    filter.status      = status
    if (teacherId) filter.teacherId   = teacherId

    const records = await Payroll.find(filter)
      .sort({ periodYear:-1, periodMonth:-1, teacherName:1 })
      .lean()
    // Whether each can be paid: the account fixed at approval, or the
    // staff member's current one while the record is still a draft.
    const people = await User.find({ _id:{ $in:[...new Set(records.map(r=>String(r.teacherId)))] } }).select('+bankDetails').lean()
    const bankOf = new Map(people.map(u => [String(u._id), u.bankDetails || null]))
    for (const r of records) r.bankReady = bankDetailsComplete(r.bankSnapshot || bankOf.get(String(r.teacherId)))

    const summary = {
      total:     records.length,
      draft:     records.filter(r=>r.status==='draft').length,
      paid:      records.filter(r=>r.status==='paid').length,
      approved:  records.filter(r=>r.status==='approved').length,
      processing:records.filter(r=>r.status==='processing').length,
      totalGross:records.reduce((s,r)=>s+(r.basicSalary||0),0),
      totalNet:  records.reduce((s,r)=>s+(r.netPay||0),0),
      pendingExtras: records.reduce((s,r)=>s+(r.tuitionExtras||[]).filter(e=>e.status==='pending').length,0),
    }

    return ok(res, { records, summary })
  } catch(e) { return fail(res,500,e.message) }
})

// ── POST /api/payroll ─────────────────────────────────────
// Accountant: create payroll record
router.post('/', auth, ACCT, async (req, res) => {
  try {
    const { teacherId, periodMonth, periodYear, basicSalary, currency, deductions, paymentDate, paymentMethod } = req.body
    if (!teacherId || !periodMonth || !periodYear) return fail(res,400,'teacherId, periodMonth, periodYear required.')

    const teacher = await User.findById(teacherId).select('firstName lastName email role').lean()
    if (!teacher) return fail(res,404,'Staff member not found.')

    const months = ['January','February','March','April','May','June','July','August','September','October','November','December']

    // Check duplicate
    const exists = await Payroll.findOne({ teacherId, periodMonth:parseInt(periodMonth,10), periodYear:parseInt(periodYear,10) })
    if (exists) return fail(res,409,'Payroll record already exists for this staff member and period.')

    const deds = (deductions||[]).map(d=>({ label:d.label, amount:parseFloat(d.amount)||0 }))
    const dedTotal = deds.reduce((s,d)=>s+d.amount,0)
    const basic    = parseFloat(basicSalary)||0
    const net      = basic - dedTotal

    const record = await Payroll.create({
      teacherId,
      teacherName:  teacher.firstName+' '+teacher.lastName,
      teacherEmail: teacher.email,
      staffRole:    roleLabel(teacher.role),
      periodLabel:  months[parseInt(periodMonth,10)-1]+' '+periodYear,
      periodMonth:  parseInt(periodMonth,10),
      periodYear:   parseInt(periodYear,10),
      basicSalary:  basic,
      currency:     currency||'KES',
      deductions:   deds,
      totalDeductions: dedTotal,
      totalApprovedExtras: 0,
      netPay:       net,
      paymentDate:  paymentDate?new Date(paymentDate):null,
      paymentMethod:paymentMethod||'Bank transfer',
      status:       'draft',
      createdBy:    req.user._id,
    })

    return ok(res, { record }, 'Payroll created.')
  } catch(e) {
    if (e.code===11000) return fail(res,409,'Payroll record already exists for this teacher/period.')
    return fail(res,500,e.message)
  }
})

// ── PATCH /api/payroll/:id ────────────────────────────────
// Accountant: update payroll
router.patch('/:id', auth, ACCT, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res,404,'Not found.')
    if (record.status==='paid') return fail(res,400,'Cannot edit a paid record.')
    if (record.status==='approved') return fail(res,400,'This salary has been approved. Ask the Principal to return it to draft before changing it.')

    const { basicSalary, currency, deductions, paymentDate, paymentMethod, paymentNote, status } = req.body
    if (basicSalary  !== undefined) record.basicSalary   = parseFloat(basicSalary)||0
    if (currency     !== undefined) record.currency      = currency
    if (paymentDate  !== undefined) record.paymentDate   = paymentDate?new Date(paymentDate):null
    if (paymentMethod!== undefined) record.paymentMethod = paymentMethod
    if (paymentNote  !== undefined) record.paymentNote   = paymentNote
    if (status       !== undefined && ['draft','processing'].includes(status)) record.status = status
    if (deductions   !== undefined) {
      record.deductions = deductions.map(d=>({ label:d.label, amount:parseFloat(d.amount)||0 }))
    }
    const computed = computeNet(record)
    record.totalDeductions     = computed.totalDeductions
    record.totalApprovedExtras = computed.totalApprovedExtras
    record.netPay              = computed.net

    await record.save()
    return ok(res, { record }, 'Payroll updated.')
  } catch(e) { return fail(res,500,e.message) }
})

// ── Sending a payslip or a payment notice ─────────────────
// kind 'approved': the payslip, when the Principal approves.
// kind 'paid':     the notice that the money has been sent to the bank.
// Never throws; resolves { sent, error }.
async function sendPayrollEmail(record, kind) {
  try {
    const t = getTransporter()
    if (!t) return { sent:false, error:'Email is not configured on the server.' }
    if (!record.teacherEmail) return { sent:false, error:'No email address on file for this staff member.' }
    let attachments = []
    if (buildPayslipPdfBuffer) {
      try {
        const pdf = await buildPayslipPdfBuffer(record.toObject ? record.toObject() : record)
        const safe = (v) => String(v || '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
        attachments = [{ filename:`Payslip-${safe(record.teacherName) || 'payslip'}-${safe(record.periodLabel)}.pdf`, content:pdf, contentType:'application/pdf' }]
      } catch (pe) { console.error('[payroll] payslip PDF failed:', pe.message) }
    }
    await t.sendMail({
      from:    process.env.EMAIL_FROM || 'Smartious Finance <hello@smartioushomeschool.com>',
      to:      record.teacherEmail,
      // Finance keeps a copy, as the record that the staff member was told.
      bcc:     process.env.PAYROLL_BCC || process.env.FINANCE_EMAIL || undefined,
      subject: kind === 'paid' ? `Salary paid: ${record.periodLabel} | Smartious Homeschool` : `Your payslip: ${record.periodLabel} | Smartious Homeschool`,
      html:    kind === 'paid' ? buildPaidNoticeEmail(record) : buildPayslipEmail(record),
      attachments,
    })
    if (kind === 'paid') record.paidNoticeSentAt = new Date(); else record.payslipEmailSentAt = new Date()
    await record.save()
    return { sent:true, error:'' }
  } catch (e) { console.error('[payroll email]', kind, e.message); return { sent:false, error:e.message } }
}

// ── Approval (the Principal) ──────────────────────────────
// Fixes the figures and the bank account, and sends the payslip.
async function approveRecord(record, approver) {
  const computed = computeNet(record)
  record.totalDeductions     = computed.totalDeductions
  record.totalApprovedExtras = computed.totalApprovedExtras
  record.netPay              = computed.net
  const person = await User.findById(record.teacherId).select('+bankDetails').lean()
  record.bankSnapshot   = person?.bankDetails || null
  record.status         = 'approved'
  record.approvedBy     = approver._id
  record.approvedByName = nameOf(approver)
  record.approvedAt     = new Date()
  await record.save()
  const mail = await sendPayrollEmail(record, 'approved')
  return { record, emailSent:mail.sent, emailError:mail.error, bankReady:bankDetailsComplete(record.bankSnapshot) }
}

router.post('/approve-month', auth, PRINCIPAL, async (req, res) => {
  try {
    const month = parseInt(req.body?.month,10), year = parseInt(req.body?.year,10)
    if (!(month >= 1 && month <= 12) || !(year > 2000)) return fail(res,400,'Choose the month and year.')
    const drafts = await Payroll.find({ periodMonth:month, periodYear:year, status:{ $in:['draft','processing'] } })
    if (!drafts.length) return fail(res,400,`There are no draft salaries for ${MONTHS[month-1]} ${year} to approve.`)
    let emailed = 0; const noBank = [], noEmail = []
    for (const r of drafts) {
      const out = await approveRecord(r, req.user)
      if (out.emailSent) emailed++; else noEmail.push(r.teacherName)
      if (!out.bankReady) noBank.push(r.teacherName)
    }
    return ok(res, { approved:drafts.length, emailed, noBank, noEmail },
      `${drafts.length} salar${drafts.length===1?'y':'ies'} approved for ${MONTHS[month-1]} ${year}. ${emailed} payslip${emailed===1?'':'s'} emailed.` +
      (noBank.length ? ` No complete bank details for: ${noBank.join(', ')}.` : '') +
      (noEmail.length ? ` Payslip not emailed to: ${noEmail.join(', ')}.` : ''))
  } catch(e) { return fail(res,500,e.message) }
})

router.post('/:id/approve', auth, PRINCIPAL, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res,404,'Not found.')
    if (record.status==='paid') return fail(res,400,'Already paid.')
    if (record.status==='approved') return fail(res,400,'Already approved.')
    const out = await approveRecord(record, req.user)
    return ok(res, out, `Approved.` + (out.emailSent ? ` Payslip emailed to ${record.teacherEmail}.` : ` The payslip was not emailed: ${out.emailError}`) +
      (out.bankReady ? '' : ' This person has no complete bank details yet, so they are not on the bank schedule.'))
  } catch(e) { return fail(res,500,e.message) }
})

router.post('/:id/return-to-draft', auth, PRINCIPAL, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res,404,'Not found.')
    if (record.status!=='approved') return fail(res,400,'Only an approved salary that has not been paid can be returned to draft.')
    record.status = 'draft'; record.approvedBy = null; record.approvedByName = ''; record.approvedAt = null; record.bankSnapshot = null
    await record.save()
    return ok(res, { record }, 'Returned to draft. It is off the bank schedule until it is approved again.')
  } catch(e) { return fail(res,500,e.message) }
})

// ── POST /api/payroll/:id/mark-paid ──────────────────────
// Accountant: mark payroll as paid + send payslip email
router.post('/:id/mark-paid', auth, ACCT, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res,404,'Not found.')
    if (record.status==='paid') return fail(res,400,'Already paid.')
    if (record.status!=='approved') return fail(res,400,'This salary has not been approved by the Principal yet. It can be marked paid once it is.')

    const { paymentDate, paymentMethod, paymentRef, paymentNote } = req.body
    record.status        = 'paid'
    record.paymentDate   = paymentDate ? new Date(paymentDate) : new Date()
    record.paymentMethod = paymentMethod || record.paymentMethod || 'Bank transfer'
    record.paymentRef    = paymentRef || ''
    record.paymentNote   = paymentNote || ''

    const computed = computeNet(record)
    record.totalDeductions     = computed.totalDeductions
    record.totalApprovedExtras = computed.totalApprovedExtras
    record.netPay              = computed.net

    await record.save()

    // Tell the staff member the money is on its way, payslip attached.
    const mail = await sendPayrollEmail(record, 'paid')
    const emailSent = mail.sent, emailError = mail.error

    return ok(res, { record, emailSent, emailError },
      emailSent ? `Marked as paid. ${record.teacherEmail} has been told the payment was sent and may take up to 3 working days to reflect.`
                : `Marked as paid, but the payment email was not sent: ${emailError} Use "Email PDF" on the Payroll page to try again.`)
  } catch(e) { return fail(res,500,e.message) }
})

// ── PATCH /api/payroll/:id/extras/:extraId ────────────────
// DOS or accountant: approve/reject a tuition extra
router.patch('/:id/extras/:extraId', auth, DOS, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res,404,'Not found.')
    const extra = record.tuitionExtras.id(req.params.extraId)
    if (!extra) return fail(res,404,'Extra not found.')

    const { action, rejectedNote } = req.body // action: 'approve' | 'reject'
    if (!['approve','reject'].includes(action)) return fail(res,400,'action must be approve or reject.')

    extra.status       = action==='approve' ? 'approved' : 'rejected'
    extra.approvedBy   = req.user._id
    extra.approvedAt   = new Date()
    extra.rejectedNote = rejectedNote||''

    const computed = computeNet(record)
    record.totalApprovedExtras = computed.totalApprovedExtras
    record.totalDeductions     = computed.totalDeductions
    record.netPay              = computed.net
    await record.save()

    const visible = ['admin', 'accountant'].includes(req.user.role) ? { record } : { extra }
    return ok(res, visible, `Extra ${extra.status}.`)
  } catch(e) { return fail(res,500,e.message) }
})

// ── GET /api/payroll/:id ──────────────────────────────────
router.get('/:id', auth, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id).lean()
    if (!record) return fail(res,404,'Not found.')
    // Teacher can only see own records
    if (!canReadRecord(req.user, record)) return fail(res, 403, 'Not allowed.')
    return ok(res, { record })
  } catch(e) { return fail(res,500,e.message) }
})

// ── GET /api/payroll/:id/payslip-html ────────────────────
router.get('/:id/payslip-html', auth, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id).lean()
    if (!record) return fail(res,404,'Not found.')
    if (!canReadRecord(req.user, record)) return fail(res, 403, 'Not allowed.')
    return ok(res, { html: buildPayslipHTML(record) })
  } catch(e) { return fail(res,500,e.message) }
})

// ── GET /api/payroll/:id/payslip-pdf ──────────────────────
// Download the branded payslip. A teacher may only fetch their own.
router.get('/:id/payslip-pdf', auth, async (req, res) => {
  try {
    if (!buildPayslipPdfBuffer)
      return fail(res, 503, 'Payslip PDF generation is unavailable on this server.')

    const record = await Payroll.findById(req.params.id).lean()
    if (!record) return fail(res, 404, 'Not found.')
    if (!canReadRecord(req.user, record)) return fail(res, 403, 'Not allowed.')

    const pdf = await buildPayslipPdfBuffer(record)
    const safeName = String(record.teacherName || 'payslip')
      .replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
    const safePeriod = String(record.periodLabel || '')
      .replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition',
      `attachment; filename="Payslip-${safeName}-${safePeriod}.pdf"`)
    return res.send(pdf)
  } catch (e) { return fail(res, 500, e.message) }
})

// ── POST /api/payroll/:id/resend-payslip ──────────────────
// Re-send a payslip that was already released, e.g. after a bounce.
router.post('/:id/resend-payslip', auth, ACCT, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res, 404, 'Not found.')
    if (!['approved','paid'].includes(record.status))
      return fail(res, 400, 'A payslip is sent once the Principal has approved the salary.')
    const mail = await sendPayrollEmail(record, record.status === 'paid' ? 'paid' : 'approved')
    if (!mail.sent) return fail(res, 502, 'The email was not sent: ' + mail.error)
    return ok(res, { record }, `${record.status === 'paid' ? 'Payment notice' : 'Payslip'} emailed to ${record.teacherEmail}.`)
  } catch (e) { return fail(res, 500, e.message) }
})

// ── DELETE /api/payroll/:id ───────────────────────────────
router.delete('/:id', auth, ACCT, async (req, res) => {
  try {
    const record = await Payroll.findById(req.params.id)
    if (!record) return fail(res,404,'Not found.')
    if (record.status==='paid') return fail(res,400,'Cannot delete a paid record.')
    if (record.status==='approved') return fail(res,400,'This salary has been approved. Ask the Principal to return it to draft before deleting it.')
    await record.deleteOne()
    return ok(res, {}, 'Deleted.')
  } catch(e) { return fail(res,500,e.message) }
})

// ── Payslip HTML generator ────────────────────────────────
// Claim text is typed by staff, so it is escaped before it goes into HTML.
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c])

function buildPayslipHTML(r) {
  const cur = r.currency||'KES'
  const approvedExtras = (r.tuitionExtras||[]).filter(e=>e.status==='approved')
  const pendingExtras  = (r.tuitionExtras||[]).filter(e=>e.status==='pending')
  const isPaid = r.status === 'paid'
  const tuitionLabel = e => {
    const bits = [e.subject, e.studentName, e.sessions ? e.sessions+' session'+(e.sessions===1?'':'s')+(e.ratePerSession?' × '+money(e.ratePerSession,cur):'') : '']
      .filter(Boolean).map(esc).join(' · ')
    return esc(e.description) + (bits ? `<div style="font-size:11px;color:#9A9A9A;margin-top:2px">${bits}</div>` : '')
  }
  const fmtDate = d => d?new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'—'
  const row = (l,v,bold) => `<tr><td style="padding:8px 0;font-size:13px;color:#6B6B6B;border-bottom:1px solid #F4EFEB">${l}</td><td style="padding:8px 0;font-size:13px;font-weight:${bold?700:500};color:${bold?'#1A0F0E':'#3A3A3A'};text-align:right;border-bottom:1px solid #F4EFEB">${v}</td></tr>`

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Payslip — ${r.periodLabel}</title>
<style>body{font-family:sans-serif;background:#FDFAF4;margin:0;padding:32px}
.wrap{max-width:700px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #E8E2D6}
.hdr{background:linear-gradient(135deg,#7D1025,#5A0B1B);padding:28px 36px;color:#fff}
.body{padding:32px 36px}
.sec{font-size:10px;font-weight:700;color:#7D1025;text-transform:uppercase;letter-spacing:.12em;margin:20px 0 10px}
table{width:100%}
@media print{body{padding:0}.wrap{border:none;border-radius:0}}
</style></head><body>
<div class="wrap">
${isPaid ? '' : `<div style="background:#FEF3C7;color:#92400E;font-size:12px;font-weight:700;text-align:center;padding:9px 16px;letter-spacing:.04em">${r.status==='processing'?'PROCESSING':'DRAFT'}: NOT YET PAID. Figures may still change before payment.</div>`}
<div class="hdr">
  <div style="display:flex;justify-content:space-between;align-items:flex-start">
    <div>
      <div style="font-size:10px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.5);margin-bottom:8px">Smartious Homeschool Global</div>
      <div style="font-size:24px;font-weight:800;color:#fff">Payslip</div>
      <div style="font-size:14px;color:rgba(255,255,255,.7);margin-top:4px">${r.periodLabel}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:28px;font-weight:800;color:#C9A030">${money(r.netPay,cur)}</div>
      <div style="font-size:11px;color:rgba(255,255,255,.5);margin-top:4px">Net pay</div>
    </div>
  </div>
</div>
<div class="body">
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
    <div style="background:#FBFAF5;border-radius:8px;padding:14px 16px">
      <div style="font-size:10px;font-weight:700;color:#7D1025;text-transform:uppercase;letter-spacing:.1em;margin-bottom:8px">Employee</div>
      <div style="font-size:15px;font-weight:800;color:#1A0F0E">${esc(r.teacherName)}</div>
      <div style="font-size:12px;color:#6B6B6B;margin-top:3px">${esc(r.teacherEmail)}</div>
      <div style="font-size:12px;color:#6B6B6B;margin-top:2px">${esc(r.staffRole || 'Staff')}</div>
    </div>
    <div style="background:#FBFAF5;border-radius:8px;padding:14px 16px">
      <div style="font-size:10px;font-weight:700;color:#7D1025;text-transform:uppercase;letter-spacing:.1em;margin-bottom:8px">Payment</div>
      <div style="font-size:13px;color:#1A0F0E"><strong>Method:</strong> ${r.paymentMethod||'—'}</div>
      <div style="font-size:13px;color:#1A0F0E;margin-top:4px"><strong>Date:</strong> ${fmtDate(r.paymentDate)}</div>
      ${r.paymentRef?`<div style="font-size:12px;color:#6B6B6B;margin-top:4px">Ref: ${r.paymentRef}</div>`:''}
    </div>
  </div>

  <div class="sec">Earnings</div>
  <table><tbody>
    ${row('Basic monthly salary', money(r.basicSalary,cur))}
    ${row('Approved tuitions ('+approvedExtras.length+')', money(r.totalApprovedExtras,cur))}
    ${row('Gross pay', money((r.basicSalary||0)+(r.totalApprovedExtras||0),cur), true)}
  </tbody></table>

  <div class="sec">Approved tuitions in detail</div>
  <table><tbody>
    ${approvedExtras.length===0?row('No approved tuitions this period','—'):approvedExtras.map(e=>row(tuitionLabel(e), money(e.totalAmount,cur))).join('')}
    ${approvedExtras.length?row('Total approved tuitions', money(r.totalApprovedExtras,cur), true):''}
  </tbody></table>
  ${pendingExtras.length?`<div style="font-size:11.5px;color:#92400E;margin-top:8px">${pendingExtras.length} tuition claim${pendingExtras.length>1?'s':''} awaiting approval (${money(pendingExtras.reduce((s,e)=>s+(e.totalAmount||0),0),cur)}) not included until approved.</div>`:''}

  <div class="sec">Deductions</div>
  <table><tbody>
    ${(r.deductions||[]).length===0?row('No deductions','—'):(r.deductions||[]).map(d=>row(esc(d.label),`(${money(d.amount,cur)})`)).join('')}
    ${row('Total deductions', money(r.totalDeductions,cur), true)}
  </tbody></table>

  <div style="background:linear-gradient(135deg,#7D1025,#5A0B1B);border-radius:8px;padding:16px 20px;margin-top:20px;display:flex;justify-content:space-between;align-items:center">
    <div style="font-size:13px;font-weight:700;color:rgba(255,255,255,.8)">Net Pay</div>
    <div style="font-size:24px;font-weight:800;color:#C9A030">${money(r.netPay,cur)}</div>
  </div>

  ${r.paymentNote?`<div style="margin-top:14px;font-size:12px;color:#6B6B6B;font-style:italic">${esc(r.paymentNote)}</div>`:''}
  <div style="margin-top:24px;padding-top:16px;border-top:1px solid #E8E2D6;font-size:11px;color:#9A9A9A;text-align:center">
    Generated by Smartious Homeschool Global Finance · Diamond Plaza, Parklands & Karen West, Nairobi · hello@smartioushomeschool.com
  </div>
</div></div>
<script>window.onload=function(){window.print()}</script>
</body></html>`
}

// The account a salary goes to, as quoted back to its owner: bank and last four characters.
function bankLine(r) {
  const b = r.bankSnapshot
  if (!bankDetailsComplete(b)) return 'No bank details on file yet'
  return `${b.bankName}, account ${maskedAccount(b)}`
}

// Sent when Finance marks the salary paid: the money has left for the bank.
function buildPaidNoticeEmail(r) {
  const cur = { KES:'KSh ', USD:'$', GBP:'\u00A3', EUR:'\u20AC' }[r.currency] || (r.currency + ' ')
  const m = n => cur + (Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
  const d = x => x ? new Date(x).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}) : '\u2014'
  const firstName = String(r.teacherName||'').trim().split(/\s+/).filter(w => !/^(mr|mrs|ms|miss|dr|prof)\.?$/i.test(w))[0] || ''
  const row = (k, v) => `<tr><td style="font-size:12.5px;color:#6B6B6B;padding:4px 0;">${k}</td><td style="font-size:12.5px;color:#1a1a1a;font-weight:600;text-align:right;padding:4px 0;">${v}</td></tr>`
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:Georgia,'Times New Roman',serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#FDFAF4;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.07);">
  <tr><td style="background:linear-gradient(135deg,#065F46,#044734);padding:26px 32px;">
    <div style="font-size:10.5px;font-weight:700;color:#F0CC5A;letter-spacing:.16em;text-transform:uppercase;margin-bottom:7px;">Salary paid</div>
    <div style="font-size:22px;font-weight:800;color:#ffffff;">${r.periodLabel || ''}</div>
  </td></tr>
  <tr><td style="padding:26px 32px 8px;">
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 14px;">Dear ${firstName || r.teacherName || 'colleague'},</p>
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 20px;">
      Your salary for <strong>${r.periodLabel || 'this period'}</strong> has been sent to your bank account.
    </p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #ECE4D4;border-radius:9px;overflow:hidden;margin-bottom:18px;">
      <tr><td style="padding:14px 16px;background:#F0FDF4;">
        <span style="font-size:11px;color:#065F46;text-transform:uppercase;letter-spacing:.06em;font-weight:700;">Amount sent</span>
        <span style="float:right;font-size:19px;color:#065F46;font-weight:800;">${m(r.netPay)}</span>
      </td></tr>
    </table>
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:18px;">
      ${row('Sent on', d(r.paymentDate))}
      ${row('Paid into', bankLine(r))}
      ${r.paymentRef ? row('Reference', r.paymentRef) : ''}
    </table>
    <table width="100%" cellpadding="0" cellspacing="0" style="background:#FBF6EA;border-left:3px solid #C9A030;border-radius:4px;margin-bottom:18px;">
      <tr><td style="padding:12px 15px;"><p style="margin:0;font-size:13px;color:#2c2c2c;line-height:1.6;">
        <strong>Please allow up to 3 working days</strong> for the money to show in your account${(r.bankSnapshot || {}).transferType === 'swift' ? '. International transfers can take a little longer, and your bank or an intermediary bank may deduct a fee' : ''}.
      </p></td></tr>
    </table>
    ${r.paymentNote ? `<p style="font-size:12.5px;line-height:1.65;color:#2c2c2c;margin:0 0 18px;">${r.paymentNote}</p>` : ''}
    <p style="font-size:12.5px;line-height:1.65;color:#6B6B6B;margin:0 0 18px;">
      Your payslip is attached. If the money has not arrived after 3 working days, reply to this email and the finance office will trace the payment with the bank.
    </p>
    <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
      Kind regards,<br>
      <strong style="color:#065F46;font-size:15px;">Innocent Jabuya</strong><br>
      Head of Finance<br>Smartious Edtech
    </p>
  </td></tr>
  <tr><td style="background:#FDFAF4;padding:16px 32px;border-top:1px solid #ECE4D4;">
    <p style="font-size:11px;color:#999;margin:0;line-height:1.6;">
      Smartious Homeschool &amp; eSchool &nbsp;\u00B7&nbsp; Diamond Plaza, Parklands &nbsp;\u00B7&nbsp; Karen West, Nairobi<br>
      This message is confidential and intended only for the named recipient.
    </p>
  </td></tr>
</table></td></tr></table></body></html>`
}

function buildPayslipEmail(r) {
  const cur = { KES:'KSh ', USD:'$', GBP:'\u00A3', EUR:'\u20AC' }[r.currency] || (r.currency + ' ')
  const m = n => cur + (Number(n)||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
  const d = x => x ? new Date(x).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}) : '\u2014'
  const gross = (Number(r.basicSalary)||0) + (Number(r.totalApprovedExtras)||0)
  const firstName = String(r.teacherName||'').trim().split(/\s+/).filter(w => !/^(mr|mrs|ms|miss|dr|prof)\.?$/i.test(w))[0] || ''

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:Georgia,'Times New Roman',serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#FDFAF4;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 14px rgba(0,0,0,.07);">

  <tr><td style="background:linear-gradient(135deg,#065F46,#044734);padding:26px 32px;">
    <div style="font-size:10.5px;font-weight:700;color:#F0CC5A;letter-spacing:.16em;text-transform:uppercase;margin-bottom:7px;">Payslip</div>
    <div style="font-size:22px;font-weight:800;color:#ffffff;">${r.periodLabel || ''}</div>
  </td></tr>

  <tr><td style="padding:26px 32px 8px;">
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 14px;">Dear ${firstName || r.teacherName || 'colleague'},</p>
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 20px;">
      Your salary for <strong>${r.periodLabel || 'this period'}</strong> has been approved for payment. Your payslip is attached to this email as a PDF for your records.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #ECE4D4;border-radius:9px;overflow:hidden;margin-bottom:18px;">
      <tr><td style="padding:11px 16px;border-bottom:1px solid #F4EEE2;">
        <span style="font-size:11px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Gross pay</span>
        <span style="float:right;font-size:13.5px;color:#1a1a1a;font-weight:600;">${m(gross)}</span>
      </td></tr>
      <tr><td style="padding:11px 16px;border-bottom:1px solid #F4EEE2;">
        <span style="font-size:11px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Deductions</span>
        <span style="float:right;font-size:13.5px;color:#8B1A2E;font-weight:600;">- ${m(r.totalDeductions)}</span>
      </td></tr>
      <tr><td style="padding:14px 16px;background:#F0FDF4;">
        <span style="font-size:11px;color:#065F46;text-transform:uppercase;letter-spacing:.06em;font-weight:700;">Net pay</span>
        <span style="float:right;font-size:19px;color:#065F46;font-weight:800;">${m(r.netPay)}</span>
      </td></tr>
    </table>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:18px;">
      <tr>
        <td style="font-size:12.5px;color:#6B6B6B;padding:3px 0;">Paid into</td>
        <td style="font-size:12.5px;color:#1a1a1a;font-weight:600;text-align:right;padding:3px 0;">${bankLine(r)}</td>
      </tr>
    </table>

    ${r.paymentNote ? `<table width="100%" cellpadding="0" cellspacing="0" style="background:#FBF6EA;border-left:3px solid #8B1A2E;border-radius:4px;margin-bottom:18px;">
      <tr><td style="padding:11px 15px;"><p style="margin:0;font-size:12.5px;color:#2c2c2c;line-height:1.6;">${r.paymentNote}</p></td></tr>
    </table>` : ''}

    <p style="font-size:12.5px;line-height:1.65;color:#6B6B6B;margin:0 0 18px;">
      You will receive another email when the payment has been sent to your bank. If any figure or the bank account looks wrong, reply to this email straight away and the finance office will review it with you. You can update your bank details in your portal under Payroll.
    </p>

    <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
      Kind regards,<br>
      <strong style="color:#065F46;font-size:15px;">Innocent Jabuya</strong><br>
      Head of Finance<br>Smartious Edtech
    </p>
  </td></tr>

  <tr><td style="background:#FDFAF4;padding:16px 32px;border-top:1px solid #ECE4D4;">
    <p style="font-size:11px;color:#999;margin:0;line-height:1.6;">
      Smartious Homeschool &amp; eSchool &nbsp;\u00B7&nbsp; Diamond Plaza, Parklands &nbsp;\u00B7&nbsp; Karen West, Nairobi<br>
      This message is confidential and intended only for the named recipient.
    </p>
  </td></tr>
</table></td></tr></table></body></html>`
}

module.exports = router
module.exports._test = { buildPaidNoticeEmail, buildPayslipEmail, bankLine }
