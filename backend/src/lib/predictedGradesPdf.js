/**
 * lib/predictedGradesPdf.js — the Statement of Predicted Grades, made to be
 * printed, framed in a file or shown on a screen.
 *
 *   buildPredictedGradesPdf({ student, prediction, integrity, issuedAt, reference }) → Promise<Buffer>
 *
 * Cream paper, crimson and gold ink, Source Serif 4 for headings and DM Sans
 * for the rest. No solid colour panels: it prints cleanly on any printer.
 */
const PDFDocument = require('pdfkit')
const path = require('path')
const fs = require('fs')
const { brandFonts, drawIntegritySeal } = require('./integritySeal')
const { scaleFor } = require('./grading')

const LOGO = path.join(__dirname, '..', 'assets', 'logo-report.png')
const PW = 595.28, PH = 841.89, M = 46, W = PW - M * 2
const CREAM = '#FBF7EF', PAPER = '#FFFFFF', INK = '#241A14', MUTE = '#7A6F5E', LINE = '#E6DAC2', TRACK = '#F1EADB'
const CRIMSON = '#7D1025', GOLD = '#C9A030', GOLD_SOFT = '#E9D7A3', BAND = '#DDBF6E'
const FACTOR = { mock: 'Mock exams', tests: 'Tests and term exams', prior: 'Prior attainment', trend: 'Trajectory', habits: 'Homework and attendance' }
const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' })

