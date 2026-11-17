/**
 * lib/ibIntegrity.js — the originality check in IB Projects, kept free of
 * the database so it can be tested (test/ibIntegrity.test.js).
 *
 * It compares a student's text with the texts other students at the school
 * have checked, and with the same student's other projects (the IB does not
 * allow the same work to be submitted for two components). It does NOT
 * search the internet or published sources: that needs an outside service.
 *
 *   wordsOf(text)                → the words, as written
 *   compare(text, others)        → { score, words, matches:[{ id, pct, words, passages:[{ text, words }] }] }
 *        others: [{ id, text }]. score: % of this text's words that appear in
 *        a shared run of SHINGLE or more words with another text.
 *   docxText(buffer)             → the text of a Word (.docx) file
 */
const zlib = require('zlib')

const SHINGLE = 6            // a match is six or more words in a row, the same
const MIN_PASSAGE = 12       // passages shorter than this are not reported (common phrases)
const MAX_PASSAGES = 8
const MAX_WORDS = 30000

const wordsOf = (text) => (String(text || '').match(/[^\s]+/g) || []).slice(0, MAX_WORDS)
const norm = (w) => w.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '')

/** Normalised words with the index of the written word each came from (punctuation-only words drop out). */
function tokens(text) {
  const raw = wordsOf(text), out = []
  raw.forEach((w, i) => { const n = norm(w); if (n) out.push({ n, i }) })
  return { raw, toks: out }
}
function shingleSet(toks) {
  const set = new Set()
  for (let i = 0; i + SHINGLE <= toks.length; i++) set.add(toks.slice(i, i + SHINGLE).map(t => t.n).join(' '))
  return set
}

function compare(text, others = []) {
  const { raw, toks } = tokens(text)
  const total = toks.length
  if (total < SHINGLE) return { score: 0, words: total, matches: [] }
  const covered = new Uint8Array(total)
  const matches = []
  for (const o of others) {
    const theirs = shingleSet(tokens(o.text).toks)
    if (!theirs.size) continue
    const hit = new Uint8Array(total)
    for (let i = 0; i + SHINGLE <= total; i++) {
      if (theirs.has(toks.slice(i, i + SHINGLE).map(t => t.n).join(' '))) for (let j = i; j < i + SHINGLE; j++) hit[j] = 1
    }
    // Runs of matching words become passages.
    const passages = []
    let n = 0
    for (let i = 0; i <= total; i++) {
      if (i < total && hit[i]) { n++; continue }
      if (n >= MIN_PASSAGE) passages.push({ from: i - n, words: n })
      n = 0
    }
    if (!passages.length) continue
    const words = passages.reduce((a, p) => a + p.words, 0)
    for (const p of passages) for (let j = p.from; j < p.from + p.words; j++) covered[j] = 1
    matches.push({ id: o.id, words, pct: Math.round(1000 * words / total) / 10,
      passages: passages.sort((a, b) => b.words - a.words).slice(0, MAX_PASSAGES)
        .map(p => ({ words: p.words, text: raw.slice(toks[p.from].i, toks[p.from + p.words - 1].i + 1).join(' ').slice(0, 600) })) })
  }
  const all = covered.reduce((a, b) => a + b, 0)
  return { score: Math.round(1000 * all / total) / 10, words: total, matches: matches.sort((a, b) => b.words - a.words).slice(0, 20) }
}

// ── Word files ──
// A .docx is a zip whose word/document.xml holds the text. This reads that
// one entry (through the zip's central directory) without a zip library.
function zipEntry(buf, name) {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) return null
  let p = buf.readUInt32LE(eocd + 16)
  const count = buf.readUInt16LE(eocd + 10)
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) return null
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42)
    const entry = buf.toString('utf8', p + 46, p + 46 + nameLen)
    if (entry === name) {
      if (local + 30 > buf.length) return null
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
      const data = buf.subarray(start, start + size)
      return method === 0 ? data : method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: 40 * 1024 * 1024 }) : null
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  return null
}
function docxText(buf) {
  let xml
  try { xml = zipEntry(buf, 'word/document.xml') } catch (e) { xml = null }
  if (!xml) return ''
  return xml.toString('utf8')
    .replace(/<w:p[ >]/g, '\n$&').replace(/<w:tab\/>|<w:br\/>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, ' ').trim()
}

module.exports = { wordsOf, compare, docxText, zipEntry, SHINGLE, MIN_PASSAGE, MAX_WORDS }
