/**
 * lib/termResults.js — the scores and attendance a term report carries,
 * shared by the report generator (routes/reports.js) and the Dean's
 * Marks Entry (routes/marks.js).
 *
 *   subjectRows(scores, grade, comments, previous)  pure (unit-tested)
 *   totals(rows)                                    pure: overall and end-of-term averages
 *   computeTerm(student, tStart, tEnd, opts)        loads scores + attendance for one student
 *
 * Refreshing a report from new marks keeps what people wrote on it: a
 * subject's teacher comment, initials and teacher carry over from
 * `previous` when `comments` has none.
 */
const { scoresFor, subjectKey } = require('./reportScores')
const { gradeFor } = require('./grading')
// attendanceFacts loads the models; required when used, so the pure helpers test without a database.

// Term end dates arrive as YYYY-MM-DD (UTC midnight); lessons that day count.
const endOfDay = (d) => (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 ? new Date(d.getTime() + 864e5 - 1) : d)
const mean = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null)

function subjectRows(scores = {}, grade = () => '', comments = {}, previous = []) {
  // Matched by subject key: a comment written under "Maths" follows the row to "Mathematics".
  const prev = new Map()
  for (const s of previous || []) { const k = subjectKey(s.subject); if (!prev.has(k) || s.teacherComment) prev.set(k, s) }
  const notes = new Map(Object.entries(comments || {}).map(([k, v]) => [subjectKey(k), v]))
  return Object.entries(scores).map(([subject, r]) => {
    const meta = comments[subject] || notes.get(subjectKey(subject)) || {}
    const old = prev.get(subjectKey(subject)) || {}
    return {
      subject,
      teacherId:       meta.teacherId || old.teacherId || null,
      teacherInitials: meta.initials  || old.teacherInitials || '',
      weeklyScores:    r.weekly.map(w => w.pct),
      weeklyTests:     r.weekly.map(w => ({ label: w.label, date: w.date, pct: w.pct, source: w.source })),
      weeklyAverage:   r.weeklyAverage,
      endTermScore:    r.endTerm,
      endTermSource:   r.endTermSource || '',
      weightedScore:   r.finalScore,
      letterGrade:     grade(r.finalScore),
      teacherComment:  meta.comment || old.teacherComment || '',
      missedWeekly:    r.weeklyAverage == null,
      missedEndTerm:   r.endTerm == null,
    }
  })
}

/** Final mark from the two parts: 30 % weekly + 70 % end of term, or whichever exists. */
function weighted(weekly, endTerm) {
  if (weekly != null && endTerm != null) return Math.round(weekly * 0.3 + endTerm * 0.7)
  return endTerm != null ? endTerm : weekly != null ? weekly : null
}

/**
 * The Dean's corrections outlive a rebuild from marks: a subject taken off
 * stays off, and a row edited or added by hand keeps its marks.
 *   rows: fresh from the marks · previous: the report's rows · removed: subject names taken off
 */
function keepDeanEdits(rows = [], previous = [], removed = []) {
  const gone = new Set((removed || []).map(subjectKey))
  const out = rows.filter(r => !gone.has(subjectKey(r.subject)))
  for (const p of previous || []) {
    if (!p.edited || gone.has(subjectKey(p.subject))) continue
    const keep = { weeklyAverage: p.weeklyAverage ?? null, endTermScore: p.endTermScore ?? null, weightedScore: p.weightedScore ?? null, letterGrade: p.letterGrade || '',
      missedWeekly: p.weeklyAverage == null, missedEndTerm: p.endTermScore == null, edited: true, editedByName: p.editedByName || '', editedAt: p.editedAt || null }
    const i = out.findIndex(r => subjectKey(r.subject) === subjectKey(p.subject))
    if (i >= 0) out[i] = { ...out[i], ...keep }
    else out.push({ subject: p.subject, teacherId: p.teacherId || null, teacherInitials: p.teacherInitials || '', weeklyScores: [], weeklyTests: [], endTermSource: '', teacherComment: p.teacherComment || '', ...keep })
  }
  return out
}

