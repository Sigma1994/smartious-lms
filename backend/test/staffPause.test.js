const test = require('node:test')
const assert = require('node:assert')
const { isPaused, pauseInfo, pauseRefusal, cleanPause } = require('../src/lib/staffPause')

const now = new Date('2026-11-25T09:00:00Z')
const admin = { _id: 'a1', role: 'admin' }
const ops = { _id: 'o1', role: 'ops_manager' }

test('a pause is in force until lifted or its return date passes', () => {
  const t = { role: 'teacher', staffPause: { active: true, endAt: null } }
  assert.strictEqual(isPaused(t, now), true)
  t.staffPause.endAt = new Date('2026-12-01T00:00:00Z')
  assert.strictEqual(isPaused(t, now), true)
  t.staffPause.endAt = new Date('2026-11-24T00:00:00Z')
  assert.strictEqual(isPaused(t, now), false)
  assert.strictEqual(isPaused({ role: 'teacher', staffPause: { active: false } }, now), false)
  assert.strictEqual(isPaused({ role: 'teacher' }, now), false)
})

test('students and parents are never held by a staff pause', () => {
  assert.strictEqual(isPaused({ role: 'student', staffPause: { active: true } }, now), false)
  assert.strictEqual(isPaused({ role: 'parent', staffPause: { active: true } }, now), false)
})

test('who may pause whom', () => {
  assert.strictEqual(pauseRefusal(admin, { _id: 't1', role: 'teacher' }), '')
  assert.strictEqual(pauseRefusal(ops, { _id: 't1', role: 'accountant' }), '')
  assert.match(pauseRefusal(admin, { _id: 'a1', role: 'admin' }), /your own/)
  assert.match(pauseRefusal(admin, { _id: 'a2', role: 'admin', isMainAdmin: true }), /main administrator/)
  assert.match(pauseRefusal(ops, { _id: 'a2', role: 'admin' }), /Only an administrator/)
  assert.strictEqual(pauseRefusal(admin, { _id: 'a2', role: 'admin' }), '')
  assert.match(pauseRefusal(admin, { _id: 's1', role: 'student' }), /Only staff/)
})

test('the pause request is cleaned', () => {
  const p = cleanPause({ reason: 'leave', note: '  Back in January  ', endAt: '2027-01-05' }, 'a1', now)
  assert.strictEqual(p.active, true)
  assert.strictEqual(p.reason, 'leave')
  assert.strictEqual(p.note, 'Back in January')
  assert.strictEqual(p.by, 'a1')
  assert.ok(p.endAt > now)
  assert.strictEqual(cleanPause({ reason: 'nonsense' }, 'a1', now).reason, 'break')
  assert.strictEqual(cleanPause({}, 'a1', now).endAt, null)
  assert.throws(() => cleanPause({ endAt: '2026-11-01' }, 'a1', now), /future/)
  assert.throws(() => cleanPause({ endAt: 'soon' }, 'a1', now), /valid date/)
  const info = pauseInfo({ staffPause: p })
  assert.strictEqual(info.role, 'staff')
  assert.strictEqual(info.type, 'leave')
})
