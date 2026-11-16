/**
 * routes/downloads.js — gated document downloads. Mounted at /api/downloads.
 *
 * The brochures on the website (student handbook, fee guide, company
 * portfolio) are no longer plain public files. A visitor gives a name
 * and an email address, types the six digit code we send to that
 * address, and only then gets the file. That gives the school a record
 * of who took which document, with an address that is known to be real.
 *
 * Public:
 *   GET  /docs                 the documents on offer
 *   POST /request              { doc, name, email, phone?, country?, consent }  → emails a code
 *   POST /verify               { doc, email, code }    → { url, pass }
 *   POST /again                { doc, pass }           → { url }   (same browser, already verified)
 *   GET  /file?t=              the PDF itself, behind a link that lasts ten minutes
 *
 * Staff (admin, sales):
 *   GET  /                     ?q= &doc= &page=        → who downloaded what
 *   GET  /export.csv           same filters
 *
 * Marketing: the form has an unticked box, "Email me news and offers".
 * Only addresses that tick it become a CRM enquiry (models/Inquiry.js),
 * which is where lead campaigns (routes/leads.js) find their audience.
 * Everyone else is recorded here as a download and is not emailed.
 */
const express = require('express')
const crypto = require('crypto')
const path = require('path')
const fs = require('fs')
const rateLimit = require('express-rate-limit')
const { auth, requireRole } = require('../middleware/auth')
const { followHTML, followText } = require('../lib/socials')

const router = express.Router()
const STAFF = requireRole('admin', 'sales')
const Download = () => require('../models/DocumentDownload')

// Add a document here (and its PDF in backend/src/assets/downloads) to gate it.
const DIR = path.join(__dirname, '..', 'assets', 'downloads')
const DOCS = {
  'student-handbook': { title: 'Student Handbook 2027',      file: 'student-handbook-2027.pdf',  saveAs: 'Smartious-Student-Handbook-2027.pdf' },
  'fee-structure':    { title: 'Fee Structure 2027',         file: 'fee-structure-2027.pdf',     saveAs: 'Smartious-Fee-Structure-2027.pdf' },
  'fee-guide':        { title: 'Fee Guide 2026 to 2027',     file: 'fee-guide-2026-27.pdf',      saveAs: 'Smartious-Fee-Guide-2026-27.pdf' },
  'portfolio':        { title: 'Company Portfolio 2026',     file: 'company-portfolio-2026.pdf', saveAs: 'Smartious-Company-Portfolio-2026.pdf' },
}

const CODE_TTL_MS   = 15 * 60 * 1000          // a code works for 15 minutes
const RESEND_GAP_MS = 60 * 1000               // one code a minute per address
const MAX_ATTEMPTS  = 5                       // wrong guesses before a new code is needed
const LINK_TTL_MS   = 10 * 60 * 1000          // the file link
const PASS_TTL_MS   = 180 * 24 * 3600 * 1000  // "this browser is verified"

const ok   = (res, data, message) => res.json({ success: true, data, message })
const fail = (res, code, message) => res.status(code).json({ success: false, message })
const norm = (e) => String(e || '').trim().toLowerCase()
const str  = (v, max) => String(v == null ? '' : v).trim().slice(0, max)
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 160
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))
const SECRET = () => process.env.JWT_SECRET || 'smartious-dev'
const hmac = (s) => crypto.createHmac('sha256', SECRET()).update(s).digest('hex')
const apiBase = (req) => (process.env.API_PUBLIC_URL || ((/localhost|127\.0\.0\.1/.test(req.get('host')) ? req.protocol : 'https') + '://' + req.get('host'))).replace(/\/$/, '')

// Signed, expiring tokens: base64url(payload).signature
function sign(kind, payload, ttl) {
  const body = Buffer.from(JSON.stringify({ ...payload, k: kind, x: Date.now() + ttl })).toString('base64url')
  return body + '.' + hmac(kind + ':' + body).slice(0, 40)
}
function unsign(kind, token) {
  const [body, sig] = String(token || '').split('.')
  if (!body || !sig) return null
  const want = hmac(kind + ':' + body).slice(0, 40)
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    return p.k === kind && p.x > Date.now() ? p : null
  } catch { return null }
}
const codeHash = (email, code) => hmac('dlcode:' + email + ':' + code)
const fileUrl = (req, doc, email) => `${apiBase(req)}/api/downloads/file?t=${sign('file', { d: doc, e: email }, LINK_TTL_MS)}`

async function logDownload(req, email, doc) {
  const now = new Date()
  await Download().updateOne({ email }, {
    $push: { downloads: { $each: [{ doc, at: now, ip: req.ip || '' }], $slice: -200 } },
    $set: { lastDownloadAt: now },
  })
}

