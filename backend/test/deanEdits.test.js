const test = require('node:test')
const assert = require('node:assert')
const { applyDeanEdit, keepDeanEdits, weighted } = require('../src/lib/termResults')

const grade = (p) => (p >= 70 ? 'A' : 'C')
const current = [
  { subject: 'Mathematics', weeklyAverage: 60, endTermScore: 70, weightedScore: 67, teacherComment: 'Good' },
  { subject: 'Drama', weeklyAverage: 50, endTermScore: null, weightedScore: 50 },
]

test('the Dean changes a mark, removes a subject and adds one', () => {
  const { subjects, removed } = applyDeanEdit(current, [
    { subject: 'Mathematics', weeklyAverage: 60, endTermScore: 80 },
    { subject: 'Physics', weeklyAverage: '', endTermScore: 55, teacherComment: 'Joined late' },
  ], { grade, by: 'Dean D' })
  const m = subjects[0], p = subjects[1]
  assert.strictEqual(m.weightedScore, 74); assert.strictEqual(m.letterGrade, 'A'); assert.strictEqual(m.edited, true)
  assert.strictEqual(m.teacherComment, 'Good'); assert.strictEqual(m.editedByName, 'Dean D')
  assert.strictEqual(p.weightedScore, 55); assert.strictEqual(p.missedWeekly, true); assert.strictEqual(p.edited, true)
  assert.deepStrictEqual(removed, ['Drama'])
})

test('a row left as it was is not marked edited; bad input is refused', () => {
  const { subjects } = applyDeanEdit(current, [{ subject: 'Mathematics', weeklyAverage: 60, endTermScore: 70 }, { subject: 'Drama', weeklyAverage: 50 }], { grade })
  assert.ok(!subjects[0].edited && !subjects[1].edited)
  assert.throws(() => applyDeanEdit(current, [{ subject: 'Maths', endTermScore: 101 }]), /0 to 100/)
  assert.throws(() => applyDeanEdit(current, [{ subject: 'Maths' }, { subject: 'Mathematics' }]), /twice/)
  assert.strictEqual(weighted(null, null), null)
})

test('rebuilding from marks keeps the corrections; adding a removed subject back clears it', () => {
  const fresh = [{ subject: 'Mathematics', weeklyAverage: 60, endTermScore: 70, weightedScore: 67 }, { subject: 'Drama', weeklyAverage: 50, weightedScore: 50 }]
  const edited = applyDeanEdit(current, [{ subject: 'Maths', weeklyAverage: 60, endTermScore: 80 }, { subject: 'Physics', endTermScore: 55 }], { grade })
  const rows = keepDeanEdits(fresh, edited.subjects, edited.removed)
  assert.deepStrictEqual(rows.map(r => [r.subject, r.weightedScore]), [['Mathematics', 74], ['Physics', 55]])
  const back = applyDeanEdit(edited.subjects, [...edited.subjects, { subject: 'Drama', endTermScore: 40 }], { grade, removedBefore: edited.removed })
  assert.deepStrictEqual(back.removed, [])
})
