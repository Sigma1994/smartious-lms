const test = require('node:test')
const assert = require('node:assert')
const { librarySpine } = require('../src/lib/spineLibrary')

test('built-in syllabus is found by curriculum and subject name', async () => {
  const a = await librarySpine('CambridgeALevel', 'Chemistry')
  assert.ok(a && a.topics.length > 0 && /9701/.test(a.source))
  const e = await librarySpine('EdexcelIGCSE', 'Chemistry')
  assert.ok(e && /4CH1/.test(e.source))
  assert.strictEqual(await librarySpine('CambridgeALevel', 'No such subject'), null)
  assert.strictEqual(await librarySpine('UnknownCurriculum', 'Chemistry'), null)
})

test('Cambridge Lower Secondary Religious Studies has its own scheme', async () => {
  const r = await librarySpine('CambridgeLowerSec', 'Religious Studies')
  assert.ok(r && /Religious Studies/.test(r.source))
  assert.ok(r.topics.length >= 10)
  const h = await librarySpine('CambridgeLowerSec', 'History')
  assert.ok(h && /History/.test(h.source))
})

test('Edexcel IGCSE Global Citizenship and Italian, and Kenya CBE Art and Design, have schemes', async () => {
  const gc = await librarySpine('EdexcelIGCSE', 'Global Citizenship')
  assert.ok(gc && /Global Citizenship 4GL1/.test(gc.source) && gc.topics.length === 6)
  const it = await librarySpine('EdexcelIGCSE', 'Italian')
  assert.ok(it && /Italian/.test(it.source) && it.topics.length === 7)
  const fr = await librarySpine('EdexcelIGCSE', 'French')
  assert.ok(fr && /French/.test(fr.source))
  const art = await librarySpine('KenyaCBE', 'Art and Design')
  assert.ok(art && /Art and Design/.test(art.source) && art.topics.length === 7)
  const phy = await librarySpine('KenyaCBE', 'Physics')
  assert.ok(phy && /Physics/.test(phy.source))
})

test('American curriculum Bible has a survey scheme', async () => {
  const b = await librarySpine('American', 'Bible')
  assert.ok(b && /Bible/.test(b.source) && b.topics.length === 12)
  const lessons = b.topics.reduce((n, t) => n + t.subtopics.length, 0)
  assert.strictEqual(lessons, 95)
  const codes = b.topics.flatMap(t => t.subtopics.map(x => x.code))
  assert.strictEqual(new Set(codes).size, codes.length)
  assert.strictEqual(await librarySpine('American', 'Algebra I'), null)
})

test('Cambridge Primary Spanish has a Stages 1-6 scheme', async () => {
  const sp = await librarySpine('CambridgePrimary', 'Spanish')
  assert.ok(sp && /Cambridge Primary Spanish/.test(sp.source) && sp.topics.length === 24)
  const subs = sp.topics.flatMap(t => t.subtopics)
  assert.strictEqual(subs.length, 102)
  assert.strictEqual(new Set(subs.map(x => x.code)).size, 102)
  assert.strictEqual(new Set(sp.topics.map(t => t.topic)).size, 24)
  for (let n = 1; n <= 6; n++) assert.strictEqual(sp.topics.filter(t => t.topic.startsWith('Stage ' + n + ' ')).length, 4)
})
