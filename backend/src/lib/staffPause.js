/**
 * lib/staffPause.js — pausing a staff account.
 *
 * A paused member of staff keeps their account, records and allocations,
 * but cannot use the portal until the pause is lifted or its end date
 * passes. Kept apart from the student break fields (onBreak, breakType),
 * which fee collection, registers and reminders read for students only.
 */
const STAFF_ROLES = ['admin', 'dos', 'ops_manager', 'qa', 'accountant', 'sales', 'teacher']
const REASONS = ['break', 'leave', 'medical_leave', 'review', 'other']

const isStaff = u => !!u && STAFF_ROLES.includes(u.role)

/** True while the pause is in force. A pause with a passed end date is over. */
function isPaused(user, now = new Date()) {
  const p = user && user.staffPause
  if (!isStaff(user) || !p || !p.active) return false
  return !(p.endAt && new Date(p.endAt).getTime() <= now.getTime())
}

/** What the paused screen and the login page are told. */
function pauseInfo(user) {
  const p = (user && user.staffPause) || {}
  return { role: 'staff', type: p.reason || 'other', note: p.note || '', startAt: p.startAt || null, expectedEnd: p.endAt || null }
}

/** Why `actor` may not pause or resume `target`, or '' when they may. */
function pauseRefusal(actor, target) {
  if (!target) return 'User not found.'
  if (!isStaff(target)) return 'Only staff accounts are paused here. Students are paused from Student Sessions.'
  if (String(actor._id) === String(target._id)) return 'You cannot pause your own account.'
  if (target.isMainAdmin) return 'The main administrator account cannot be paused.'
  if (target.role === 'admin' && actor.role !== 'admin') return 'Only an administrator can pause another administrator.'
  return ''
}

/** Clean the request body into the stored pause, or throw a 400. */
function cleanPause(body, actorId, now = new Date()) {
  const b = body || {}
  const reason = REASONS.includes(b.reason) ? b.reason : 'break'
  let endAt = null
  if (b.endAt) {
    endAt = new Date(b.endAt)
    if (isNaN(endAt.getTime())) throw Object.assign(new Error('The return date is not a valid date.'), { status: 400 })
    if (endAt.getTime() <= now.getTime()) throw Object.assign(new Error('The return date must be in the future.'), { status: 400 })
  }
  return { active: true, reason, note: String(b.note || '').trim().slice(0, 500), startAt: now, endAt, by: actorId }
}

const CLEARED = { active: false, reason: '', note: '', startAt: null, endAt: null, by: null }

module.exports = { STAFF_ROLES, REASONS, isStaff, isPaused, pauseInfo, pauseRefusal, cleanPause, CLEARED }
