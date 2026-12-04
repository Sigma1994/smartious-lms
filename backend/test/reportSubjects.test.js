const test = require('node:test')
const assert = require('node:assert')
const { mergeDetailed, subjectKey } = require('../src/lib/reportScores')
const { subjectRows } = require('../src/lib/termResults')

test('one subject is one row however its name was typed', () => {
  assert.strictEqual(subjectKey('Maths'), subjectKey(' mathematics '))
  assert.strictEqual(subjectKey('Mathematics Paper 2'), subjectKey('Mathematics'))
  assert.strictEqual(subjectKey('Art & Design'), subjectKey('Art and Design'))
  assert.notStrictEqual(subjectKey('English Language'), subjectKey('English Literature'))
  const { scores } = mergeDetailed(
    [{ subject: 'Maths', title: 'Week 1', date: '2026-09-07', pct: 60 }, { subject: 'mathematics', title: 'End of Term', date: '2026-11-20', pct: 70 }],
    [{ subject: 'Mathematics ', kind: 'weekly', date: '2026-09-14', score: 8, outOf: 10 }],
    { enrolled: ['Mathematics', 'Biology'] })
  assert.deepStrictEqual(Object.keys(scores), ['Mathematics'])
  assert.strictEqual(scores.Mathematics.weekly.length, 2)
  assert.strictEqual(scores.Mathematics.endTerm, 70)
  assert.deepStrictEqual(scores.Mathematics.names.sort(), ['Mathematics', 'Maths', 'mathematics'])
})

test('an exam not sat in a subject the student does not take is left out, and listed', () => {
  const { scores, ignored } = mergeDetailed(
    [{ subject: 'Physics', title: 'End of Term', pct: null }, { subject: 'Biology', title: 'End of Term', pct: null }, { subject: 'Drama', title: 'Week 3', pct: 55 }],
    [], { enrolled: ['Biology'] })
  assert.deepStrictEqual(Object.keys(scores).sort(), ['Biology', 'Drama'])
  assert.strictEqual(scores.Biology.endTermSource, 'missed')
  assert.strictEqual(scores.Drama.enrolled, false)          // sat, so kept, but flagged
  assert.strictEqual(ignored.length, 1)
  assert.strictEqual(ignored[0].subject, 'Physics')
})

test('two online end-of-term papers average; a keyed-in mark replaces them', () => {
  const papers = [{ subject: 'Chemistry', title: 'End of Term Paper 1', pct: 60 }, { subject: 'Chemistry', title: 'End of Term Paper 2', pct: 80 }]
  assert.strictEqual(mergeDetailed(papers, []).scores.Chemistry.endTerm, 70)
  const r = mergeDetailed(papers, [{ subject: 'Chemistry', kind: 'endterm', date: '2026-11-20', score: 45, outOf: 50 }]).scores.Chemistry
  assert.strictEqual(r.endTerm, 90)
  assert.deepStrictEqual(r.endTermParts.map(p => p.counted), [false, false, true])
})

test('a comment follows its subject when the name is put right', () => {
  const { scores } = mergeDetailed([], [{ subject: 'Maths', kind: 'endterm', score: 50, outOf: 100 }], { enrolled: ['Mathematics'] })
  const row = subjectRows(scores, () => '', {}, [{ subject: 'Maths', teacherComment: 'Good term' }])[0]
  assert.strictEqual(row.subject, 'Mathematics')
  assert.strictEqual(row.teacherComment, 'Good term')
})
