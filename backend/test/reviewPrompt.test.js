const test = require('node:test')
const assert = require('node:assert')
const { nextPrompt, stamp } = require('../src/lib/reviewPrompt')
const S = require('../src/lib/storyVideos')

const now = new Date('2026-11-26T09:00:00Z')
const daysAgo = n => new Date(now.getTime() - n * 86400000)
const parent = extra => ({ role: 'parent', isActive: true, createdAt: daysAgo(200), ...extra })
const ask = (u, o) => nextPrompt(u, o, now)

test('only settled parents and students are asked', () => {
  assert.strictEqual(ask(parent()), 'google')
  assert.strictEqual(ask({ ...parent(), role: 'student' }), 'google')
  assert.strictEqual(ask({ ...parent(), role: 'teacher' }), null)
  assert.strictEqual(ask(parent({ createdAt: daysAgo(10) })), null)
  assert.strictEqual(ask(parent({ isActive: false })), null)
  assert.strictEqual(ask(parent({ archived: true })), null)
  assert.strictEqual(ask(parent({ onBreak: true, breakBlocksAccess: true })), null)
  assert.strictEqual(ask(null), null)
})

test('one pop-up in 14 days, and the two asks take turns', () => {
  const justSaidNo = { lastShownAt: daysAgo(3), lastDismissedAt: daysAgo(3) }
  assert.strictEqual(ask(parent({ reviewPrompt: justSaidNo })), null)
  const twoWeeksOn = { lastShownAt: daysAgo(15), lastDismissedAt: daysAgo(15) }
  assert.strictEqual(ask(parent({ reviewPrompt: twoWeeksOn })), 'video')
  const bothDeclined = { lastShownAt: daysAgo(15), lastDismissedAt: daysAgo(30), videoDismissedAt: daysAgo(15) }
  assert.strictEqual(ask(parent({ reviewPrompt: bothDeclined })), null)
  const later = { lastShownAt: daysAgo(46), lastDismissedAt: daysAgo(60), videoDismissedAt: daysAgo(46) }
  assert.strictEqual(ask(parent({ reviewPrompt: later })), 'google')
})

test('an ask stops for good once it has been answered', () => {
  const reviewed = { lastShownAt: daysAgo(400), googleOpenedAt: daysAgo(400) }
  assert.strictEqual(ask(parent({ reviewPrompt: reviewed })), 'video')
  assert.strictEqual(ask(parent({ reviewPrompt: reviewed }), { hasVideo: true }), null)
  assert.strictEqual(ask(parent(), { hasVideo: true }), 'google')
})

test('actions stamp the right fields', () => {
  const keys = a => Object.keys(stamp(a, now)).sort()
  assert.deepStrictEqual(keys('dismiss'), ['reviewPrompt.lastDismissedAt', 'reviewPrompt.lastShownAt'])
  assert.deepStrictEqual(keys('google'), ['reviewPrompt.googleOpenedAt', 'reviewPrompt.lastShownAt'])
  assert.deepStrictEqual(keys('video_dismiss'), ['reviewPrompt.lastShownAt', 'reviewPrompt.videoDismissedAt'])
  assert.deepStrictEqual(keys('video_open'), ['reviewPrompt.lastShownAt', 'reviewPrompt.videoDismissedAt'])
  assert.strictEqual(stamp('other', now), null)
})

test('story videos: file checks and ownership', () => {
  assert.strictEqual(S.checkVideo({ mimeType: 'video/mp4', fileSize: 50e6 }), '')
  assert.match(S.checkVideo({ mimeType: 'image/png', fileSize: 1e6 }), /MP4, MOV or WebM/)
  assert.match(S.checkVideo({ mimeType: 'video/mp4', fileSize: 0 }), /empty/)
  assert.match(S.checkVideo({ mimeType: 'video/mp4', fileSize: S.MAX_BYTES + 1 }), /too large/)
  const key = S.videoKey('u1', 'My Story!.MP4')
  assert.match(key, /^story-videos\/u1\/[0-9a-f-]{36}-my-story-.mp4$/)
  assert.strictEqual(S.ownsKey('u1', key), true)
  assert.strictEqual(S.ownsKey('u2', key), false)
})

test('story videos: consent is required, and a student needs a parent', () => {
  assert.throws(() => S.cleanSubmission({ consent: false }, { role: 'parent' }), /Tick the box/)
  assert.throws(() => S.cleanSubmission({ consent: 'yes' }, { role: 'parent' }), /Tick the box/)
  const p = S.cleanSubmission({ consent: true, title: '  Our year  ', sizeBytes: 100 }, { role: 'parent' })
  assert.strictEqual(p.parentConsent, 'not_needed')
  assert.strictEqual(p.title, 'Our year')
  const s = S.cleanSubmission({ consent: true }, { role: 'student' })
  assert.strictEqual(s.parentConsent, 'pending')
  assert.match(S.approvalBlock(s), /parent or guardian/)
  assert.strictEqual(S.approvalBlock({ ...s, parentConsent: 'given' }), '')
  assert.strictEqual(S.approvalBlock(p), '')
  assert.match(S.approvalBlock({ consent: false, parentConsent: 'not_needed' }), /did not agree/)
})
