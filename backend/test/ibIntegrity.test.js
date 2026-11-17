const test = require('node:test')
const assert = require('node:assert')
const zlib = require('node:zlib')
const I = require('../src/lib/ibIntegrity')
const R = require('../src/lib/ibReminders')

const shared = 'Photosynthesis is the process by which green plants and some other organisms use sunlight to synthesise foods from carbon dioxide and water'
const mine = `${shared}, and it generally involves the green pigment chlorophyll. My own experiment looked at pondweed in a beaker on the kitchen table over three weekends in October.`

test('shared passages are found whatever the capitals and punctuation, and reported as written', () => {
  const r = I.compare(mine, [{ id: 'a', text: 'An introduction. ' + shared.toUpperCase().replace(/ /g, '  ') + '! Then rivers.' }, { id: 'b', text: 'Nothing in common with the first text at all, only different words here.' }])
  assert.strictEqual(r.matches.length, 1)
  assert.strictEqual(r.matches[0].id, 'a')
  assert.strictEqual(r.matches[0].words, 22)
  assert.ok(r.matches[0].passages[0].text.startsWith('Photosynthesis is the process'))
  assert.ok(r.score > 40 && r.score < 50)
})

test('short common phrases are not reported, and a text with nothing to compare scores zero', () => {
  const r = I.compare(mine, [{ id: 'a', text: 'In this essay I will argue that green plants and some other organisms matter to rivers.' }])
  assert.deepStrictEqual(r.matches, [])
  assert.strictEqual(r.score, 0)
  assert.strictEqual(I.compare(mine, []).score, 0)
  assert.strictEqual(I.compare('too short', [{ id: 'a', text: mine }]).score, 0)
})

test('the same passage in two other texts is counted once in the overall score', () => {
  const r = I.compare(mine, [{ id: 'a', text: shared }, { id: 'b', text: shared }])
  assert.strictEqual(r.matches.length, 2)
  assert.strictEqual(r.score, r.matches[0].pct)
})

test('the text of a Word file is read from its document.xml', () => {
  const xml = Buffer.from('<w:document><w:body><w:p><w:r><w:t>To what extent</w:t></w:r><w:r><w:t xml:space="preserve"> does light &amp; heat matter?</w:t></w:r></w:p><w:p><w:r><w:t>Second paragraph.</w:t></w:r></w:p></w:body></w:document>')
  const name = Buffer.from('word/document.xml'), data = zlib.deflateRawSync(xml)
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(xml.length, 22); local.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(xml.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(0, 42)
  const cdStart = 30 + name.length + data.length
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(cdStart, 16)
  const docx = Buffer.concat([local, name, data, central, name, end])
  assert.strictEqual(I.docxText(docx), 'To what extent does light & heat matter?\nSecond paragraph.')
  assert.strictEqual(I.docxText(Buffer.from('not a zip file at all, just some bytes')), '')
})

// ── Deadline reminders ──
const at = (s) => new Date(s + 'T06:00:00Z')            // 09:00 in Nairobi
const due = (s) => new Date(s + 'T00:00:00Z')
const proj = (over = {}) => ({ status: 'in_progress', reminded: [], dueDate: null, milestones: [{ key: 'm1', label: 'Draft', status: 'todo', dueDate: due('2026-11-20') }], ...over })

test('a student is reminded 7 days, 3 days and 1 day before, on the day, the day after and then weekly', () => {
  const when = (day) => R.dueReminders(proj(), at(day)).map(r => r.key + ' ' + r.when)
  assert.deepStrictEqual(when('2026-11-12'), [])
  assert.deepStrictEqual(when('2026-11-13'), ['m1:due-7 due in 7 days'])
  assert.deepStrictEqual(when('2026-11-17'), ['m1:due-3 due in 3 days'])
  assert.deepStrictEqual(when('2026-11-19'), ['m1:due-1 due tomorrow'])
  assert.deepStrictEqual(when('2026-11-20'), ['m1:due-0 due today'])
  assert.deepStrictEqual(when('2026-11-21'), ['m1:late-1 1 day late'])
  assert.deepStrictEqual(when('2026-11-27'), ['m1:late-7 7 days late'])
  assert.deepStrictEqual(when('2026-12-05'), ['m1:late-14 15 days late'])
})

test('a reminder is sent once, a missed day is caught up, and handed-in or complete work is left alone', () => {
  assert.deepStrictEqual(R.dueReminders(proj({ reminded: ['m1:due-3'] }), at('2026-11-17')), [])
  // Nothing was sent on the 17th: the 18th still sends the three-day reminder.
  assert.strictEqual(R.dueReminders(proj(), at('2026-11-18'))[0].key, 'm1:due-3')
  assert.deepStrictEqual(R.dueReminders(proj({ milestones: [{ key: 'm1', label: 'Draft', status: 'submitted', dueDate: due('2026-11-20') }] }), at('2026-11-25')), [])
  assert.deepStrictEqual(R.dueReminders(proj({ status: 'complete' }), at('2026-11-25')), [])
  assert.strictEqual(R.dueReminders(proj({ milestones: [{ key: 'm1', label: 'Draft', status: 'changes', dueDate: due('2026-11-20') }] }), at('2026-11-21'))[0].late, true)
})

test('the final deadline is reminded until the last step is handed in', () => {
  const p = proj({ dueDate: due('2026-11-18'), milestones: [{ key: 'm1', label: 'Final', status: 'todo', dueDate: null }] })
  assert.deepStrictEqual(R.dueReminders(p, at('2026-11-17')).map(r => r.key), ['final:due-1'])
  p.milestones[0].status = 'submitted'
  assert.deepStrictEqual(R.dueReminders(p, at('2026-11-17')), [])
})

test('a supervisor is reminded once about a step that has waited three days for review', () => {
  const p = proj({ milestones: [{ key: 'm1', label: 'Draft', status: 'submitted', submittedAt: new Date('2026-11-10T08:00:00Z') }] })
  assert.deepStrictEqual(R.reviewReminders(p, at('2026-11-12')), [])
  const r = R.reviewReminders(p, at('2026-11-14'))
  assert.strictEqual(r.length, 1)
  assert.strictEqual(r[0].waitingDays, 3)
  assert.deepStrictEqual(R.reviewReminders({ ...p, reminded: [r[0].key] }, at('2026-11-20')), [])
})

test('the reminder email escapes what people typed', () => {
  const html = R.render('Your IB coursework deadlines', 'Dear A,', [{ head: '<b>Draft</b>', sub: 'Extended Essay', right: 'due tomorrow', late: false }], 'Open IB Projects.', 'https://smartioushomeschool.com')
  assert.match(html, /&lt;b&gt;Draft&lt;\/b&gt;/)
  assert.match(html, /due tomorrow/)
})