function buildPredictedGradesPdf({ student = {}, prediction = {}, integrity = null, issuedAt = new Date(), reference = '' }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true, info: { Title: `Predicted Grades: ${student.name || ''}`, Author: 'Smartious Homeschool' } })
    const chunks = []
    doc.on('data', c => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject)
    const F = brandFonts(doc)
    const caps = (t, x, y, o = {}) => doc.font(F.sansBold).fontSize(o.size || 6.8).fillColor(o.color || GOLD).text(String(t).toUpperCase(), x, y, { characterSpacing: 1.3, lineBreak: false, width: o.width, align: o.align })
    const card = (x, y, w, h) => { doc.roundedRect(x, y, w, h, 9).fillColor(PAPER).fill(); doc.roundedRect(x, y, w, h, 9).lineWidth(0.7).strokeColor(LINE).stroke() }

    const frame = () => {
      doc.rect(0, 0, PW, PH).fillColor(CREAM).fill()
      doc.rect(20, 20, PW - 40, PH - 40).lineWidth(1.1).strokeColor(GOLD).stroke()
      doc.rect(24.5, 24.5, PW - 49, PH - 49).lineWidth(0.4).strokeColor(GOLD_SOFT).stroke()
      // Corner flourishes: a quarter ring in each corner of the frame.
      for (const [cx, cy] of [[20, 20], [PW - 20, 20], [20, PH - 20], [PW - 20, PH - 20]]) { doc.circle(cx, cy, 3.2).fillColor(CREAM).fill(); doc.circle(cx, cy, 3.2).lineWidth(1).strokeColor(GOLD).stroke() }
    }
    const footer = (page, pages) => {
      doc.moveTo(M, PH - 62).lineTo(PW - M, PH - 62).lineWidth(0.5).strokeColor(LINE).stroke()
      doc.font(F.serifItalic).fontSize(7.6).fillColor(MUTE).text('A prediction is an informed estimate from the marks on record at the date of issue. It is not a result and not a guarantee, and it will change as new work is assessed.', M, PH - 55, { width: W - 120, lineGap: 1 })
      doc.font(F.sans).fontSize(7).fillColor(MUTE).text(`${reference ? reference + '  ·  ' : ''}Page ${page} of ${pages}`, PW - M - 160, PH - 55, { width: 160, align: 'right', lineBreak: false })
      doc.font(F.sansMed).fontSize(7).fillColor(MUTE).text('smartioushomeschool.com', PW - M - 160, PH - 44, { width: 160, align: 'right', lineBreak: false })
    }

    frame()
    let y = 46
    // ── Masthead ──
    if (fs.existsSync(LOGO)) { try { doc.image(LOGO, M, y, { height: 40 }) } catch {} }
    caps('Statement of', PW - M - 200, y + 4, { width: 200, align: 'right' })
    doc.font(F.serifBold).fontSize(25).fillColor(CRIMSON).text('Predicted Grades', PW - M - 260, y + 13, { width: 260, align: 'right', lineBreak: false })
    y += 58
    doc.moveTo(M, y).lineTo(PW - M, y).lineWidth(0.9).strokeColor(GOLD).stroke()
    doc.moveTo(M, y + 2.6).lineTo(PW - M, y + 2.6).lineWidth(0.35).strokeColor(GOLD_SOFT).stroke()
    y += 18

    // ── Student ──
    caps('Student', M, y)
    doc.font(F.serifBold).fontSize(23).fillColor(INK).text(student.name || '', M, y + 10, { width: W - 150, lineBreak: false, ellipsis: true })
    caps('Date of issue', PW - M - 150, y, { width: 150, align: 'right' })
    doc.font(F.serifSemi).fontSize(12).fillColor(INK).text(fmtDate(issuedAt), PW - M - 150, y + 13, { width: 150, align: 'right', lineBreak: false })
    y += 46
    const meta = [['Admission no.', student.admissionNo], ['Year or grade', student.gradeLevel], ['Curriculum', student.curriculumLabel || student.curriculum], ['Grading scale', prediction.scale]]
    const mw = W / meta.length
    meta.forEach(([k, v], i) => {
      caps(k, M + i * mw, y, { color: MUTE, size: 6.2 })
      doc.font(F.sansMed).fontSize(9.6).fillColor(INK).text(v && v !== '—' ? String(v) : '—', M + i * mw, y + 10, { width: mw - 10, lineBreak: false, ellipsis: true })
    })
    y += 36

    // ── Overall prediction and integrity ──
    const ready = (prediction.subjects || []).filter(s => s.ready)
    const hh = 104, gap = 14, lw = integrity ? (W - gap) * 0.6 : W
    card(M, y, lw, hh)
    caps('Overall prediction', M + 18, y + 16)
    if (prediction.overallGrade) {
      const g = String(prediction.overallGrade)
      const blurb = `Across ${ready.length} subject${ready.length === 1 ? '' : 's'}, from mock exams, tests, earlier reports, the direction of recent marks, homework and attendance.`
      if (g.length > 3) {
        // A word grade (Emerging, Developing, Secure, Exceeding): the word on its own line, the detail beneath.
        const inner = lw - 36
        doc.font(F.serifBold).fontSize(g.length > 8 ? 21 : 25).fillColor(CRIMSON).text(g, M + 18, y + (g.length > 8 ? 33 : 29), { lineBreak: false })
        const label = `${prediction.overall}% predicted average`
        doc.font(F.serifSemi).fontSize(10.5).fillColor(INK)
        doc.text(label, M + lw - 18 - doc.widthOfString(label), y + 41, { lineBreak: false })
        doc.moveTo(M + 18, y + 64).lineTo(M + lw - 18, y + 64).lineWidth(0.6).strokeColor(LINE).stroke()
        doc.font(F.sans).fontSize(8.2).fillColor(MUTE).text(blurb, M + 18, y + 71, { width: inner, height: 24, lineGap: 1.2, ellipsis: true })
      } else {
        const big = g.length > 2 ? 40 : 58
        doc.font(F.serifBold).fontSize(big).fillColor(CRIMSON)
        const gw = doc.widthOfString(g)
        doc.text(g, M + 18, y + 28 + (58 - big) * 0.5, { lineBreak: false })
        const tx = M + 18 + gw + 18, tw = M + lw - tx - 16
        doc.moveTo(tx - 9, y + 34).lineTo(tx - 9, y + 88).lineWidth(0.6).strokeColor(LINE).stroke()
        doc.font(F.serifSemi).fontSize(15).fillColor(INK).text(`${prediction.overall}% predicted average`, tx, y + 38, { width: tw, lineBreak: false, ellipsis: true })
        doc.font(F.sans).fontSize(9).fillColor(MUTE).text(blurb, tx, y + 59, { width: tw, height: 38, lineGap: 1.5, ellipsis: true })
      }
    } else {
      doc.font(F.serifItalic).fontSize(13).fillColor(MUTE).text('There is not enough assessed work on record yet to predict a grade.', M + 18, y + 44, { width: lw - 36 })
    }
    if (integrity) {
      const rx = M + lw + gap, rw = W - lw - gap
      card(rx, y, rw, hh)
      drawIntegritySeal(doc, rx + 14, y + 12, 80, integrity.score)
      caps('Integrity score', rx + 104, y + 22)
      doc.font(F.sans).fontSize(8.4).fillColor(MUTE).text('How honestly and independently this student works in online assessments.', rx + 104, y + 35, { width: rw - 116, lineGap: 1.5 })
    }
    y += hh + 20

    // ── Subjects ──
    const cols = { subj: M + 14, grade: M + 166, range: M + 220, bar: M + 294, conf: M + 414, trend: M + 462 }
    const barW = 96
    const head = () => {
      caps('Subject', cols.subj, y, { color: MUTE }); caps('Predicted', cols.grade - 6, y, { color: MUTE }); caps('Likely range', cols.range, y, { color: MUTE })
      caps('Predicted mark', cols.bar, y, { color: MUTE }); caps('Confidence', cols.conf - 8, y, { color: MUTE }); caps('Trend', cols.trend + 2, y, { color: MUTE })
      y += 13
      doc.moveTo(M, y).lineTo(PW - M, y).lineWidth(0.8).strokeColor(GOLD).stroke()
    }
    const bands = scaleFor(student.curriculum, student.gradeLevel).bands
    const rows = prediction.subjects || []
    const rowH = rows.length > 10 ? 29 : 33
    head()
    const methodH = 92
    for (let i = 0; i < rows.length; i++) {
      if (y + rowH > PH - 70 - (i === rows.length - 1 ? 0 : 0) - 8) { doc.addPage(); frame(); y = 50; head() }
      const r = rows[i], mid = y + rowH / 2
      doc.font(F.serifSemi).fontSize(11.2).fillColor(r.ready ? INK : MUTE).text(r.subject, cols.subj, mid - 7, { width: cols.grade - cols.subj - 16, lineBreak: false, ellipsis: true })
      if (r.ready) {
        const g = String(r.grade), small = g.length > 2
        if (small) doc.font(F.serifBold).fontSize(9.5).fillColor(CRIMSON).text(g, cols.grade - 8, mid - 6, { width: 60, lineBreak: false, ellipsis: true })
        else {
          doc.roundedRect(cols.grade - 4, mid - 11, 36, 22, 11).lineWidth(0.9).strokeColor(GOLD).stroke()
          doc.font(F.serifBold).fontSize(13).fillColor(CRIMSON).text(g, cols.grade - 4, mid - 8.2, { width: 36, align: 'center', lineBreak: false })
        }
        const range = r.lowGrade === r.highGrade ? r.lowGrade : `${r.lowGrade} to ${r.highGrade}`
        doc.font(F.sansMed).fontSize(small ? 7.4 : 9.2).fillColor(INK).text(small && r.lowGrade !== r.highGrade ? `${r.low}% to ${r.high}%` : range, cols.range, mid - 5.5, { width: cols.bar - cols.range - 8, lineBreak: false, ellipsis: true })
        // Bar: track, grade boundaries, the likely range, and the predicted mark.
        const bx = cols.bar, px = (p) => bx + (p / 100) * barW
        doc.roundedRect(bx, mid - 2.5, barW, 5, 2.5).fillColor(TRACK).fill()
        doc.roundedRect(px(r.low), mid - 2.5, Math.max(4, px(r.high) - px(r.low)), 5, 2.5).fillColor(BAND).fill()
        for (const [min] of bands) if (min > 0 && min < 100) doc.moveTo(px(min), mid - 5).lineTo(px(min), mid - 3.2).lineWidth(0.4).strokeColor(MUTE).stroke()
        doc.circle(px(r.estimate), mid, 4.4).fillColor(PAPER).fill(); doc.circle(px(r.estimate), mid, 4.4).lineWidth(1.6).strokeColor(CRIMSON).stroke()
        doc.font(F.sansBold).fontSize(6.6).fillColor(CRIMSON).text(`${r.estimate}%`, px(r.estimate) - 14, mid + 6, { width: 28, align: 'center', lineBreak: false })
        // Confidence: three dots.
        const lv = r.confidence === 'High' ? 3 : r.confidence === 'Medium' ? 2 : 1
        for (let d = 0; d < 3; d++) { const dx = cols.conf + d * 9; if (d < lv) doc.circle(dx, mid - 3, 2.8).fillColor(GOLD).fill(); else doc.circle(dx, mid - 3, 2.5).lineWidth(0.6).strokeColor(GOLD_SOFT).stroke() }
        doc.font(F.sans).fontSize(6.4).fillColor(MUTE).text(r.confidence, cols.conf - 8, mid + 3, { width: 34, align: 'center', lineBreak: false })
        // Trend: a small triangle and a word.
        const tx = cols.trend + 5
        if (r.trend === 'rising') doc.polygon([tx, mid - 5], [tx + 4.5, mid + 2], [tx - 4.5, mid + 2]).fillColor(GOLD).fill()
        else if (r.trend === 'falling') doc.polygon([tx, mid + 2], [tx + 4.5, mid - 5], [tx - 4.5, mid - 5]).fillColor(CRIMSON).fill()
        else doc.roundedRect(tx - 5, mid - 2.6, 10, 2.2, 1.1).fillColor(MUTE).fill()
        doc.font(F.sans).fontSize(7.2).fillColor(MUTE).text(r.trend === 'rising' ? 'Rising' : r.trend === 'falling' ? 'Falling' : 'Steady', tx + 8, mid - 5, { lineBreak: false })
      } else {
        doc.font(F.serifItalic).fontSize(8.8).fillColor(MUTE).text(r.reason || 'Awaiting assessed work', cols.grade - 6, mid - 5.5, { width: PW - M - cols.grade, lineBreak: false, ellipsis: true })
      }
      y += rowH
      doc.moveTo(M, y).lineTo(PW - M, y).lineWidth(0.4).strokeColor(LINE).stroke()
    }
    if (!rows.length) { doc.font(F.serifItalic).fontSize(10).fillColor(MUTE).text('No subjects on record.', cols.subj, y + 10); y += 34 }

    // ── How it is worked out ──
    if (y + methodH + 20 > PH - 70) { doc.addPage(); frame(); y = 50 }
    y += 18
    caps('How each prediction is worked out', M, y)
    y += 14
    const w = prediction.weights || {}
    const items = Object.keys(FACTOR).map(k => [k, w[k] || 0])
    const iw = W / items.length
    items.forEach(([k, pct], i) => {
      const x = M + i * iw
      doc.font(F.serifBold).fontSize(20).fillColor(CRIMSON).text(`${pct}%`, x, y, { lineBreak: false })
      doc.roundedRect(x, y + 27, iw - 16, 3, 1.5).fillColor(TRACK).fill()
      doc.roundedRect(x, y + 27, (iw - 16) * (pct / 40), 3, 1.5).fillColor(GOLD).fill()
      doc.font(F.sansMed).fontSize(7.8).fillColor(INK).text(FACTOR[k], x, y + 35, { width: iw - 12, lineGap: 1 })
    })
    y += 64
    doc.font(F.sans).fontSize(7.8).fillColor(MUTE).text('Calculated by the school\'s records system, not entered by hand. Recent work counts more than old work. Where a kind of evidence is missing, its share passes to the evidence that exists. The gold band on each bar is the likely range; the ring marks the predicted mark; the ticks are the grade boundaries the school uses for internal work.', M, y, { width: W, lineGap: 1.6 })

    const range = doc.bufferedPageRange()
    for (let i = 0; i < range.count; i++) { doc.switchToPage(range.start + i); footer(i + 1, range.count) }
    doc.end()
  })
}

module.exports = { buildPredictedGradesPdf }
