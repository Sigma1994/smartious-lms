/**
 * lib/predictedGrades.js — a predicted grade per subject, worked out from
 * the marks on record. No one types it in, so no one can talk it up.
 *
 * The weights follow the research on what predicts a final grade
 * (UCL/CEPEO 2020-22, Ofqual 2020-21, Cambridge Assessment 2015):
 *
 *   mock exams (full papers, exam conditions)   40 %
 *   timed tests and end-of-term exams           20 %
 *   prior attainment (earlier term reports)     20 %
 *   trajectory (where recent marks are heading) 10 %
 *   homework and attendance                     10 %
 *
 * What keeps the error down:
 *   • a weight is shared out among the evidence that exists, never guessed
 *   • recent marks count more (half-life 120 days)
 *   • a subject with little evidence is pulled toward the student's own
 *     level across subjects, so one lucky test does not set a grade
 *   • the trend is capped, so a single jump cannot run away
 *   • homework and attendance can move a mark by a point or two only
 *   • every prediction carries a likely range and a confidence, and is
 *     withheld altogether when the evidence is too thin
 *
 *   predictSubject(evidence, ctx)   pure (unit-tested)
 *   predictAll(subjects, ctx)       pure
 *   predictFor(student, opts)       loads the evidence for one student
 */
const { subjectKey, isEndTermTitle } = require('./reportScores')
const { bandFor, scaleFor } = require('./grading')

const WEIGHTS = { mock: 40, tests: 20, prior: 20, trend: 10, habits: 10 }
const HALF_LIFE_DAYS = 120
const WINDOW_DAYS = 365
const SHRINK = 2                 // a subject's evidence counts against this many "typical" results
const TREND_CAP = 6              // points
const BASE_ERROR = 4             // points: no internal mark predicts an exam more closely than this
const DAY = 864e5

const isMockTitle = (t) => /\bmock|trial exam|past paper|pre.?exam|practice paper\b/i.test(String(t || ''))
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const round1 = (v) => Math.round(v * 10) / 10

/** Weighted mean and effective count of [{ pct, date, w }] with recency decay. */
function recencyMean(items, now) {
  let sw = 0, swx = 0, sw2 = 0
  for (const it of items) {
    const age = Math.max(0, (now - new Date(it.date || now).getTime()) / DAY)
    const w = (it.w || 1) * Math.pow(0.5, age / HALF_LIFE_DAYS)
    sw += w; swx += w * it.pct; sw2 += w * w
  }
  return sw ? { mean: swx / sw, n: (sw * sw) / sw2 } : null
}

/** Points gained or lost per 30 days across dated marks (least squares); null under four marks. */
function slopePer30(items) {
  const xs = items.filter(i => i.date).map(i => ({ x: new Date(i.date).getTime() / DAY, y: i.pct }))
  if (xs.length < 4) return null
  const mx = xs.reduce((a, p) => a + p.x, 0) / xs.length, my = xs.reduce((a, p) => a + p.y, 0) / xs.length
  const sxx = xs.reduce((a, p) => a + (p.x - mx) ** 2, 0)
  if (sxx < 14 * 14) return null                      // all within a fortnight: no trend to read
  return (xs.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0) / sxx) * 30
}

/**
 * evidence: { mocks:[{pct,date,label}], tests:[{pct,date,label,endTerm}], prior:[pct], homework:{ avg, done, set } }
 * ctx: { now, level (the student's level across subjects, or null), attendanceRate (0-100 or null), curriculum, gradeLevel }
 */
