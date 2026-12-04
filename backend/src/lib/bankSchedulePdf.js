/**
 * lib/bankSchedulePdf.js — the salary payment schedule Finance takes to the bank.
 *
 * One clean document per month: who is to be paid, into which bank
 * account, and how much, with the Principal's signature. It is drawn
 * only from payroll records the Principal has approved, and from the bank
 * account recorded on each at the moment of approval (bankSnapshot).
 * Local transfers come first as a table; SWIFT transfers follow, one
 * block per person, because they carry more detail.
 */
const PDFDocument = require('pdfkit')
const fs = require('fs')
const path = require('path')

const ASSETS = path.join(__dirname, '..', 'assets')
const read = (f) => { try { return fs.readFileSync(path.join(ASSETS, f)) } catch { return null } }

const INK = '#1A1A1A', GREY = '#6B6B6B', LINE = '#D9D2C3', BONE = '#FBF8F1', GREEN = '#065F46', GOLD = '#C9A030'
const amount = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''

/**
 * @param {Object} o
 * @param {String} o.periodLabel   "December 2026"
 * @param {String} o.reference     "SM-SAL-2026-12"
 * @param {Array}  o.records       approved payroll records, each with bankSnapshot
 * @param {String} o.approvedByName, o.approvedByTitle
 * @param {Date}   o.approvedAt
 * @returns {Promise<Buffer>}
 */
