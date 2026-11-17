/**
 * routes/ib.js — IB Projects: the coursework an IB student manages (Diploma:
 * internal assessments, Extended Essay, TOK, CAS, Visual Arts; Middle Years:
 * Personal Project, Community Project, ePortfolios). Mounted at /api/ib.
 *
 * Who sees what:
 *   student      their own projects
 *   teacher      the projects they supervise
 *   coordinator  every project (the Dean: dos / ops_manager, and the Admin);
 *                also edits templates, assigns work and sets deadlines
 *   qa           every project, read only
 *   parent       their children's projects, read only
 *
 * Templates (coordinator):
 *   GET   /templates                 the school's templates (created from the starting set on first use)
 *   POST  /templates                 add one          PATCH /templates/:id   edit, or retire with { active:false }
 * Assigning (coordinator):
 *   GET   /people                    IB students (?all=1 for every student) and the teachers who can supervise
 *   POST  /assign                    { templateId, studentIds, supervisorId, dueDate, level, subjectName, session, milestoneDates }
 *   GET   /overview                  one row per student: each project's state, for the coordinator's grid
 *   GET   /export.csv                every project, as CSV
 * Projects:
 *   GET   /projects                  the caller's projects (filters: programme, kind, status, student, supervisor, q)
 *   GET   /projects/:id              the full project, files with short-lived signed links
 *   PATCH /projects/:id              student: title, researchQuestion, rationale, wordCount
 *                                    staff: dueDate, supervisorId, level, session, status, milestoneDates
 *   DELETE /projects/:id             coordinator; removes its files too
 *   POST  /projects/:id/presign      { fileName, mimeType, fileSize } → { uploadUrl, key }
 *   POST  /projects/:id/files        { key, filename, mimeType, sizeBytes, kind, milestoneKey, caption, title, medium, size }
 *   PATCH /projects/:id/files/:fid   caption, title, medium, size, selected
 *   DELETE /projects/:id/files/:fid
 *   POST  /projects/:id/milestones/:key/submit   student: { note }
 *   POST  /projects/:id/milestones/:key/review   staff: { decision: approved|changes|todo, feedback }
 *   POST  /projects/:id/reflections  student: { stage, text }      DELETE /projects/:id/reflections/:rid
 *   POST  /projects/:id/meetings     { heldAt, summary }
 *   POST  /projects/:id/comments     { text }
 *   PUT   /projects/:id/predicted    staff: { scores, note }
 *   POST  /projects/:id/integrity    { text } or { fileId } (a .docx already uploaded), or {} to check the stored text again:
 *                                    compares the text with other texts checked at the school → the result
 *   POST  /projects/:id/experiences  student (CAS): the experience       PATCH …/experiences/:eid
 *   POST  /projects/:id/experiences/:eid/review   staff: { status, feedback }
 *   DELETE /projects/:id/experiences/:eid
 * Parents:
 *   GET   /children/:childId/projects
 */
const express = require('express')
const { auth, requireRole } = require('../middleware/auth')
const r2 = require('../lib/r2Files')
const C = require('../constants/ib')
const L = require('../lib/ib')
const I = require('../lib/ibIntegrity')

const router = express.Router()
const Template = () => require('../models/IbTemplate')
const Project = () => require('../models/IbProject')
const User = () => require('../models/User')

const fail = (res, code, message, extra = {}) => res.status(code).json({ success: false, message, ...extra })
const ok = (res, data) => res.json({ success: true, data })
const nameOf = (u) => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || ''
const actor = (u) => ({ by: u._id, name: nameOf(u), role: u.role, at: new Date() })
const isId = (v) => /^[a-f0-9]{24}$/i.test(String(v || ''))
const escRe = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const isCoordinator = (u) => C.COORDINATOR_ROLES.includes(u.role)
const teaches = (u) => u.role === 'teacher' || (u.additionalRoles || []).includes('teacher')
const isStaff = (u) => isCoordinator(u) || teaches(u) || u.role === 'qa'
const coordinator = requireRole(...C.COORDINATOR_ROLES)