/**
 * The Dean's edit of a report's subject rows (pure, unit-tested).
 *   current: the report's rows · wanted: [{ subject, weeklyAverage, endTermScore, teacherComment }]
 * → { subjects, removed } where a row is marked edited when its marks changed or it is new.
 */
function applyDeanEdit(current = [], wanted = [], { grade = () => '', by = '', now = new Date(), removedBefore = [] } = {}) {
  const num = (v) => { if (v === '' || v == null) return null; const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error('Marks are percentages from 0 to 100.'); return Math.round(n) }
  const old = new Map(current.map(s => [subjectKey(s.subject), s]))
  const seen = new Set(), subjects = []
  for (const w of wanted) {
    const name = String(w.subject || '').trim().slice(0, 80), key = subjectKey(name)
    if (!name) throw new Error('Every row needs a subject name.')
    if (seen.has(key)) throw new Error(`${name} is on the report twice.`)
    seen.add(key)
    const weekly = num(w.weeklyAverage), endTerm = num(w.endTermScore), prev = old.get(key)
    const changed = !prev || (prev.weeklyAverage ?? null) !== weekly || (prev.endTermScore ?? null) !== endTerm
    const final = weighted(weekly, endTerm)
    const base = prev ? (typeof prev.toObject === 'function' ? prev.toObject() : { ...prev }) : { teacherId: null, teacherInitials: '', weeklyScores: [], weeklyTests: [], endTermSource: '' }
    subjects.push({ ...base, subject: prev ? prev.subject : name,
      weeklyAverage: weekly, endTermScore: endTerm, weightedScore: final, letterGrade: final != null ? grade(final) : '',
      missedWeekly: weekly == null, missedEndTerm: endTerm == null,
      teacherComment: w.teacherComment !== undefined ? String(w.teacherComment || '').trim().slice(0, 1200) : (prev?.teacherComment || ''),
      ...(changed ? { edited: true, editedByName: by, editedAt: now } : {}) })
  }
  const removed = [...new Set([...(removedBefore || []), ...current.filter(s => !seen.has(subjectKey(s.subject))).map(s => s.subject)])]
    .filter(n => !seen.has(subjectKey(n)))
  return { subjects, removed }
}

function totals(rows = []) {
  return {
    overallAverage: mean(rows.map(s => s.weightedScore).filter(v => v != null)),
    endTermAverage: mean(rows.map(s => s.endTermScore).filter(v => v != null)),
  }
}

/**
 * student: { _id, curriculum, gradeLevel }
 * opts: { comments, previous, removed, scheduledFallback }
 * → { subjects, overallAverage, endTermAverage, meanGrade, attendance: { scheduledDays, attendedDays, absentDays, punctualityPct }, facts }
 */
async function computeTerm(student, tStart, tEnd, opts = {}) {
  const end = endOfDay(tEnd)
  const grade = (p) => gradeFor(student.curriculum, p, student.gradeLevel)
  const scores = await scoresFor(student._id, tStart, end)
  const subjects = keepDeanEdits(subjectRows(scores, grade, opts.comments || {}, opts.previous || []), opts.previous || [], opts.removed || [])
  const t = totals(subjects)
  // Attended / scheduled LESSONS in the term (legacy day register before the cutover).
  const facts = await require('./attendanceFacts').oneStudent(student._id, tStart, end, { lessons: false })
  const scheduled = facts.scheduled || Number(opts.scheduledFallback) || 0
  return {
    subjects, ...t, meanGrade: grade(t.overallAverage),
    attendance: {
      scheduledDays: scheduled,
      attendedDays: facts.attended,
      absentDays: Math.max(0, scheduled - facts.attended),
      punctualityPct: scheduled ? Math.round((facts.attended / scheduled) * 100) : 0,
    },
    facts,
  }
}

module.exports = { subjectRows, totals, computeTerm, endOfDay, weighted, keepDeanEdits, applyDeanEdit }
