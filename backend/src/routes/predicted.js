/**
 * routes/predicted.js — predicted grades and the integrity score
 * (mounted at /api/predicted).
 *
 *   GET /api/predicted/mine                the signed-in student
 *   GET /api/predicted/mine/pdf            their Statement of Predicted Grades
 *   GET /api/predicted/student/:id         staff, or a parent of that student
 *   GET /api/predicted/student/:id/pdf
 *
 * Nothing is stored: every request is worked out from the marks on record,
 * so a prediction can never be out of date or edited by hand.
 */
const express = require('express')
const router = express.Router()
const mongoose = require('mongoose')
const { auth } = require('../middleware/auth')
const User = require('../models/User')
const { predictFor } = require('../lib/predictedGrades')
const { integrityFor } = require('../lib/integrityScore')

const STAFF = ['admin', 'ops_manager', 'dos', 'accountant', 'teacher']
const FIELDS = 'firstName lastName admissionNo admissionNumber curriculum gradeLevel subjects role'

async function studentFor(req, id) {
  if (!mongoose.isValidObjectId(id)) return { status: 400, message: 'Choose a student.' }
  const role = req.user.role
  const own = role === 'student' && String(id) === String(req.user._id)
  const parent = role === 'parent' && [...(req.user.linkedStudents || []), ...(req.user.children || [])].map(String).includes(String(id))
  if (!STAFF.includes(role) && !own && !parent) return { status: 403, message: 'Access denied.' }
  const student = await User.findOne({ _id: id, role: 'student' }).select(FIELDS).lean()
  return student ? { student } : { status: 404, message: 'Student not found.' }
}

async function build(student) {
  const [prediction, integrity] = await Promise.all([predictFor(student), integrityFor(student._id)])
  return { prediction, integrity }
}
const curriculumLabel = (c) => {
  try { return (require('../constants/curriculum').CURRICULA.find(x => x.id === require('../lib/academic').canonCurriculum(c)) || {}).name || c } catch { return c }
}
const view = (student) => ({
  _id: student._id, name: [student.firstName, student.lastName].filter(Boolean).join(' '),
  admissionNo: (student.admissionNumber || student.admissionNo) || '', gradeLevel: student.gradeLevel || '', curriculum: student.curriculum || '', curriculumLabel: curriculumLabel(student.curriculum),
})

async function json(req, res, id) {
  try {
    const r = await studentFor(req, id)
    if (!r.student) return res.status(r.status).json({ success: false, message: r.message })
    res.json({ success: true, data: { student: view(r.student), ...(await build(r.student)) } })
  } catch (e) { res.status(500).json({ success: false, message: e.message }) }
}
async function pdf(req, res, id) {
  try {
    const r = await studentFor(req, id)
    if (!r.student) return res.status(r.status).json({ success: false, message: r.message })
    const s = view(r.student), now = new Date()
    const reference = `PG-${String((s.admissionNumber || s.admissionNo) || String(s._id).slice(-6)).replace(/[^A-Za-z0-9]/g, '').slice(-8).toUpperCase()}-${now.toISOString().slice(2, 10).replace(/-/g, '')}`
    const buf = await require('../lib/predictedGradesPdf').buildPredictedGradesPdf({ student: s, ...(await build(r.student)), issuedAt: now, reference })
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + `; filename="Predicted-Grades-${((s.admissionNumber || s.admissionNo) || s.name || 'student').replace(/[^A-Za-z0-9-]/g, '-')}.pdf"`)
    res.send(buf)
  } catch (e) { res.status(500).json({ success: false, message: e.message }) }
}

router.get('/mine', auth, (req, res) => json(req, res, req.user._id))
router.get('/mine/pdf', auth, (req, res) => pdf(req, res, req.user._id))
router.get('/student/:id', auth, (req, res) => json(req, res, req.params.id))
router.get('/student/:id/pdf', auth, (req, res) => pdf(req, res, req.params.id))

module.exports = router
