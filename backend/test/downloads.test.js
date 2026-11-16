const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
const { sign, unsign, DOCS } = require('../src/routes/downloads')._test

test('a signed download token round trips', () => {
  const p = unsign('file', sign('file', { d: 'portfolio', e: 'a@b.co' }, 60000))
  assert.equal(p.d, 'portfolio')
  assert.equal(p.e, 'a@b.co')
})

test('a token is refused when it is expired, altered or of another kind', () => {
  assert.equal(unsign('file', sign('file', { d: 'portfolio' }, -1)), null)
  const t = sign('file', { d: 'portfolio' }, 60000)
  assert.equal(unsign('file', t.slice(0, -1) + (t.endsWith('0') ? '1' : '0')), null)
  assert.equal(unsign('pass', t), null)
  assert.equal(unsign('file', ''), null)
  assert.equal(unsign('file', 'not-a-token'), null)
})

test('every gated document has its PDF in assets/downloads', () => {
  for (const [key, d] of Object.entries(DOCS)) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'src', 'assets', 'downloads', d.file)), key + ' is missing ' + d.file)
  }
})