function buildBankSchedulePdfBuffer(o) {
  const logo = read('logo-report.png') || read('logo.jpg')
  const signature = read('signature-principal.png')
  const local = o.records.filter(r => (r.bankSnapshot || {}).transferType !== 'swift')
  const swift = o.records.filter(r => (r.bankSnapshot || {}).transferType === 'swift')

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, bufferPages: true, info: { Title: `Salary payment schedule ${o.periodLabel}`, Author: 'Smartious Edtech' } })
    const chunks = []
    doc.on('data', c => chunks.push(Buffer.from(c)))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const PW = doc.page.width, PH = doc.page.height, M = 42, W = PW - M * 2, BOTTOM = PH - 54
    let y = 0

    const header = (first) => {
      doc.rect(0, 0, PW, 6).fill(GREEN)
      y = 24
      if (logo) { try { doc.image(logo, M, y, { width: first ? 150 : 110 }) } catch { /* no logo */ } }
      doc.font('Helvetica-Bold').fontSize(first ? 19 : 13).fillColor(GREEN).text('SALARY PAYMENT SCHEDULE', M, y + 2, { width: W, align: 'right' })
      doc.font('Helvetica').fontSize(9.5).fillColor(GREY).text(`${o.periodLabel}   ·   Reference ${o.reference}`, M, y + (first ? 26 : 19), { width: W, align: 'right' })
      y += first ? 62 : 44
      doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.8).strokeColor(GOLD).stroke()
      y += 14
    }
    const need = (h) => { if (y + h > BOTTOM) { doc.addPage(); header(false) } }

    header(true)
    doc.font('Helvetica').fontSize(9.5).fillColor(INK)
      .text(`From: Smartious Edtech, Diamond Plaza, Parklands, Nairobi.   Date: ${fmtDate(o.preparedAt || new Date())}`, M, y, { width: W })
    y = doc.y + 4
    doc.text(`Please pay the salaries below for ${o.periodLabel} to the accounts shown. ${o.records.length} payment${o.records.length === 1 ? '' : 's'} in total.`, M, y, { width: W })
    y = doc.y + 14

    const sectionTitle = (t) => {
      need(40)
      doc.font('Helvetica-Bold').fontSize(10).fillColor(GREEN).text(t.toUpperCase(), M, y, { characterSpacing: 0.8 })
      y = doc.y + 6
    }

    // ── Local bank transfers: a table per currency ────────────────────
    const cols = [
      { h: 'No.', w: 28 }, { h: 'Name on account', w: 170 }, { h: 'Bank', w: 146 }, { h: 'Branch', w: 120 },
      { h: 'Account number', w: 130 }, { h: 'Bank code', w: 74 }, { h: 'Amount', w: W - 668, right: true },
    ]
    const drawHead = () => {
      doc.rect(M, y, W, 20).fill(GREEN)
      let x = M
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF')
      for (const c of cols) { doc.text(c.h.toUpperCase(), x + 6, y + 6.5, { width: c.w - 12, align: c.right ? 'right' : 'left', characterSpacing: 0.4, lineBreak: false }); x += c.w }
      y += 20
    }
    const byCurrency = (list) => { const m = new Map(); for (const r of list) { const k = r.currency || 'KES'; if (!m.has(k)) m.set(k, []); m.get(k).push(r) } return [...m.entries()] }

    for (const [cur, rows] of byCurrency(local)) {
      sectionTitle(`Local bank transfers, ${cur}`)
      need(44); drawHead()
      rows.forEach((r, i) => {
        const b = r.bankSnapshot || {}
        const cells = [String(i + 1), b.accountName || r.teacherName, b.bankName || '', b.branch || '', b.accountNumber || '', b.bankCode || '', amount(r.netPay)]
        doc.font('Helvetica').fontSize(9)
        const h = Math.max(20, ...cells.map((t, k) => doc.heightOfString(String(t), { width: cols[k].w - 12 }) + 10))
        if (y + h > BOTTOM) { doc.addPage(); header(false); drawHead() }
        if (i % 2 === 1) doc.rect(M, y, W, h).fill(BONE)
        let x = M
        cells.forEach((t, k) => {
          doc.font(k === 6 || k === 4 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(INK)
            .text(String(t), x + 6, y + 5.5, { width: cols[k].w - 12, align: cols[k].right ? 'right' : 'left' })
          x += cols[k].w
        })
        y += h
        doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.4).strokeColor(LINE).stroke()
      })
      need(26)
      doc.rect(M, y, W, 24).fill(BONE)
      doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(`Total ${cur}, ${rows.length} payment${rows.length === 1 ? '' : 's'}`, M + 6, y + 7, { width: W - 160, lineBreak: false })
      doc.text(`${cur} ${amount(rows.reduce((s, r) => s + Number(r.netPay || 0), 0))}`, M, y + 7, { width: W - 6, align: 'right' })
      y += 38
    }

    // ── International transfers: one block per person ─────────────────
    if (swift.length) {
      sectionTitle('International transfers (SWIFT)')
      const half = (W - 16) / 2
      swift.forEach((r, i) => {
        const b = r.bankSnapshot || {}
        const left = [['Beneficiary', b.accountName || r.teacherName], ['Beneficiary address', b.beneficiaryAddress], ['IBAN', b.iban], ['Account number', b.accountNumber], ['Account currency', b.accountCurrency]]
        const right = [['Bank', b.bankName], ['SWIFT / BIC', b.swiftCode], ['Bank address', [b.bankAddress, b.bankCountry].filter(Boolean).join(', ')], ['Routing / sort code', b.routingNumber], ['Intermediary bank', b.intermediaryBank]]
        const rowsOf = (list) => list.filter(([, v]) => v)
        const hOf = (list) => rowsOf(list).reduce((s, [, v]) => { doc.font('Helvetica-Bold').fontSize(9); return s + doc.heightOfString(String(v), { width: half - 120 }) + 5 }, 0)
        const h = 30 + Math.max(hOf(left), hOf(right)) + 8
        need(h + 8)
        doc.roundedRect(M, y, W, h, 4).lineWidth(0.8).strokeColor(LINE).stroke()
        doc.rect(M, y, W, 24).fill(BONE)
        doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(`${i + 1}.  ${r.teacherName}`, M + 10, y + 7, { width: W - 220, lineBreak: false })
        doc.fillColor(GREEN).text(`${r.currency || 'USD'} ${amount(r.netPay)}`, M, y + 7, { width: W - 10, align: 'right' })
        const draw = (list, x) => {
          let yy = y + 31
          for (const [k, v] of rowsOf(list)) {
            doc.font('Helvetica').fontSize(8).fillColor(GREY).text(k.toUpperCase(), x, yy + 1, { width: 108, characterSpacing: 0.3, lineBreak: false })
            doc.font('Helvetica-Bold').fontSize(9).fillColor(INK).text(String(v), x + 112, yy, { width: half - 120 })
            yy = doc.y + 5
          }
        }
        draw(left, M + 10); draw(right, M + 10 + half + 16)
        y += h + 8
      })
      for (const [cur, rows] of byCurrency(swift)) {
        need(26)
        doc.rect(M, y, W, 24).fill(BONE)
        doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(`Total ${cur} by SWIFT, ${rows.length} payment${rows.length === 1 ? '' : 's'}`, M + 6, y + 7, { width: W - 160, lineBreak: false })
        doc.text(`${cur} ${amount(rows.reduce((s, r) => s + Number(r.netPay || 0), 0))}`, M, y + 7, { width: W - 6, align: 'right' })
        y += 30
      }
      y += 8
    }

    // ── Authorisation ─────────────────────────────────────────────────
    need(92)
    y += 2
    doc.font('Helvetica-Bold').fontSize(8).fillColor(GREY).text('AUTHORISED BY', M, y, { characterSpacing: 1 })
    const sy = y + 52
    if (signature) { try { doc.image(signature, M + 2, sy - 44, { width: 118 }) } catch { /* no signature */ } }
    doc.moveTo(M, sy).lineTo(M + 210, sy).lineWidth(0.8).strokeColor(INK).stroke()
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(o.approvedByName || 'Alfred Ouko', M, sy + 5, { lineBreak: false })
    doc.font('Helvetica').fontSize(9).fillColor(GREY).text(o.approvedByTitle || 'Founder & Principal, Smartious Edtech', M, sy + 18, { lineBreak: false })
    doc.text(`Approved on ${fmtDate(o.approvedAt)}`, M, sy + 30, { lineBreak: false })

    // Page numbers
    const range = doc.bufferedPageRange()
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i)
      doc.font('Helvetica').fontSize(8).fillColor(GREY)
        .text(`Smartious Edtech   ·   Salary payment schedule, ${o.periodLabel}   ·   Confidential`, M, PH - 34, { width: W - 80, lineBreak: false })
      doc.text(`Page ${i + 1} of ${range.count}`, M, PH - 34, { width: W, align: 'right', lineBreak: false })
      doc.rect(0, PH - 8, PW, 8).fill(GREEN)
    }
    doc.end()
  })
}

module.exports = { buildBankSchedulePdfBuffer }