// A consenting address becomes (or updates) a CRM enquiry, so it shows on
// the Leads page and can be included in campaigns.
async function toCrm(lead, doc) {
  const Inquiry = require('../models/Inquiry')
  const summary = `Downloaded the ${DOCS[doc].title} from the website. Email verified. Agreed to marketing emails.`
  const existing = await Inquiry.findOne({ parentEmail: lead.email })
  if (existing) {
    existing.notes.push({ type: 'other', summary })
    if (!existing.parentPhone && lead.phone) existing.parentPhone = lead.phone
    await existing.save()
    return
  }
  await Inquiry.create({
    parentName: lead.name || lead.email, parentEmail: lead.email, parentPhone: lead.phone || undefined,
    country: lead.country || undefined, source: 'website', campaignTag: 'download:' + doc, status: 'new',
    notes: [{ type: 'other', summary }],
  })
}

const requestLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 12, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this connection. Please try again in an hour.' } })
const verifyLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again in a few minutes.' } })

// ── Public ────────────────────────────────────────────────

router.get('/docs', (req, res) => ok(res, { docs: Object.entries(DOCS).map(([key, d]) => ({ key, title: d.title })) }))

router.post('/request', requestLimit, async (req, res) => {
  try {
    const b = req.body || {}
    const doc = str(b.doc, 40)
    if (!DOCS[doc]) return fail(res, 400, 'That document is not available.')
    const email = norm(b.email)
    const name = str(b.name, 120)
    if (name.length < 2) return fail(res, 400, 'Please enter your name.')
    if (!isEmail(email)) return fail(res, 400, 'Please enter a valid email address.')

    const D = Download()
    const existing = await D.findOne({ email }).select('codeSentAt').lean()
    if (existing?.codeSentAt && Date.now() - new Date(existing.codeSentAt).getTime() < RESEND_GAP_MS) {
      return fail(res, 429, 'We sent a code to that address a moment ago. Please check your inbox, or wait a minute and try again.')
    }

    const t = require('../lib/issueInvoice').getTransporter()
    if (!t) return fail(res, 503, 'Email is not available right now. Please try again later.')

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
    const consent = b.consent === true
    const set = {
      name, codeHash: codeHash(email, code), codeExpires: new Date(Date.now() + CODE_TTL_MS), codeSentAt: new Date(), attempts: 0,
    }
    const phone = str(b.phone, 40), country = str(b.country, 60)
    if (phone) set.phone = phone
    if (country) set.country = country
    // Consent is only ever switched on here. Leaving the box unticked on a
    // later visit does not withdraw it; the unsubscribe link does that.
    if (consent) { set.consent = true; set.consentAt = new Date() }
    await D.updateOne({ email }, { $set: set, $setOnInsert: { email } }, { upsert: true })

    await t.sendMail({
      from: process.env.EMAIL_FROM || 'Smartious <hello@smartioushomeschool.com>',
      to: email,
      subject: `${code} is your Smartious download code`,
      text: `Hello ${name},\n\nYour code for the ${DOCS[doc].title} is ${code}.\n\nIt works for 15 minutes. If you did not ask for this, you can ignore this email.\n\nSmartious Homeschool\n\n${followText().join('\n')}`,
      html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#2c2c2c;line-height:1.65">
<h2 style="color:#7D1025;margin:0 0 12px">Your download code</h2>
<p>Hello ${esc(name)}, here is your code for the <strong>${esc(DOCS[doc].title)}</strong>.</p>
<p style="font-size:30px;font-weight:700;letter-spacing:6px;color:#7D1025;margin:18px 0">${code}</p>
<p>Type it on the Smartious website to start your download. It works for 15 minutes.</p>
<p style="font-size:12px;color:#777">If you did not ask for this, you can ignore this email.</p>
${followHTML({ margin: '18px 0 0' })}
</div>`,
    })
    return ok(res, { sent: true }, 'We have emailed you a six digit code.')
  } catch (e) {
    console.error('[downloads] request failed:', e.message)
    return fail(res, 500, 'We could not send the code. Please try again.')
  }
})

router.post('/verify', verifyLimit, async (req, res) => {
  try {
    const b = req.body || {}
    const doc = str(b.doc, 40)
    if (!DOCS[doc]) return fail(res, 400, 'That document is not available.')
    const email = norm(b.email)
    const code = String(b.code || '').replace(/\D/g, '').slice(0, 6)
    if (!isEmail(email) || code.length !== 6) return fail(res, 400, 'Enter the six digit code from the email.')

    const D = Download()
    const lead = await D.findOne({ email })
    if (!lead || !lead.codeHash || !lead.codeExpires || lead.codeExpires < new Date()) return fail(res, 400, 'That code has expired. Please request a new one.')
    if (lead.attempts >= MAX_ATTEMPTS) return fail(res, 429, 'Too many wrong codes. Please request a new one.')

    const want = Buffer.from(lead.codeHash), got = Buffer.from(codeHash(email, code))
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) {
      await D.updateOne({ email }, { $inc: { attempts: 1 } })
      return fail(res, 400, 'That code is not right. Please check the email and try again.')
    }

    lead.codeHash = ''; lead.codeExpires = null; lead.attempts = 0
    if (!lead.verifiedAt) lead.verifiedAt = new Date()
    await lead.save()
    await logDownload(req, email, doc)
    if (lead.consent) toCrm(lead, doc).catch(e => console.error('[downloads] CRM copy failed:', e.message))

    return ok(res, { url: fileUrl(req, doc, email), pass: sign('pass', { e: email }, PASS_TTL_MS), title: DOCS[doc].title }, 'Verified.')
  } catch (e) {
    console.error('[downloads] verify failed:', e.message)
    return fail(res, 500, 'We could not check the code. Please try again.')
  }
})

// A browser that has already verified an address skips the code next time.
router.post('/again', verifyLimit, async (req, res) => {
  try {
    const b = req.body || {}
    const doc = str(b.doc, 40)
    if (!DOCS[doc]) return fail(res, 400, 'That document is not available.')
    const p = unsign('pass', b.pass)
    if (!p) return fail(res, 401, 'Please verify your email again.')
    const lead = await Download().findOne({ email: p.e, verifiedAt: { $ne: null } }).select('email').lean()
    if (!lead) return fail(res, 401, 'Please verify your email again.')
    await logDownload(req, lead.email, doc)
    return ok(res, { url: fileUrl(req, doc, lead.email), title: DOCS[doc].title })
  } catch (e) {
    console.error('[downloads] again failed:', e.message)
    return fail(res, 500, 'Something went wrong. Please try again.')
  }
})

router.get('/file', (req, res) => {
  const p = unsign('file', req.query.t)
  if (!p || !DOCS[p.d]) return res.status(403).type('text/plain').send('This download link has expired. Please request the document again on smartioushomeschool.com.')
  const full = path.join(DIR, DOCS[p.d].file)
  if (!fs.existsSync(full)) return res.status(404).type('text/plain').send('This document is not available right now.')
  res.set('Cache-Control', 'private, no-store')
  res.set('X-Robots-Tag', 'noindex')
  return res.download(full, DOCS[p.d].saveAs)
})

// ── Staff ─────────────────────────────────────────────────

function staffFilter(q = {}) {
  const f = { verifiedAt: { $ne: null } }
  const doc = str(q.doc, 40)
  if (DOCS[doc]) f['downloads.doc'] = doc
  const text = str(q.q, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (text) f.$or = [{ email: new RegExp(text, 'i') }, { name: new RegExp(text, 'i') }]
  if (q.consent === 'yes') f.consent = true
  if (q.consent === 'no') f.consent = { $ne: true }
  return f
}
const shape = (d) => ({
  id: String(d._id), name: d.name || '', email: d.email, phone: d.phone || '', country: d.country || '',
  consent: !!d.consent, verifiedAt: d.verifiedAt, lastDownloadAt: d.lastDownloadAt,
  docs: [...new Set((d.downloads || []).map(x => x.doc))].map(k => DOCS[k]?.title || k),
  count: (d.downloads || []).length,
})

router.get('/', auth, STAFF, async (req, res) => {
  try {
    const f = staffFilter(req.query)
    const page = Math.max(1, parseInt(req.query.page, 10) || 1), size = 50
    const D = Download()
    // The three tiles count across the current document and search, whatever the marketing filter.
    const base = staffFilter({ ...req.query, consent: 'all' })
    const [rows, total, all, consent] = await Promise.all([
      D.find(f).sort({ lastDownloadAt: -1 }).skip((page - 1) * size).limit(size).lean(),
      D.countDocuments(f),
      D.countDocuments(base),
      D.countDocuments({ ...base, consent: true }),
    ])
    return ok(res, { items: rows.map(shape), total, page, pages: Math.ceil(total / size) || 1, counts: { all, consent, noConsent: all - consent }, docs: Object.entries(DOCS).map(([key, d]) => ({ key, title: d.title })) })
  } catch (e) { return fail(res, 500, 'Could not load downloads.') }
})

router.get('/export.csv', auth, STAFF, async (req, res) => {
  try {
    const rows = (await Download().find(staffFilter(req.query)).sort({ lastDownloadAt: -1 }).limit(5000).lean()).map(shape)
    const cell = (v) => { const s = String(v == null ? '' : v); return /^[=+\-@]/.test(s) ? `"'${s.replace(/"/g, '""')}"` : `"${s.replace(/"/g, '""')}"` }
    const day = (d) => d ? new Date(d).toISOString().slice(0, 10) : ''
    const lines = [['Name', 'Email', 'Phone', 'Country', 'Agreed to marketing', 'Documents', 'Downloads', 'Verified', 'Last download'].map(cell).join(',')]
    for (const r of rows) lines.push([r.name, r.email, r.phone, r.country, r.consent ? 'Yes' : 'No', r.docs.join('; '), r.count, day(r.verifiedAt), day(r.lastDownloadAt)].map(cell).join(','))
    res.set('Content-Type', 'text/csv; charset=utf-8')
    res.set('Content-Disposition', 'attachment; filename="smartious-document-downloads.csv"')
    return res.send('﻿' + lines.join('\r\n'))
  } catch (e) { return fail(res, 500, 'Could not export downloads.') }
})

module.exports = router
module.exports._test = { sign, unsign, DOCS }
