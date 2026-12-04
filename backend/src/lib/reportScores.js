/**
 * lib/reportScores.js — the scores a term report is built from, per subject:
 * weekly tests and the end-of-term exam, as percentages.
 *
 * Two sources, merged:
 *   • online exams the student sat (Exam + graded ExamSubmission); an exam
 *     whose title says end of term / final / terminal is the end-of-term exam
 *   • marks keyed in by the Dean (MarkEntry), e.g. tests a centre student
 *     sat on paper; a keyed-in end-of-term mark takes precedence over an
 *     online one in the same subject
 *
 * A subject is one row however its name was typed (subjectKey), under the
 * name on the student's own subject list where there is one.
 *
 * Final mark per subject: weekly average 30 % + end of term 70 % (either
 * alone when the other is missing).
 */
const pct = (score, outOf) => (outOf > 0 ? Math.round((score / outOf) * 100) : null)
const mean = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
const isEndTermTitle = (t) => /end.?(of.?)?term|final|terminal/i.test(String(t || ''))

/**
 * One key for every spelling of a subject, so "Maths", "mathematics " and
 * "Mathematics Paper 2" are the same row on a report. Different subjects
 * ("English Language", "English Literature") keep different keys.
 */
const ALIASES = { maths: 'mathematics', math: 'mathematics', 'swahili kiswahili': 'kiswahili', swahili: 'kiswahili', ict: 'information and communication technology', pe: 'physical education' }
function subjectKey(name) {
  const k = String(name || '').toLowerCase().replace(/&/g, ' and ').replace(/\bpaper\s*\d+\b.*$/, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim()
  return ALIASES[k] || k
}

/**
 * Pure merge (unit-tested).
 *   exams: [{ subject, title, date, pct|null }]   pct null = not sat / not graded
 *   marks: [{ subject, kind, label, date, score, outOf }]
 *   opts.enrolled: the subjects the student takes. When given:
 *     • a mark is filed under the enrolled subject's own name
 *     • an online exam the student did not sit, in a subject they do not
 *       take, is left out (assigned to them by mistake) and listed in `ignored`
 * → { scores: { [subject]: { weekly, endTerm, endTermSource, endTermParts, weeklyAverage, finalScore, names, enrolled } }, ignored }
 *
 * One row per subject however the name was typed. Several online
 * end-of-term papers in one subject average together; a keyed-in
 * end-of-term mark replaces them (the latest keyed-in one counts).
 */
function mergeDetailed(exams = [], marks = [], opts = {}) {
  const enrolled = (opts.enrolled || []).map(n => String(n || '').trim()).filter(Boolean)
  const official = new Map(enrolled.map(n => [subjectKey(n), n]))
  const byKey = new Map(), ignored = []
  const get = (raw) => {
    const key = subjectKey(raw), name = String(raw || '').trim()
    let r = byKey.get(key)
    if (!r) { r = { subject: official.get(key) || name, weekly: [], endTerm: null, endTermSource: null, endTermParts: [], names: [], enrolled: !enrolled.length || official.has(key) }; byKey.set(key, r) }
    if (name && !r.names.includes(name)) r.names.push(name)
    return r
  }
  for (const e of exams) {
    if (enrolled.length && e.pct == null && !official.has(subjectKey(e.subject))) {
      ignored.push({ subject: e.subject, label: e.title || 'Test', date: e.date, reason: 'Not sat, and the subject is not on the student\'s list' })
      continue
    }
    const r = get(e.subject)
    const part = { label: e.title || 'Test', date: e.date, pct: e.pct, source: 'online', filedUnder: String(e.subject || '').trim() }
    if (isEndTermTitle(e.title)) r.endTermParts.push(part)
    else r.weekly.push(part)
  }
  for (const m of [...marks].sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0))) {
    const r = get(m.subject)
    const part = { label: m.label || (m.kind === 'endterm' ? 'End-of-term exam' : 'Weekly test'), date: m.date, pct: pct(Number(m.score), Number(m.outOf)), source: 'keyed', filedUnder: String(m.subject || '').trim() }
    if (m.kind === 'endterm') r.endTermParts.push(part)
    else r.weekly.push(part)
  }
  const scores = {}
  for (const r of byKey.values()) {
    r.weekly.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0))
    const keyed = r.endTermParts.filter(p => p.source === 'keyed' && p.pct != null)
    const online = r.endTermParts.filter(p => p.source === 'online' && p.pct != null)
    if (keyed.length) { const last = keyed[keyed.length - 1]; last.counted = true; r.endTerm = last.pct; r.endTermSource = 'keyed' }
    else if (online.length) { online.forEach(p => { p.counted = true }); r.endTerm = mean(online.map(p => p.pct)); r.endTermSource = 'online' }
    else if (r.endTermParts.length) r.endTermSource = 'missed'
    r.endTermParts.forEach(p => { p.counted = !!p.counted })
    const sat = r.weekly.map(w => w.pct).filter(v => v != null)
    r.weeklyAverage = mean(sat)
    r.finalScore = r.weeklyAverage != null && r.endTerm != null ? Math.round(r.weeklyAverage * 0.3 + r.endTerm * 0.7)
      : r.endTerm != null ? r.endTerm : r.weeklyAverage
    const { subject, ...row } = r
    scores[subject] = row
  }
  return { scores, ignored }
}
const mergeScores = (exams, marks, opts) => mergeDetailed(exams, marks, opts).scores

/** Load both sources for one student and term, and merge them, with what was left out. */
async function scoresDetailFor(studentId, tStart, tEnd, opts = {}) {
  const Exam = require('../models/Exam')
  const ExamSubmission = require('../models/ExamSubmission')
  const MarkEntry = require('../models/MarkEntry')
  let enrolled = opts.enrolled
  if (!enrolled) {
    const stu = await require('../models/User').findById(studentId).select('subjects').lean()
    enrolled = Array.isArray(stu?.subjects) ? stu.subjects : []
  }
  const exams = await Exam.find({ assignedStudents: studentId, startAt: { $gte: tStart, $lte: tEnd }, ...require('./examApproval').PUBLISHED })
    .select('title subject startAt totalMarks').sort({ startAt: 1 }).lean()
  const subs = exams.length ? await ExamSubmission.find({ examId: { $in: exams.map(e => e._id) }, studentId, status: { $in: ['graded', 'returned'] } }).lean() : []
  const byExam = new Map(subs.map(s => [String(s.examId), s]))
  const examRows = exams.map(e => {
    const s = byExam.get(String(e._id))
    const awarded = s ? (s.totalScore != null && s.totalScore > 0 ? s.totalScore : (s.answers || []).reduce((t, a) => t + (a.marksAwarded || 0), 0)) : null
    return { subject: e.subject, title: e.title, date: e.startAt, pct: s ? pct(awarded, e.totalMarks || 100) : null }
  })
  const marks = await MarkEntry.find({ studentId, date: { $gte: tStart, $lte: tEnd } }).lean()
  return mergeDetailed(examRows, marks, { enrolled })
}
const scoresFor = async (...a) => (await scoresDetailFor(...a)).scores

module.exports = { mergeScores, mergeDetailed, scoresFor, scoresDetailFor, isEndTermTitle, subjectKey }