/** How the caller relates to a project: 'coordinator' | 'supervisor' | 'student' | 'reader' | null. */
async function accessTo(user, p) {
  if (isCoordinator(user)) return 'coordinator'
  if (String(p.student) === String(user._id)) return 'student'
  if (p.supervisor && String(p.supervisor) === String(user._id)) return 'supervisor'
  if (user.role === 'qa') return 'reader'
  if (user.role === 'parent') {
    const { childIdsOf } = require('./parent-portal')
    const kids = (childIdsOf ? await childIdsOf(user._id, user.email) : null) || []
    if (kids.includes(String(p.student))) return 'reader'
  }
  return null
}
const canStaffEdit = (a) => a === 'coordinator' || a === 'supervisor'

async function load(req, res, { lean = false } = {}) {
  if (!isId(req.params.id)) { fail(res, 404, 'Project not found.'); return {} }
  const q = Project().findById(req.params.id)
  const p = await (lean ? q.lean() : q)
  if (!p) { fail(res, 404, 'Project not found.'); return {} }
  const access = await accessTo(req.user, p)
  if (!access) { fail(res, 403, 'You do not have access to this project.'); return {} }
  return { p, access }
}

/** The short form used in lists and the grid. */
function summary(p) {
  const o = p.toObject ? p.toObject() : p
  const artworks = (o.files || []).filter(f => f.kind === 'artwork')
  return {
    _id: o._id, name: o.name, programme: o.programme, kind: o.kind, level: o.level, subjectName: o.subjectName, weighting: o.weighting,
    student: o.student, studentName: o.studentName, supervisor: o.supervisor, supervisorName: o.supervisorName, session: o.session,
    title: o.title, status: o.status, dueDate: o.dueDate, wordLimit: o.wordLimit, wordCount: o.wordCount,
    progress: L.progress(o), flags: L.flags(o), files: (o.files || []).length,
    artworks: artworks.length, selected: artworks.filter(f => f.selected).length, selectCount: o.features?.selectCount || 0,
    cas: o.kind === 'cas' ? L.casSummary(o) : undefined, similarity: o.integrity?.score ?? null, predicted: o.predicted?.total ?? null, maxMark: o.maxMark, updatedAt: o.updatedAt,
  }
}

// The starting templates: added when missing, and refreshed when
// constants/ib.js SEED_VERSION moves on, unless the coordinator has edited
// that template (updatedBy is set), in which case it is left alone.
let seeded = 0
async function ensureTemplates() {
  if (seeded === C.SEED_VERSION) return
  const T = Template()
  try {
    const have = new Map((await T.find({ key: { $ne: '' } }).select('key seedVersion updatedBy').lean()).map(t => [t.key, t]))
    for (const d of C.DEFAULT_TEMPLATES) {
      const doc = { ...d, features: L.cleanFeatures(d.features), seedVersion: C.SEED_VERSION }
      const old = have.get(d.key)
      if (!old) await T.create(doc)
      else if (!old.updatedBy && (old.seedVersion || 0) < C.SEED_VERSION) await T.updateOne({ _id: old._id }, { $set: doc })
    }
    seeded = C.SEED_VERSION
  } catch (e) { /* another request is doing the same; try again next time */ }
}

const tell = (ids, title, body) => { try { require('../lib/notify').notify(ids, { title, body, module: 'ib' }) } catch (e) { /* best effort */ } }

function saveStatus(p) { if (p.status !== 'complete') p.status = L.deriveStatus(p) }

