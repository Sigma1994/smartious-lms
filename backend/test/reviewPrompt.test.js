const test = require('node:test')
const assert = require('node:assert')
const { isDue, stamp, cleanReview, publicName } = require('../src/lib/reviewPrompt')

const now = new Date('2026-11-26T09:00:00Z')
const daysAgo = n => new Date(now.getTime() - n * 86400000)
const parent = extra => ({ role: 'parent', isActive: true, createdAt: daysAgo(200), ...extra })

test('only settled parents and students are asked', () => {
  assert.strictEqual(isDue(parent(), now), true)
  assert.strictEqual(isDue({ ...parent(), role: 'student' }, now), true)
  assert.strictEqual(isDue({ ...parent(), role: 'teacher' }, now), false)
  assert.strictEqual(isDue(parent({ createdAt: daysAgo(10) }), now), false)
  assert.strictEqual(isDue(parent({ isActive: false }), now), false)
  assert.strictEqual(isDue(parent({ archived: true }), now), false)
  assert.strictEqual(isDue(parent({ onBreak: true, breakBlocksAccess: true }), now), false)
  assert.strictEqual(isDue(null, now), false)
})

test('asked again 45 days after Not now and 180 days after acting', () => {
  assert.strictEqual(isDue(parent({ reviewPrompt: { lastDismissedAt: daysAgo(10) } }), now), false)
  assert.strictEqual(isDue(parent({ reviewPrompt: { lastDismissedAt: daysAgo(46) } }), now), true)
  assert.strictEqual(isDue(parent({ reviewPrompt: { lastActionAt: daysAgo(100) } }), now), false)
  assert.strictEqual(isDue(parent({ reviewPrompt: { lastActionAt: daysAgo(181) } }), now), true)
  assert.strictEqual(isDue(parent({ reviewPrompt: { lastActionAt: daysAgo(100), lastDismissedAt: daysAgo(300) } }), now), false)
})

test('actions stamp the right fields', () => {
  assert.deepStrictEqual(Object.keys(stamp('dismiss', now)), ['reviewPrompt.lastDismissedAt'])
  assert.deepStrictEqual(Object.keys(stamp('google', now)).sort(), ['reviewPrompt.googleOpenedAt', 'reviewPrompt.lastActionAt'])
  assert.deepStrictEqual(Object.keys(stamp('rated', now)), ['reviewPrompt.lastActionAt'])
  assert.strictEqual(stamp('other', now), null)
})

test('a rating is cleaned, and publishing needs consent', () => {
  const r = cleanReview({ stars: '4', comment: '  Good teachers  ', allowPublish: true, showAs: 'first_name' })
  assert.deepStrictEqual(r, { stars: 4, comment: 'Good teachers', allowPublish: true, showAs: 'first_name' })
  assert.strictEqual(cleanReview({ stars: 5, showAs: 'first_name' }).showAs, 'anonymous')
  assert.strictEqual(cleanReview({ stars: 5, allowPublish: 'yes' }).allowPublish, false)
  assert.throws(() => cleanReview({ stars: 0 }), /1 to 5/)
  assert.throws(() => cleanReview({ stars: 6 }), /1 to 5/)
  assert.throws(() => cleanReview({}), /1 to 5/)
})

test('a published rating is signed by first name only, or not at all', () => {
  assert.strictEqual(publicName({ role: 'parent', name: 'Jane Example', allowPublish: true, showAs: 'first_name' }), 'Jane, parent')
  assert.strictEqual(publicName({ role: 'parent', name: 'Jane Example', allowPublish: true, showAs: 'anonymous' }), 'A Smartious parent')
  assert.strictEqual(publicName({ role: 'student', name: 'Sam Example', allowPublish: false, showAs: 'first_name' }), 'A Smartious student')
})
