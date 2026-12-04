/**
 * lib/integritySeal.js — the integrity score as it appears on documents:
 * one large percentage inside a gold ring. Drawn with pdfkit, so every
 * report and download carries the same mark.
 *
 *   brandFonts(doc)                          registers Source Serif 4 and DM Sans → { serif, serifBold, sans, sansBold, … }
 *   drawIntegritySeal(doc, x, y, size, score, opts)   a ring `size` wide with the percentage inside
 *   drawIntegrityStrip(doc, x, y, w, integrity)       ring + caption on one line, for the foot of a report
 */
const path = require('path')
const fs = require('fs')
const DIR = path.join(__dirname, '..', 'assets', 'fonts')
const FILES = {
  'SM-Serif': 'source-serif-4-latin-400-normal.woff', 'SM-SerifSemi': 'source-serif-4-latin-600-normal.woff',
  'SM-SerifBold': 'source-serif-4-latin-700-normal.woff', 'SM-SerifItalic': 'source-serif-4-latin-400-italic.woff',
  'SM-Sans': 'dm-sans-latin-400-normal.woff', 'SM-SansMed': 'dm-sans-latin-500-normal.woff', 'SM-SansBold': 'dm-sans-latin-700-normal.woff',
}
const FALLBACK = { 'SM-Serif': 'Times-Roman', 'SM-SerifSemi': 'Times-Bold', 'SM-SerifBold': 'Times-Bold', 'SM-SerifItalic': 'Times-Italic', 'SM-Sans': 'Helvetica', 'SM-SansMed': 'Helvetica', 'SM-SansBold': 'Helvetica-Bold' }

function brandFonts(doc) {
  if (!doc._smFonts) {
    const f = {}
    for (const [name, file] of Object.entries(FILES)) {
      try { const p = path.join(DIR, file); if (!fs.existsSync(p)) throw new Error('missing'); doc.registerFont(name, p); f[name] = name }
      catch { f[name] = FALLBACK[name] }
    }
    doc._smFonts = { serif: f['SM-Serif'], serifSemi: f['SM-SerifSemi'], serifBold: f['SM-SerifBold'], serifItalic: f['SM-SerifItalic'], sans: f['SM-Sans'], sansMed: f['SM-SansMed'], sansBold: f['SM-SansBold'] }
  }
  return doc._smFonts
}

const CRIMSON = '#7D1025', GOLD = '#C9A030', TRACK = '#EADFC8', MUTE = '#7A6F5E'

/** An arc from 12 o'clock, clockwise, covering `frac` of the circle. */
function arc(doc, cx, cy, r, frac) {
  const f = Math.max(0, Math.min(0.9999, frac)), a0 = -Math.PI / 2, a1 = a0 + f * 2 * Math.PI
  const steps = Math.max(2, Math.ceil(f * 60))
  doc.moveTo(cx + r * Math.cos(a0), cy + r * Math.sin(a0))
  for (let i = 1; i <= steps; i++) { const a = a0 + (a1 - a0) * (i / steps); doc.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)) }
}

function drawIntegritySeal(doc, x, y, size, score, opts = {}) {
  const F = brandFonts(doc)
  const cx = x + size / 2, cy = y + size / 2, r = size / 2 - size * 0.06, lw = Math.max(2, size * 0.055)
  doc.save()
  doc.lineWidth(lw).strokeColor(TRACK).circle(cx, cy, r).stroke()
  doc.lineCap('round').lineWidth(lw).strokeColor(GOLD); arc(doc, cx, cy, r, score / 100); doc.stroke()
  const num = String(Math.round(score)), fs1 = size * (num.length >= 3 ? 0.3 : 0.36)
  doc.font(F.serifBold).fontSize(fs1)
  const nw = doc.widthOfString(num)
  doc.font(F.serifSemi).fontSize(fs1 * 0.5); const pw = doc.widthOfString('%')
  const sx = cx - (nw + pw) / 2, ty = cy - fs1 * (opts.caption === false ? 0.62 : 0.74)
  doc.font(F.serifBold).fontSize(fs1).fillColor(opts.color || CRIMSON).text(num, sx, ty, { lineBreak: false })
  doc.font(F.serifSemi).fontSize(fs1 * 0.5).text('%', sx + nw + 0.5, ty + fs1 * 0.12, { lineBreak: false })
  if (opts.caption !== false) {
    doc.font(F.sansBold).fontSize(Math.max(4.6, size * 0.075)).fillColor(MUTE)
      .text('INTEGRITY', x, cy + fs1 * 0.42, { width: size, align: 'center', characterSpacing: size * 0.012, lineBreak: false })
  }
  doc.restore()
}

/** Ring on the left, two short lines beside it. Height is `size` (default 46). */
function drawIntegrityStrip(doc, x, y, w, integrity, opts = {}) {
  if (!integrity || integrity.score == null) return 0
  const F = brandFonts(doc), size = opts.size || 46
  drawIntegritySeal(doc, x, y, size, integrity.score, { caption: false })
  doc.save()
  doc.font(F.sansBold).fontSize(7).fillColor(GOLD).text('INTEGRITY SCORE', x + size + 10, y + size / 2 - 13, { characterSpacing: 1.2, lineBreak: false })
  doc.font(F.sans).fontSize(8).fillColor(MUTE).text('Honest, independent work across this student\'s online assessments.', x + size + 10, y + size / 2 - 1, { width: w - size - 10, lineBreak: false, ellipsis: true })
  doc.restore()
  return size
}

module.exports = { brandFonts, drawIntegritySeal, drawIntegrityStrip }