// ═══ Templates ═════════════════════════════════════════════
router.get('/templates', auth, async (req, res) => {
  try {
    if (!isStaff(req.user)) return fail(res, 403, 'Staff only.')
    await ensureTemplates()
    const f = isCoordinator(req.user) && req.query.all ? {} : { active: true }
    ok(res, { items: await Template().find(f).sort({ programme: 1, name: 1 }).lean() })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/templates', auth, coordinator, async (req, res) => {
  try {
    const { update, errors } = L.cleanTemplate(req.body || {})
    if (errors.length) return fail(res, 400, errors[0], { errors })
    ok(res, { template: await Template().create({ ...update, key: '', updatedBy: req.user._id }) })
  } catch (e) { fail(res, 500, e.message) }
})

router.patch('/templates/:id', auth, coordinator, async (req, res) => {
  try {
    const t = isId(req.params.id) ? await Template().findById(req.params.id) : null
    if (!t) return fail(res, 404, 'Template not found.')
    const { update, errors } = L.cleanTemplate({ ...t.toObject(), ...(req.body || {}) })
    if (errors.length) return fail(res, 400, errors[0], { errors })
    Object.assign(t, update, { updatedBy: req.user._id })
    t.markModified('features')
    await t.save()
    ok(res, { template: t })
  } catch (e) { fail(res, 500, e.message) }
})

// ═══ Assigning ═════════════════════════════════════════════
router.get('/people', auth, coordinator, async (req, res) => {
  try {
    const students = await User().find({ role: 'student', isActive: { $ne: false } }).select('firstName lastName email curriculum gradeLevel grade').sort({ firstName: 1 }).limit(3000).lean()
    const rows = students.map(s => ({ _id: s._id, name: nameOf(s), curriculum: [].concat(s.curriculum || []).join(', '), grade: s.gradeLevel || s.grade || '', programme: L.programmeOf(s.curriculum) }))
    const teachers = await User().find({ $or: [{ role: 'teacher' }, { additionalRoles: 'teacher' }], isActive: { $ne: false } }).select('firstName lastName email').sort({ firstName: 1 }).limit(1000).lean()
    ok(res, { students: req.query.all ? rows : rows.filter(s => s.programme), teachers: teachers.map(t => ({ _id: t._id, name: nameOf(t) })) })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/assign', auth, coordinator, async (req, res) => {
  try {
    const b = req.body || {}
    const t = isId(b.templateId) ? await Template().findById(b.templateId).lean() : null
    if (!t) return fail(res, 400, 'Choose a template.')
    const ids = (Array.isArray(b.studentIds) ? b.studentIds : []).filter(isId).slice(0, 300)
    if (!ids.length) return fail(res, 400, 'Choose at least one student.')
    const sup = isId(b.supervisorId) ? await User().findById(b.supervisorId).select('firstName lastName email role additionalRoles').lean() : null
    if (b.supervisorId && (!sup || !isStaff(sup))) return fail(res, 400, 'That person cannot supervise.')
    const subjectName = L.str(b.subjectName, 120)
    if (t.kind === 'ia' && !subjectName) return fail(res, 400, 'Enter the subject this internal assessment is for.')
    const students = await User().find({ _id: { $in: ids }, role: 'student' }).select('firstName lastName email').lean()
    const snap = L.snapshot(t, { level: b.level, subjectName, dueDate: b.dueDate, milestoneDates: b.milestoneDates || {} })
    const session = L.str(b.session, 40)
    let created = 0, skipped = 0
    for (const s of students) {
      // One project of each kind per subject for a student.
      const dup = await Project().findOne({ student: s._id, template: t._id, subjectName }).select('_id').lean()
      if (dup) { skipped++; continue }
      await Project().create({ ...snap, student: s._id, studentName: nameOf(s), supervisor: sup ? sup._id : null, supervisorName: sup ? nameOf(sup) : '', template: t._id, session, assignedBy: req.user._id })
      created++
      tell(s._id, `New IB project: ${t.name}`, [subjectName, snap.dueDate ? 'Due ' + snap.dueDate.toISOString().slice(0, 10) : ''].filter(Boolean).join(' · '))
    }
    if (sup && created) tell(sup._id, `You are supervising ${created} IB project${created === 1 ? '' : 's'}`, t.name + (subjectName ? ' · ' + subjectName : ''))
    ok(res, { created, skipped })
  } catch (e) { fail(res, 500, e.message) }
})

function filterFrom(q = {}) {
  const f = {}
  if (C.PROGRAMMES.includes(q.programme)) f.programme = q.programme
  if (C.KINDS.includes(q.kind)) f.kind = q.kind
  if (C.PROJECT_STATUSES.includes(q.status)) f.status = q.status
  if (isId(q.student)) f.student = q.student
  if (isId(q.supervisor)) f.supervisor = q.supervisor
  if (q.session) f.session = String(q.session)
  if (q.q) { const re = new RegExp(escRe(String(q.q).trim()), 'i'); f.$or = [{ studentName: re }, { name: re }, { subjectName: re }, { title: re }, { supervisorName: re }] }
  return f
}

router.get('/overview', auth, async (req, res) => {
  try {
    if (!isCoordinator(req.user) && req.user.role !== 'qa') return fail(res, 403, 'Coordinators only.')
    const items = await Project().find(filterFrom(req.query)).sort({ studentName: 1 }).limit(5000).lean()
    const byStudent = new Map()
    for (const p of items) {
      const k = String(p.student)
      if (!byStudent.has(k)) byStudent.set(k, { student: p.student, studentName: p.studentName, programme: p.programme, projects: [] })
      byStudent.get(k).projects.push(summary(p))
    }
    const rows = [...byStudent.values()]
    const all = rows.flatMap(r => r.projects)
    ok(res, { rows, totals: { students: rows.length, projects: all.length, overdue: all.filter(p => p.flags.overdue).length, waiting: all.reduce((n, p) => n + p.flags.waiting, 0), complete: all.filter(p => p.status === 'complete').length },
      sessions: [...new Set(items.map(p => p.session).filter(Boolean))].sort() })
  } catch (e) { fail(res, 500, e.message) }
})

router.get('/export.csv', auth, coordinator, async (req, res) => {
  try {
    const items = await Project().find(filterFrom(req.query)).sort({ studentName: 1, name: 1 }).limit(10000).lean()
    const cell = (v) => { const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
    const head = ['Student', 'Programme', 'Project', 'Subject', 'Level', 'Session', 'Supervisor', 'Status', 'Milestones approved', 'Milestones', 'Late steps', 'Waiting for review', 'Due', 'Words', 'Word limit', 'Predicted mark', 'Out of', 'Title']
    const lines = items.map(p => { const pr = L.progress(p), fl = L.flags(p); return [p.studentName, p.programme, p.name, p.subjectName, p.level, p.session, p.supervisorName, p.status, pr.done, pr.total, fl.late, fl.waiting, p.dueDate, p.wordCount || '', p.wordLimit || '', p.predicted?.total ?? '', p.maxMark || '', p.title].map(cell).join(',') })
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="ib-projects-${new Date().toISOString().slice(0, 10)}.csv"`)
    res.send('﻿' + [head.join(','), ...lines].join('\n'))
  } catch (e) { fail(res, 500, e.message) }
})

// ═══ Projects ══════════════════════════════════════════════
router.get('/projects', auth, async (req, res) => {
  try {
    const u = req.user
    const f = filterFrom(req.query)
    if (isCoordinator(u) || u.role === 'qa') { /* everything */ }
    else if (u.role === 'student') f.student = u._id
    else if (teaches(u)) f.supervisor = u._id
    else return ok(res, { items: [] })
    const items = await Project().find(f).sort({ dueDate: 1, name: 1 }).limit(2000).lean()
    ok(res, { items: items.map(summary), programme: u.role === 'student' ? L.programmeOf(u.curriculum) : '' })
  } catch (e) { fail(res, 500, e.message) }
})

router.get('/children/:childId/projects', auth, requireRole('parent'), async (req, res) => {
  try {
    const { childIdsOf } = require('./parent-portal')
    const kids = (childIdsOf ? await childIdsOf(req.user._id, req.user.email) : null) || []
    if (!kids.includes(String(req.params.childId))) return fail(res, 403, 'This is not your child.')
    const items = await Project().find({ student: req.params.childId }).sort({ dueDate: 1, name: 1 }).lean()
    ok(res, { items: items.map(summary) })
  } catch (e) { fail(res, 500, e.message) }
})

router.get('/projects/:id', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res, { lean: true }); if (!p) return
    const files = await Promise.all((p.files || []).map(async f => ({ ...f, url: await r2.signedGet(f.key, f.filename) })))
    // A parent sees progress, not the supervisor's working mark or meeting notes.
    const reader = access === 'reader' && req.user.role === 'parent'
    ok(res, { project: { ...p, files, integrity: reader ? undefined : integrityView(p.integrity, access), predicted: access === 'student' || reader ? undefined : p.predicted, meetings: reader ? [] : p.meetings, comments: reader ? [] : p.comments,
      progress: L.progress(p), flags: L.flags(p), cas: p.kind === 'cas' ? L.casSummary(p) : undefined }, access, canUpload: r2.ready() })
  } catch (e) { fail(res, 500, e.message) }
})

router.patch('/projects/:id', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    const b = req.body || {}
    if (access === 'student') {
      if (p.status === 'complete') return fail(res, 400, 'This project is complete and can no longer be edited.')
      if ('title' in b) p.title = L.str(b.title, 300)
      if ('researchQuestion' in b) p.researchQuestion = L.str(b.researchQuestion, 600)
      if ('pathway' in b) p.pathway = C.EE_PATHWAYS.includes(b.pathway) ? b.pathway : ''
      if ('secondSubject' in b) p.secondSubject = L.str(b.secondSubject, 120)
      if ('framework' in b) p.framework = C.EE_FRAMEWORKS.includes(b.framework) ? b.framework : ''
      if ('rationale' in b) p.rationale = L.str(b.rationale, 8000)
      if ('wordCount' in b) p.wordCount = L.num(b.wordCount, 0, 200000) || 0
    } else if (canStaffEdit(access)) {
      if ('dueDate' in b) p.dueDate = L.date(b.dueDate)
      if ('level' in b && C.LEVELS.includes(b.level)) p.level = b.level
      if ('session' in b) p.session = L.str(b.session, 40)
      if (b.milestoneDates && typeof b.milestoneDates === 'object') for (const m of p.milestones) if (m.key in b.milestoneDates) m.dueDate = L.date(b.milestoneDates[m.key])
      if ('status' in b && (b.status === 'complete' || b.status === 'in_progress')) p.status = b.status
      if ('supervisorId' in b && access === 'coordinator') {
        const sup = isId(b.supervisorId) ? await User().findById(b.supervisorId).select('firstName lastName email role additionalRoles').lean() : null
        if (b.supervisorId && (!sup || !isStaff(sup))) return fail(res, 400, 'That person cannot supervise.')
        p.supervisor = sup ? sup._id : null; p.supervisorName = sup ? nameOf(sup) : ''
        if (sup) tell(sup._id, 'You are supervising an IB project', `${p.studentName} · ${p.name}`)
      }
    } else return fail(res, 403, 'You can view this project but not change it.')
    saveStatus(p)
    await p.save()
    ok(res, { project: summary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

router.delete('/projects/:id', auth, coordinator, async (req, res) => {
  try {
    const p = isId(req.params.id) ? await Project().findById(req.params.id).lean() : null
    if (!p) return fail(res, 404, 'Project not found.')
    await r2.remove((p.files || []).map(f => f.key))
    await Project().deleteOne({ _id: p._id })
    ok(res, { deleted: true })
  } catch (e) { fail(res, 500, e.message) }
})

// ── Files ──
router.post('/projects/:id/presign', auth, async (req, res) => {
  try {
    if (!r2.ready()) return fail(res, 503, 'File uploads are not available right now. Tell the IB coordinator.')
    const { p, access } = await load(req, res, { lean: true }); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not add files.')
    if (access === 'student' && p.status === 'complete') return fail(res, 400, 'This project is complete.')
    const { fileName, mimeType, fileSize } = req.body || {}
    const err = L.checkUpload({ mimeType, fileSize })
    if (err) return fail(res, 400, err)
    const counted = await Project().findOneAndUpdate({ _id: p._id, uploads: { $lt: C.MAX_FILES * 2 } }, { $inc: { uploads: 1 } })
    if (!counted || (p.files || []).length >= C.MAX_FILES) return fail(res, 400, 'This project has reached its file limit. Remove files you no longer need.')
    const key = L.uploadKey(p._id, fileName)
    ok(res, { uploadUrl: await r2.signedPut(key, mimeType), key })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/projects/:id/files', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not add files.')
    const b = req.body || {}
    if (!L.ownsKey(p._id, b.key)) return fail(res, 400, 'That file does not belong to this project.')
    if (p.files.some(f => f.key === b.key)) return fail(res, 400, 'That file is already attached.')
    p.files.push({ key: String(b.key).slice(0, 300), filename: L.str(b.filename, 200), mimeType: L.str(b.mimeType, 100), sizeBytes: Math.max(0, Number(b.sizeBytes) || 0),
      kind: C.FILE_KINDS.includes(b.kind) ? b.kind : 'draft', milestoneKey: p.milestones.some(m => m.key === b.milestoneKey) ? b.milestoneKey : '',
      caption: L.str(b.caption, 600), title: L.str(b.title, 200), medium: L.str(b.medium, 160), size: L.str(b.size, 80), uploadedByName: nameOf(req.user) })
    saveStatus(p)
    await p.save()
    ok(res, { file: p.files[p.files.length - 1] })
  } catch (e) { fail(res, 500, e.message) }
})

router.patch('/projects/:id/files/:fid', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not change it.')
    const f = p.files.id(req.params.fid)
    if (!f) return fail(res, 404, 'File not found.')
    const b = req.body || {}
    for (const [k, n] of [['caption', 600], ['title', 200], ['medium', 160], ['size', 80], ['text', 6000]]) if (k in b) f[k] = L.str(b[k], n)
    if ('selected' in b) {
      const want = !!b.selected, limit = p.features?.selectCount || 0
      if (want && limit && p.files.filter(x => x.selected && String(x._id) !== String(f._id)).length >= limit) return fail(res, 400, `You can select ${limit}. Unselect one first.`)
      f.selected = want
    }
    await p.save()
    ok(res, { file: f })
  } catch (e) { fail(res, 500, e.message) }
})

router.delete('/projects/:id/files/:fid', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not change it.')
    const f = p.files.id(req.params.fid)
    if (!f) return fail(res, 404, 'File not found.')
    // A file handed in for an approved step stays as the record of it.
    const step = p.milestones.find(m => m.key === f.milestoneKey)
    if (access === 'student' && step && step.status === 'approved') return fail(res, 400, 'This file belongs to an approved step and cannot be removed.')
    await r2.remove([f.key])
    f.deleteOne()
    await p.save()
    ok(res, { deleted: true })
  } catch (e) { fail(res, 500, e.message) }
})

// ── Milestones ──
router.post('/projects/:id/milestones/:key/submit', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access !== 'student') return fail(res, 403, 'Only the student hands in a step.')
    const m = p.milestones.find(x => x.key === req.params.key)
    if (!m) return fail(res, 404, 'Step not found.')
    if (m.status === 'approved') return fail(res, 400, 'This step is already approved.')
    m.status = 'submitted'; m.submittedAt = new Date(); m.studentNote = L.str(req.body?.note, 1000)
    saveStatus(p)
    await p.save()
    if (p.supervisor) tell(p.supervisor, `${p.studentName} handed in: ${m.label}`, p.name + (p.subjectName ? ' · ' + p.subjectName : ''))
    ok(res, { project: summary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/projects/:id/milestones/:key/review', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (!canStaffEdit(access)) return fail(res, 403, 'Only the supervisor or the coordinator reviews a step.')
    const m = p.milestones.find(x => x.key === req.params.key)
    if (!m) return fail(res, 404, 'Step not found.')
    const decision = req.body?.decision
    if (!['approved', 'changes', 'todo'].includes(decision)) return fail(res, 400, 'Choose approve or ask for changes.')
    m.status = decision; m.feedback = L.str(req.body?.feedback, 3000); m.reviewedAt = new Date(); m.reviewedByName = nameOf(req.user)
    saveStatus(p)
    await p.save()
    if (decision !== 'todo') tell(p.student, decision === 'approved' ? `Approved: ${m.label}` : `Changes requested: ${m.label}`, p.name + (m.feedback ? ' · ' + m.feedback.slice(0, 120) : ''))
    ok(res, { project: summary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

// ── Reflections, meetings, comments ──
router.post('/projects/:id/reflections', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access !== 'student') return fail(res, 403, 'Reflections are written by the student.')
    const text = L.str(req.body?.text, 6000)
    if (!text) return fail(res, 400, 'Write your reflection first.')
    p.reflections.push({ stage: L.str(req.body?.stage, 80), text })
    saveStatus(p)
    await p.save()
    ok(res, { reflections: p.reflections })
  } catch (e) { fail(res, 500, e.message) }
})

router.delete('/projects/:id/reflections/:rid', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access !== 'student' || p.status === 'complete') return fail(res, 403, 'This reflection cannot be removed.')
    p.reflections.id(req.params.rid)?.deleteOne()
    await p.save()
    ok(res, { reflections: p.reflections })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/projects/:id/meetings', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not change it.')
    const summaryText = L.str(req.body?.summary, 3000)
    if (!summaryText) return fail(res, 400, 'Write what was discussed.')
    p.meetings.push({ heldAt: L.date(req.body?.heldAt) || new Date(), summary: summaryText, ...actor(req.user) })
    await p.save()
    tell(access === 'student' ? p.supervisor : p.student, 'A meeting was recorded', `${p.name} · ${summaryText.slice(0, 120)}`)
    ok(res, { meetings: p.meetings })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/projects/:id/comments', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not comment.')
    const text = L.str(req.body?.text, 3000)
    if (!text) return fail(res, 400, 'Write a comment first.')
    p.comments.push({ text, ...actor(req.user) })
    await p.save()
    tell(access === 'student' ? p.supervisor : p.student, `New comment on ${p.name}`, `${nameOf(req.user)}: ${text.slice(0, 120)}`)
    ok(res, { comments: p.comments })
  } catch (e) { fail(res, 500, e.message) }
})

router.put('/projects/:id/predicted', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (!canStaffEdit(access)) return fail(res, 403, 'Only the supervisor or the coordinator records a predicted mark.')
    const { scores, total } = L.cleanScores(p.criteria, req.body?.scores)
    p.predicted = { scores, total: p.criteria.length ? total : L.num(req.body?.total, 0, p.maxMark || 1000), note: L.str(req.body?.note, 2000), byName: nameOf(req.user), at: new Date() }
    p.markModified('predicted')
    await p.save()
    ok(res, { predicted: p.predicted })
  } catch (e) { fail(res, 500, e.message) }
})

// ── Originality check ──
/** What the caller may see: a student is not told whose work theirs resembles. */
function integrityView(g, access) {
  if (!g || !g.checkedAt) return null
  const staff = canStaffEdit(access) || access === 'reader'
  return { score: g.score, words: g.words, source: g.source, checkedAt: g.checkedAt, checkedByName: g.checkedByName,
    matches: (g.matches || []).map(m => ({ pct: m.pct, words: m.words, passages: m.passages, own: !!m.own,
      label: m.own ? `${staff ? 'The same student’s project' : 'Your own project'}: ${m.name}` : staff ? `${m.studentName}: ${m.name}${m.subjectName ? ' · ' + m.subjectName : ''}` : 'Work by another student at the school',
      ...(m.own && !staff ? {} : staff ? { project: m.id } : {}) })) }
}

router.post('/projects/:id/integrity', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res, { lean: true }); if (!p) return
    if (access === 'reader') return fail(res, 403, 'You can view this project but not run the check.')
    const b = req.body || {}
    let text = '', source = ''
    if (b.fileId) {
      const f = (p.files || []).find(x => String(x._id) === String(b.fileId))
      if (!f) return fail(res, 404, 'File not found.')
      if (!/\.docx$/i.test(f.filename || '')) return fail(res, 400, 'Only Word (.docx) files can be read. For a PDF or another file, paste the text instead.')
      const buf = await r2.getBuffer(f.key)
      text = buf ? I.docxText(buf) : ''
      if (!text) return fail(res, 400, 'The text of that file could not be read. Paste the text instead.')
      source = f.filename
    } else if (b.text) { text = String(b.text).slice(0, 400000); source = 'pasted' }
    else {
      const mine = await Project().findById(p._id).select('+integrity.text').lean()
      text = mine?.integrity?.text || ''; source = mine?.integrity?.source || ''
      if (!text) return fail(res, 400, 'Paste the text to check, or choose a Word file you have uploaded.')
    }
    const words = I.wordsOf(text).length
    if (words < 50) return fail(res, 400, 'The text is too short to check. Add at least 50 words.')
    const others = await Project().find({ _id: { $ne: p._id }, 'integrity.checkedAt': { $ne: null } }).select('+integrity.text student studentName name subjectName').limit(3000).lean()
    const meta = new Map(others.map(o => [String(o._id), o]))
    const out = I.compare(text, others.filter(o => o.integrity?.text).map(o => ({ id: String(o._id), text: o.integrity.text })))
    const matches = out.matches.map(m => { const o = meta.get(m.id); return { id: m.id, pct: m.pct, words: m.words, passages: m.passages, own: String(o.student) === String(p.student), studentName: o.studentName, name: o.name, subjectName: o.subjectName } })
    const integrity = { text, source, words: out.words, score: out.score, matches, checkedAt: new Date(), checkedByName: nameOf(req.user) }
    await Project().updateOne({ _id: p._id }, { $set: { integrity, ...(access === 'student' && p.wordLimit ? { wordCount: words } : {}) } })
    if (out.score >= 15) tell([p.supervisor, access === 'student' ? null : p.student].filter(Boolean), `Originality check: ${out.score}% shared text`, `${p.studentName} · ${p.name}`)
    ok(res, { integrity: integrityView(integrity, access), wordCount: words })
  } catch (e) { fail(res, 500, e.message) }
})

// ── CAS experiences ──
router.post('/projects/:id/experiences', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access !== 'student') return fail(res, 403, 'Experiences are added by the student.')
    if (!p.features?.experiences) return fail(res, 400, 'This project does not record experiences.')
    const { update, errors } = L.cleanExperience(req.body || {})
    if (errors.length) return fail(res, 400, errors[0], { errors })
    p.experiences.push({ ...update, status: ['planned', 'ongoing', 'completed'].includes(req.body?.status) ? req.body.status : 'planned' })
    saveStatus(p)
    await p.save()
    ok(res, { experiences: p.experiences, cas: L.casSummary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

router.patch('/projects/:id/experiences/:eid', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (access !== 'student') return fail(res, 403, 'Experiences are edited by the student.')
    const x = p.experiences.id(req.params.eid)
    if (!x) return fail(res, 404, 'Experience not found.')
    if (x.status === 'approved') return fail(res, 400, 'This experience is approved. Ask your CAS coordinator to reopen it.')
    const { update, errors } = L.cleanExperience({ ...x.toObject(), ...(req.body || {}) })
    if (errors.length) return fail(res, 400, errors[0], { errors })
    Object.assign(x, update)
    if (['planned', 'ongoing', 'completed'].includes(req.body?.status)) x.status = req.body.status
    await p.save()
    ok(res, { experiences: p.experiences, cas: L.casSummary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/projects/:id/experiences/:eid/review', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    if (!canStaffEdit(access)) return fail(res, 403, 'Only the supervisor or the coordinator reviews an experience.')
    const x = p.experiences.id(req.params.eid)
    if (!x) return fail(res, 404, 'Experience not found.')
    if (!['approved', 'completed', 'ongoing'].includes(req.body?.status)) return fail(res, 400, 'Choose approve or reopen.')
    x.status = req.body.status; x.feedback = L.str(req.body?.feedback, 2000)
    await p.save()
    tell(p.student, x.status === 'approved' ? `CAS experience approved: ${x.title}` : `CAS experience reopened: ${x.title}`, x.feedback.slice(0, 120))
    ok(res, { experiences: p.experiences, cas: L.casSummary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

router.delete('/projects/:id/experiences/:eid', auth, async (req, res) => {
  try {
    const { p, access } = await load(req, res); if (!p) return
    const x = p.experiences.id(req.params.eid)
    if (!x) return fail(res, 404, 'Experience not found.')
    if (!(access === 'coordinator' || (access === 'student' && x.status !== 'approved'))) return fail(res, 403, 'This experience cannot be removed.')
    x.deleteOne()
    await p.save()
    ok(res, { experiences: p.experiences, cas: L.casSummary(p) })
  } catch (e) { fail(res, 500, e.message) }
})

module.exports = router
module.exports.filterFrom = filterFrom
module.exports.summary = summary