function predictSubject(ev = {}, ctx = {}) {
  const now = ctx.now ? new Date(ctx.now).getTime() : Date.now()
  const mocks = (ev.mocks || []).filter(m => m.pct != null)
  const tests = (ev.tests || []).filter(t => t.pct != null).map(t => ({ ...t, w: t.endTerm ? 2 : 1 }))
  const prior = (ev.prior || []).filter(p => p != null)
  const all = [...mocks, ...tests]
  const used = [], parts = {}

  const m = recencyMean(mocks, now), t = recencyMean(tests, now)
  if (m) { parts.mock = m.mean; used.push(['mock', WEIGHTS.mock]) }
  if (t) { parts.tests = t.mean; used.push(['tests', WEIGHTS.tests]) }
  if (prior.length) { parts.prior = prior.reduce((a, b) => a + b, 0) / prior.length; used.push(['prior', WEIGHTS.prior]) }
  if (!m && !t) return { ready: false, reason: all.length ? 'Marks not released yet' : 'No assessments on record yet', evidenceCount: 0 }
  if (all.length < 2 && !mocks.length && !tests.some(x => x.endTerm)) {
    return { ready: false, reason: 'One test only: a prediction needs more evidence', evidenceCount: all.length }
  }

  // Where the marks stand now, from the assessed evidence alone.
  const assessed = recencyMean(all.map(x => ({ ...x, w: (x.w || 1) * (mocks.includes(x) ? 2 : 1) })), now)
  const slope = slopePer30(all)
  if (slope != null) { parts.trend = clamp(assessed.mean + clamp(slope * 2, -TREND_CAP, TREND_CAP), 0, 100); used.push(['trend', WEIGHTS.trend]) }

  // Homework and attendance nudge the mark; they do not make it.
  const hw = ev.homework || {}
  let nudge = 0, habits = false
  if (hw.set >= 3) { nudge += clamp(((hw.done / hw.set) * 100 - 85) / 15 * 2, -4, 1); habits = true }
  if (ctx.attendanceRate != null) { nudge += clamp((ctx.attendanceRate - 92) / 8 * 2, -4, 1); habits = true }
  if (habits) { parts.habits = clamp(assessed.mean + nudge * 2.5, 0, 100); used.push(['habits', WEIGHTS.habits]) }

  // Trend and habits never carry more than their 10 % each; the assessed
  // evidence shares the rest in proportion.
  const side = used.filter(([k]) => k === 'trend' || k === 'habits')
  const core = used.filter(([k]) => k !== 'trend' && k !== 'habits')
  const coreTotal = core.reduce((a, [, w]) => a + w, 0), room = 100 - side.reduce((a, [, w]) => a + w, 0)
  core.forEach(c => { c[1] = (c[1] / coreTotal) * room })
  const total = 100
  let estimate = used.reduce((a, [k, w]) => a + parts[k] * w, 0) / total

  // Little evidence: lean on the student's own level across subjects.
  const n = assessed.n + (prior.length ? 1 : 0)
  if (ctx.level != null && n < 6) estimate = (estimate * n + ctx.level * SHRINK * (1 - n / 6)) / (n + SHRINK * (1 - n / 6))

  // How far the real result could reasonably sit from this.
  const mean = all.reduce((a, x) => a + x.pct, 0) / all.length
  const sd = all.length > 1 ? Math.sqrt(all.reduce((a, x) => a + (x.pct - mean) ** 2, 0) / (all.length - 1)) : 12
  const margin = clamp(Math.sqrt(BASE_ERROR ** 2 + (sd * sd) / Math.max(1, assessed.n)) * 1.28 + (mocks.length ? 0 : 2), 5, 18)
  estimate = Math.round(clamp(estimate, 0, 100))            // the grade is read from the mark as printed
  const low = clamp(estimate - margin, 0, 100), high = clamp(estimate + margin * 0.6, 0, 100)   // results fall short more often than they beat a prediction
  const g = (p) => bandFor(ctx.curriculum, p, ctx.gradeLevel)
  const band = g(estimate)
  const score = (mocks.length ? 2 : 0) + (all.length >= 6 ? 2 : all.length >= 3 ? 1 : 0) + (sd <= 8 ? 1 : 0) + (prior.length ? 1 : 0)
  const confidence = score >= 5 ? 'High' : score >= 3 ? 'Medium' : 'Low'

  return {
    ready: true,
    estimate: Math.round(estimate), grade: band.grade, word: band.word,
    low: Math.round(low), high: Math.round(high), lowGrade: g(low).grade, highGrade: g(high).grade,
    confidence, evidenceCount: all.length, mockCount: mocks.length,
    trend: slope == null ? 'steady' : slope >= 1 ? 'rising' : slope <= -1 ? 'falling' : 'steady',
    trendPer30: slope == null ? null : round1(slope),
    // What each kind of evidence said, and the share of the prediction it carried.
    factors: used.map(([k, w]) => ({ key: k, value: Math.round(parts[k]), share: Math.round((w / total) * 100) })),
  }
}

function predictAll(subjects = {}, ctx = {}) {
  // The student's level across subjects: the mean of each subject's plain average.
  const levels = Object.values(subjects).map(ev => {
    const xs = [...(ev.mocks || []), ...(ev.tests || [])].map(x => x.pct).filter(v => v != null)
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null
  }).filter(v => v != null)
  const level = levels.length >= 2 ? levels.reduce((a, b) => a + b, 0) / levels.length : null
  const rows = Object.entries(subjects).map(([subject, ev]) => ({ subject, ...predictSubject(ev, { ...ctx, level }) }))
  const ready = rows.filter(r => r.ready)
  const overall = ready.length ? Math.round(ready.reduce((a, r) => a + r.estimate, 0) / ready.length) : null
  return {
    subjects: rows.sort((a, b) => (b.ready - a.ready) || a.subject.localeCompare(b.subject)),
    overall, overallGrade: overall != null ? bandFor(ctx.curriculum, overall, ctx.gradeLevel).grade : null,
    scale: scaleFor(ctx.curriculum, ctx.gradeLevel).name, weights: WEIGHTS,
  }
}

