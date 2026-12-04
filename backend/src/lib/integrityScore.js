/**
 * lib/integrityScore.js — one percentage for how honestly a student works
 * in our online school, from what the system already records:
 *
 *   • every online exam sitting: leaving the exam window, copy and paste
 *     attempts, and a teacher's integrity flag
 *   • IB project originality checks (text shared with another student's work)
 *
 * Each sitting starts at 100 and loses marks for what happened in it. One
 * brief switch away is forgiven (a notification, a slip of the hand). The
 * score is the average of the sittings, recent ones counting more, so a
 * student who puts things right sees it recover. Students are told on the
 * exam screen that these counts are kept.
 *
 *   sittingScore(s)             pure
 *   integrityFrom(items, now)   pure → { score, sittings, clean } | null when nothing is recorded
 *   integrityFor(studentId)     loads the last 12 months
 */
const DAY = 864e5, HALF_LIFE_DAYS = 180, WINDOW_DAYS = 365

function sittingScore(s = {}) {
  const tabs = Math.max(0, (Number(s.tabSwitches) || 0) - 1)
  const loss = Math.min(40, tabs * 5) + Math.min(30, (Number(s.copyPasteAttempts) || 0) * 6) + (s.flagged ? 35 : 0)
  return Math.max(0, 100 - loss)
}
// A project: full marks up to 10 % shared text, then two marks lost per point.
const originalityScore = (similarity) => Math.max(0, 100 - Math.max(0, (Number(similarity) || 0) - 10) * 2)

function integrityFrom(items = [], now = Date.now()) {
  if (!items.length) return null
  let sw = 0, swx = 0
  for (const it of items) {
    const age = Math.max(0, (new Date(now).getTime() - new Date(it.date || now).getTime()) / DAY)
    const w = Math.pow(0.5, age / HALF_LIFE_DAYS)
    sw += w; swx += w * it.score
  }
  return { score: Math.round(swx / sw), sittings: items.length, clean: items.filter(i => i.score === 100).length }
}

async function integrityFor(studentId, opts = {}) {
  const now = opts.now ? new Date(opts.now) : new Date()
  const from = new Date(now.getTime() - WINDOW_DAYS * DAY)
  const items = []
  try {
    const subs = await require('../models/ExamSubmission').find({ studentId, status: { $in: ['submitted', 'graded', 'returned'] }, createdAt: { $gte: from } })
      .select('tabSwitches copyPasteAttempts flagged submittedAt createdAt').lean()
    for (const s of subs) items.push({ score: sittingScore(s), date: s.submittedAt || s.createdAt })
  } catch (e) { console.error('[integrity] exams', e.message) }
  try {
    const projects = await require('../models/IbProject').find({ student: studentId, 'integrity.checkedAt': { $gte: from } }).select('integrity.score integrity.checkedAt').lean()
    for (const p of projects) if (p.integrity?.score != null) items.push({ score: originalityScore(p.integrity.score), date: p.integrity.checkedAt })
  } catch (e) { console.error('[integrity] projects', e.message) }
  return integrityFrom(items, now)
}

module.exports = { sittingScore, originalityScore, integrityFrom, integrityFor }
