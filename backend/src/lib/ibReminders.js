/**
 * lib/ibReminders.js — email reminders for IB Projects deadlines.
 *
 * Once a day (from 07:00 Nairobi) each student with coursework is sent one
 * email listing the milestones and final deadlines that are due in 7 days,
 * 3 days, tomorrow or today, and those that are late (the day after, then
 * once a week). A parent address on the student's account is copied when
 * something is late. Each supervisor is sent one email listing their
 * students' newly late steps and the steps that have waited three days or
 * more for their review.
 *
 * Every reminder is recorded on the project (IbProject.reminded), so none
 * is sent twice, and a day the server was down is caught up the next day.
 *
 *   dueReminders(project, now)   → [{ key, when, label, dueDate, days }]   pure; test/ibReminders.test.js
 *   reviewReminders(project, now) → [{ key, label, waitingDays }]
 *   runIbReminders(now)          → { students, supervisors }   sends, once a day
 */
const DAY = 86400000
const NAIROBI = 3 * 3600000
const dayOf = (d) => Math.floor(new Date(d).getTime() / DAY)                     // a date-only deadline
const todayOf = (now) => Math.floor((now.getTime() + NAIROBI) / DAY)            // today in Nairobi

/** Which reminder a deadline `days` away calls for: due-7, due-3, due-1, due-0, late-1, late-7, late-14… or ''. */
function tagFor(days) {
  if (days > 7) return ''
  if (days >= 0) return 'due-' + [0, 1, 3, 7].find(t => days <= t)
  const late = -days
  return 'late-' + (late >= 7 ? Math.floor(late / 7) * 7 : 1)
}
const wording = (tag, days) => tag === 'due-0' ? 'due today' : tag === 'due-1' ? 'due tomorrow' : tag.startsWith('due-') ? `due in ${days} days` : (-days === 1 ? '1 day late' : `${-days} days late`)

function dueReminders(p, now = new Date()) {
  if (p.status === 'complete') return []
  const sent = new Set(p.reminded || []), today = todayOf(now), out = []
  const add = (key, label, dueDate) => {
    const days = dayOf(dueDate) - today, tag = tagFor(days)
    if (tag && !sent.has(`${key}:${tag}`)) out.push({ key: `${key}:${tag}`, late: tag.startsWith('late-'), when: wording(tag, days), label, dueDate, days })
  }
  // A step that is handed in or approved is no longer owed by the student.
  for (const m of p.milestones || []) if (m.dueDate && (m.status === 'todo' || m.status === 'changes')) add(m.key, m.label, m.dueDate)
  const steps = p.milestones || []
  const lastHandedIn = steps.length > 0 && ['submitted', 'approved'].includes(steps[steps.length - 1].status)
  if (p.dueDate && !lastHandedIn) add('final', 'Final deadline', p.dueDate)
  return out
}

function reviewReminders(p, now = new Date()) {
  if (p.status === 'complete') return []
  const sent = new Set(p.reminded || [])
  return (p.milestones || []).filter(m => m.status === 'submitted' && m.submittedAt).map(m => {
    const waitingDays = Math.floor((now.getTime() - new Date(m.submittedAt).getTime()) / DAY)
    // One reminder for each time it is handed in.
    return { key: `${m.key}:review:${new Date(m.submittedAt).getTime()}`, label: m.label, waitingDays }
  }).filter(r => r.waitingDays >= 3 && !sent.has(r.key))
}

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
function render(title, intro, rows, closing, origin) {
  return `<!DOCTYPE html><html><body style="margin:0;background:#FDFAF4;font-family:sans-serif;"><table width="100%" style="padding:28px 14px"><tr><td align="center">
<table width="100%" style="max-width:560px;background:#fff;border-radius:12px;border:1px solid #E8E2D6;overflow:hidden">
<tr><td style="padding:22px 28px 6px;font-size:20px;font-weight:800;color:#7D1025;border-top:4px solid #C9973A">${esc(title)}</td></tr>
<tr><td style="padding:8px 28px 22px;font-size:14px;color:#2c2c2c;line-height:1.65"><p style="margin:0 0 14px">${intro}</p>
<table width="100%" style="border-collapse:collapse">${rows.map(r => `<tr><td style="padding:9px 0;border-top:1px solid #EFE6D8"><strong>${esc(r.head)}</strong><br><span style="color:#555">${esc(r.sub)}</span></td><td align="right" style="padding:9px 0;border-top:1px solid #EFE6D8;white-space:nowrap;font-weight:700;color:${r.late ? '#B91C1C' : '#3A475C'}">${esc(r.right)}</td></tr>`).join('')}</table>
<p style="margin:16px 0 0">${closing}</p></td></tr>
<tr><td style="background:#FDFAF4;padding:12px 28px;border-top:1px solid #E8E2D6;font-size:11px;color:#999">Smartious Homeschool &amp; eSchool · IB Projects · ${esc(origin.replace(/^https?:\/\//, ''))}</td></tr>
</table></td></tr></table></body></html>`
}

