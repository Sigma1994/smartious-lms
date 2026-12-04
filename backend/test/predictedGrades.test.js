const test = require('node:test')
const assert = require('node:assert')
const { predictSubject, predictAll, isMockTitle } = require('../src/lib/predictedGrades')
const { sittingScore, integrityFrom, originalityScore } = require('../src/lib/integrityScore')
const { buildPredictedGradesPdf } = require('../src/lib/predictedGradesPdf')

const now = '2026-12-01', ctx = { now, curriculum: 'CambridgeIGCSE' }
const dated = (xs, start = '2026-06-01', gap = 25) => xs.map((pct, i) => ({ pct, date: new Date(Date.parse(start) + i * gap * 864e5) }))

test('all five kinds of evidence carry 40/20/20/10/10', () => {
  const r = predictSubject({ mocks: [{ pct: 80, date: '2026-11-20' }], tests: dated([60, 64, 70, 74]), prior: [70], homework: { done: 10, set: 10 } }, { ...ctx, attendanceRate: 96, level: 72 })
  assert.deepStrictEqual(Object.fromEntries(r.factors.map(f => [f.key, f.share])), { mock: 40, tests: 20, prior: 20, trend: 10, habits: 10 })
  assert.strictEqual(r.trend, 'rising')
  assert.ok(r.estimate >= 70 && r.estimate <= 80)
  assert.ok(r.low < r.estimate && r.high >= r.estimate)
})

test('a missing kind of evidence passes its share on; trend and habits stay at 10', () => {
  const r = predictSubject({ tests: dated([70, 72, 71, 73]), homework: { done: 9, set: 10 } }, ctx)
  const share = Object.fromEntries(r.factors.map(f => [f.key, f.share]))
  assert.strictEqual(share.tests, 80)
  assert.strictEqual(share.trend, 10)
  assert.strictEqual(share.habits, 10)
})

test('one ordinary test is not enough to predict from', () => {
  assert.strictEqual(predictSubject({ tests: [{ pct: 95, date: '2026-11-01' }] }, ctx).ready, false)
  assert.strictEqual(predictSubject({ mocks: [{ pct: 95, date: '2026-11-01' }] }, ctx).ready, true)
  assert.strictEqual(predictSubject({}, ctx).ready, false)
})

test('thin evidence leans on the student\'s level; a run of one jump cannot run away', () => {
  const alone = predictSubject({ tests: dated([95, 97], '2026-11-01', 5) }, ctx).estimate
  const pulled = predictSubject({ tests: dated([95, 97], '2026-11-01', 5) }, { ...ctx, level: 60 }).estimate
  assert.ok(pulled < alone)
  const jump = predictSubject({ tests: dated([40, 40, 40, 95]) }, ctx)
  assert.ok(jump.estimate < 75)
})

test('poor homework and attendance lower a prediction by a little, not a lot', () => {
  const ev = { mocks: [{ pct: 70, date: '2026-11-20' }], tests: dated([70, 70, 70, 70]) }
  const good = predictSubject({ ...ev, homework: { done: 10, set: 10 } }, { ...ctx, attendanceRate: 98 }).estimate
  const poor = predictSubject({ ...ev, homework: { done: 2, set: 10 } }, { ...ctx, attendanceRate: 60 }).estimate
  assert.ok(poor < good && good - poor <= 3)
})

test('more, steadier evidence means more confidence and a tighter range', () => {
  const strong = predictSubject({ mocks: dated([78, 80], '2026-11-01', 10), tests: dated([76, 78, 79, 80, 81]), prior: [77] }, ctx)
  const weak = predictSubject({ tests: dated([40, 90], '2026-10-01') }, ctx)
  assert.strictEqual(strong.confidence, 'High')
  assert.strictEqual(weak.confidence, 'Low')
  assert.ok(strong.high - strong.low < weak.high - weak.low)
})

test('overall and the mock detector', () => {
  const r = predictAll({ Maths: { mocks: [{ pct: 80, date: '2026-11-01' }] }, Art: {} }, ctx)
  assert.strictEqual(r.overall, 80)
  assert.strictEqual(r.subjects[1].ready, false)
  assert.ok(isMockTitle('Year 11 Mock Paper 2') && isMockTitle('Past paper 0580/42') && !isMockTitle('Week 3 test'))
})

test('integrity: a clean sitting is 100, one slip is forgiven, breaches cost marks, old ones fade', () => {
  assert.strictEqual(sittingScore({}), 100)
  assert.strictEqual(sittingScore({ tabSwitches: 1 }), 100)
  assert.strictEqual(sittingScore({ tabSwitches: 3, copyPasteAttempts: 1 }), 84)
  assert.strictEqual(sittingScore({ tabSwitches: 99, copyPasteAttempts: 99, flagged: true }), 0)
  assert.strictEqual(originalityScore(8), 100)
  assert.strictEqual(originalityScore(30), 60)
  assert.strictEqual(integrityFrom([]), null)
  const recentBad = integrityFrom([{ score: 100, date: '2026-01-01' }, { score: 60, date: '2026-11-30' }], '2026-12-01').score
  const oldBad = integrityFrom([{ score: 60, date: '2026-01-01' }, { score: 100, date: '2026-11-30' }], '2026-12-01').score
  assert.ok(oldBad > recentBad)
})

test('the statement renders to a PDF, with and without an integrity score', async () => {
  const prediction = predictAll({ Mathematics: { mocks: [{ pct: 80, date: '2026-11-01' }], tests: dated([70, 75, 78, 80]) }, Art: {} }, ctx)
  for (const integrity of [{ score: 97 }, null]) {
    const buf = await buildPredictedGradesPdf({ student: { name: 'Sample Student', curriculum: 'CambridgeIGCSE' }, prediction, integrity })
    assert.strictEqual(buf.slice(0, 4).toString(), '%PDF')
  }
})