/** Load a student's evidence (the last 12 months) and predict every subject. */
async function predictFor(student, opts = {}) {
  const now = opts.now ? new Date(opts.now) : new Date()
  const from = new Date(now.getTime() - WINDOW_DAYS * DAY)
  const Exam = require('../models/Exam'), ExamSubmission = require('../models/ExamSubmission')
  const MarkEntry = require('../models/MarkEntry'), Report = require('../models/Report')
  const Homework = require('../models/Homework'), HomeworkSubmission = require('../models/HomeworkSubmission')
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)

  const enrolled = (Array.isArray(student.subjects) ? student.subjects : []).map(s => String(s || '').trim()).filter(Boolean)
  const official = new Map(enrolled.map(n => [subjectKey(n), n]))
  const subjects = {}, keys = new Map()
  const get = (raw) => {
    const k = subjectKey(raw)
    if (!keys.has(k)) { const name = official.get(k) || String(raw || '').trim(); keys.set(k, name); subjects[name] = { mocks: [], tests: [], prior: [], homework: { done: 0, set: 0 } } }
    return subjects[keys.get(k)]
  }
  enrolled.forEach(get)

  const exams = await Exam.find({ assignedStudents: student._id, startAt: { $gte: from, $lte: now }, ...require('./examApproval').PUBLISHED })
    .select('title subject startAt totalMarks').lean()
  const subs = exams.length ? await ExamSubmission.find({ examId: { $in: exams.map(e => e._id) }, studentId: student._id, status: { $in: ['graded', 'returned'] } }).select('examId totalScore answers').lean() : []
  const byExam = new Map(subs.map(s => [String(s.examId), s]))
  for (const e of exams) {
    const s = byExam.get(String(e._id)); if (!s) continue
    const got = s.totalScore > 0 ? s.totalScore : (s.answers || []).reduce((t, a) => t + (a.marksAwarded || 0), 0)
    const row = { pct: pct(got, e.totalMarks || 100), date: e.startAt, label: e.title }
    if (isMockTitle(e.title)) get(e.subject).mocks.push(row)
    else get(e.subject).tests.push({ ...row, endTerm: isEndTermTitle(e.title) })
  }
  for (const m of await MarkEntry.find({ studentId: student._id, date: { $gte: from, $lte: now } }).lean()) {
    const row = { pct: pct(Number(m.score), Number(m.outOf)), date: m.date, label: m.label }
    if (isMockTitle(m.label)) get(m.subject).mocks.push(row)
    else get(m.subject).tests.push({ ...row, endTerm: m.kind === 'endterm' })
  }
  // Prior attainment: term reports that closed before the evidence window.
  const old = await Report.find({ studentId: student._id, termEnd: { $lt: from } }).sort({ termEnd: -1 }).limit(3).select('subjects.subject subjects.weightedScore').lean()
  for (const r of old) for (const s of r.subjects || []) if (s.weightedScore != null && keys.has(subjectKey(s.subject))) get(s.subject).prior.push(s.weightedScore)

  try {
    const hws = await Homework.find({ assignedStudents: student._id, createdAt: { $gte: from, $lte: now } }).select('subject dueAt').lean()
    const done = new Set((await HomeworkSubmission.find({ student: student._id, homework: { $in: hws.map(h => h._id) }, status: { $in: ['submitted', 'graded', 'released'] } }).select('homework').lean()).map(s => String(s.homework)))
    for (const h of hws) {
      if (h.dueAt && new Date(h.dueAt) > now) continue           // not due yet
      if (!keys.has(subjectKey(h.subject))) continue
      const ev = get(h.subject); ev.homework.set++; if (done.has(String(h._id))) ev.homework.done++
    }
  } catch (e) { console.error('[predicted] homework', e.message) }

  let attendanceRate = null
  try {
    const f = await require('./attendanceFacts').oneStudent(student._id, from, now, { lessons: false })
    if (f.scheduled >= 10) attendanceRate = Math.round((f.attended / f.scheduled) * 100)
  } catch (e) { console.error('[predicted] attendance', e.message) }

  // Subjects with nothing at all behind them are left off.
  for (const [name, ev] of Object.entries(subjects)) if (!ev.mocks.length && !ev.tests.length && !official.has(subjectKey(name))) delete subjects[name]
  return { ...predictAll(subjects, { now, attendanceRate, curriculum: student.curriculum, gradeLevel: student.gradeLevel }), attendanceRate, from, to: now }
}

module.exports = { WEIGHTS, predictSubject, predictAll, predictFor, isMockTitle }
