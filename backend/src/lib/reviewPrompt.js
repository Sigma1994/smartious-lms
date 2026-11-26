/**
 * lib/reviewPrompt.js — the occasional pop-up in the parent and student
 * portals. It asks for one of two things, never both at once:
 *
 *   'google' — a review on the school's Google profile
 *   'video'  — a short video telling their Smartious story
 *
 * Everyone is asked alike: Google does not allow asking only satisfied
 * families. Rules, per person (User.reviewPrompt):
 *   - nothing in the first 30 days of the account
 *   - at most one pop-up in any 14 days
 *   - each ask comes back 45 days after "Not now"
 *   - the Google ask stops for good once they open the Google review page
 *   - the video ask stops for good once they have sent a video
 */
const DAY = 24 * 60 * 60 * 1000
const FIRST_AFTER_DAYS = 30
const GAP_DAYS = 14
const AFTER_DISMISS_DAYS = 45
const ACTIONS = ['dismiss', 'google', 'video_dismiss', 'video_open']

const t = d => (d ? new Date(d).getTime() : 0)
const rested = (when, days, n) => !when || n - t(when) >= days * DAY

/** Which pop-up is due now: 'google', 'video' or null. */
function nextPrompt(user, { hasVideo = false } = {}, now = new Date()) {
  if (!user || !['student', 'parent'].includes(user.role)) return null
  if (user.isActive === false || user.archived || user.isDemo) return null
  if (user.onBreak && user.breakBlocksAccess) return null
  const n = now.getTime()
  if (!user.createdAt || n - t(user.createdAt) < FIRST_AFTER_DAYS * DAY) return null
  const p = user.reviewPrompt || {}
  if (!rested(p.lastShownAt, GAP_DAYS, n)) return null
  if (!p.googleOpenedAt && rested(p.lastDismissedAt, AFTER_DISMISS_DAYS, n)) return 'google'
  if (!hasVideo && rested(p.videoDismissedAt, AFTER_DISMISS_DAYS, n)) return 'video'
  return null
}

/** The fields to set on User.reviewPrompt for an action, or null. */
function stamp(action, now = new Date()) {
  if (!ACTIONS.includes(action)) return null
  const set = { 'reviewPrompt.lastShownAt': now }
  if (action === 'dismiss') set['reviewPrompt.lastDismissedAt'] = now
  if (action === 'google') set['reviewPrompt.googleOpenedAt'] = now
  if (action === 'video_dismiss' || action === 'video_open') set['reviewPrompt.videoDismissedAt'] = now
  return set
}

module.exports = { nextPrompt, stamp, ACTIONS, FIRST_AFTER_DAYS, GAP_DAYS, AFTER_DISMISS_DAYS }
