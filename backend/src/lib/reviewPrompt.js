/**
 * lib/reviewPrompt.js — when a parent or student is asked to rate the school.
 *
 * The portal shows a small "How are we doing?" box once in a while. It asks
 * everyone the same thing, whatever stars they give: a rating kept by the
 * school, and an invitation to review on Google. Google does not allow
 * asking only satisfied families, so the Google button is never held back.
 *
 * Timing, per person (User.reviewPrompt):
 *   - not in the first 30 days of the account
 *   - 45 days after "Not now"
 *   - 180 days after they rated or opened the Google review page
 */
const DAY = 24 * 60 * 60 * 1000
const FIRST_AFTER_DAYS = 30
const AFTER_DISMISS_DAYS = 45
const AFTER_ACTION_DAYS = 180
const ACTIONS = ['dismiss', 'google', 'rated']
const STATUSES = ['new', 'approved', 'hidden']
const SHOW_AS = ['first_name', 'anonymous']

const t = d => (d ? new Date(d).getTime() : 0)

/** Is this person due to be asked now? */
function isDue(user, now = new Date()) {
  if (!user || !['student', 'parent'].includes(user.role)) return false
  if (user.isActive === false || user.archived || user.isDemo) return false
  if (user.onBreak && user.breakBlocksAccess) return false
  const n = now.getTime()
  if (!user.createdAt || n - t(user.createdAt) < FIRST_AFTER_DAYS * DAY) return false
  const p = user.reviewPrompt || {}
  if (p.lastActionAt && n - t(p.lastActionAt) < AFTER_ACTION_DAYS * DAY) return false
  if (p.lastDismissedAt && n - t(p.lastDismissedAt) < AFTER_DISMISS_DAYS * DAY) return false
  return true
}

/** The fields to set on User.reviewPrompt for an action, or null. */
function stamp(action, now = new Date()) {
  if (!ACTIONS.includes(action)) return null
  if (action === 'dismiss') return { 'reviewPrompt.lastDismissedAt': now }
  const set = { 'reviewPrompt.lastActionAt': now }
  if (action === 'google') set['reviewPrompt.googleOpenedAt'] = now
  return set
}

/** Clean a submitted rating, or throw a 400. */
function cleanReview(body) {
  const b = body || {}
  const stars = Math.round(Number(b.stars))
  if (!(stars >= 1 && stars <= 5)) throw Object.assign(new Error('Choose a rating from 1 to 5 stars.'), { status: 400 })
  const allowPublish = b.allowPublish === true
  return {
    stars,
    comment: String(b.comment || '').trim().slice(0, 1500),
    allowPublish,
    showAs: allowPublish && SHOW_AS.includes(b.showAs) ? b.showAs : 'anonymous',
  }
}

/** How a published review is signed: first name only, or not at all. */
function publicName(review) {
  if (!review.allowPublish || review.showAs !== 'first_name') return review.role === 'student' ? 'A Smartious student' : 'A Smartious parent'
  const first = String(review.name || '').trim().split(/\s+/)[0] || ''
  return first ? `${first}, ${review.role === 'student' ? 'student' : 'parent'}` : (review.role === 'student' ? 'A Smartious student' : 'A Smartious parent')
}

module.exports = { isDue, stamp, cleanReview, publicName, ACTIONS, STATUSES, SHOW_AS, FIRST_AFTER_DAYS, AFTER_DISMISS_DAYS, AFTER_ACTION_DAYS }