let lastRunDay = null
async function runIbReminders(now = new Date(), { force = false } = {}) {
  const today = todayOf(now)
  const hour = Math.floor(((now.getTime() + NAIROBI) % DAY) / 3600000)
  if (!force && (hour < 7 || lastRunDay === today)) return { skipped: true }
  lastRunDay = today
  const Project = require('../models/IbProject'), User = require('../models/User')
  const t = require('./issueInvoice').getTransporter()
  if (!t) return { skipped: true, reason: 'email is not set up' }
  const origin = (process.env.CLIENT_URL || 'https://smartioushomeschool.com').replace(/\/$/, '')
  const from = process.env.EMAIL_FROM || 'Smartious <hello@smartioushomeschool.com>'
  const projects = await Project.find({ status: { $ne: 'complete' } }).select('student studentName supervisor name subjectName status dueDate milestones reminded').lean()

  const byStudent = new Map(), bySupervisor = new Map()
  const push = (map, id, row) => { if (!id) return; const k = String(id); if (!map.has(k)) map.set(k, []); map.get(k).push(row) }
  for (const p of projects) {
    const title = p.name + (p.subjectName ? ' · ' + p.subjectName : '')
    for (const r of dueReminders(p, now)) {
      push(byStudent, p.student, { p, r, row: { head: r.label, sub: title, right: r.late ? r.when : `${r.when} (${fmt(r.dueDate)})`, late: r.late } })
      if (r.key.endsWith(':late-1')) push(bySupervisor, p.supervisor, { p, r, row: { head: `${p.studentName}: ${r.label}`, sub: title, right: r.when, late: true } })
    }
    for (const r of reviewReminders(p, now)) push(bySupervisor, p.supervisor, { p, r, row: { head: `${p.studentName}: ${r.label}`, sub: title + ' · handed in, waiting for your review', right: `${r.waitingDays} days`, late: false } })
  }
  const mark = async (items) => {
    const keys = new Map()
    for (const { p, r } of items) { const k = String(p._id); if (!keys.has(k)) keys.set(k, []); keys.get(k).push(r.key) }
    for (const [id, ks] of keys) await Project.updateOne({ _id: id }, { $addToSet: { reminded: { $each: ks } } })
  }
  const users = await User.find({ _id: { $in: [...byStudent.keys(), ...bySupervisor.keys()] } }).select('firstName email parentEmail isActive role').lean()
  const who = new Map(users.map(u => [String(u._id), u]))
  let students = 0, supervisors = 0
  for (const [id, items] of byStudent) {
    const u = who.get(id)
    if (!u || u.isActive === false || !u.email) continue
    const late = items.some(i => i.r.late)
    try {
      await t.sendMail({ from, to: u.email, ...(late && u.parentEmail ? { cc: u.parentEmail } : {}),
        subject: late ? 'IB coursework: a deadline has passed' : 'IB coursework: deadlines coming up',
        html: render('Your IB coursework deadlines', `Dear ${esc(u.firstName || 'student')},<br>${late ? 'Some of your IB coursework is late. Hand it in, or speak to your supervisor today.' : 'These IB coursework deadlines are close.'}`,
          items.sort((a, b) => a.r.days - b.r.days).map(i => i.row), 'Open IB Projects in your student portal to hand in each step or to message your supervisor.', origin) })
      await mark(items); students++
    } catch (e) { console.error('[ib reminders] student', e.message) }
  }
  for (const [id, items] of bySupervisor) {
    const u = who.get(id)
    if (!u || u.isActive === false || !u.email) continue
    try {
      await t.sendMail({ from, to: u.email, subject: 'IB Projects: steps that need your attention',
        html: render('IB Projects you supervise', `Dear ${esc(u.firstName || 'colleague')},<br>These steps are late, or are waiting for your review.`, items.map(i => i.row), 'Open IB Projects in your portal to review them.', origin) })
      // Late keys are the student's to mark; only the review reminders are recorded here.
      await mark(items.filter(i => i.r.key.includes(':review:'))); supervisors++
    } catch (e) { console.error('[ib reminders] supervisor', e.message) }
  }
  return { students, supervisors }
}

module.exports = { dueReminders, reviewReminders, runIbReminders, tagFor, render }
