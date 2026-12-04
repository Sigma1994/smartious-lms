const test = require('node:test')
const assert = require('node:assert')
const Module = require('node:module')
const http = require('node:http')

process.env.PAYSTACK_SECRET_KEY = 'sk_test_sample'
process.env.JWT_SECRET = 'a-test-secret'

const L = require('../src/lib/invoicePayLink')

const ID = '64b000000000000000000001'
const usd = { _id: ID, invoiceNo: 'SM-INV-2026-1204-01', currency: 'USD', totalDue: 423, paidAmount: 0, status: 'sent', billedToName: 'A Parent', billedToEmail: 'parent@example.com', studentName: 'A Student' }
const RATES = { KES: 129.25, UGX: 3700 }

test('the link names the invoice and cannot be forged or moved to another invoice', () => {
  const token = L.tokenFor(usd)
  assert.strictEqual(L.readToken(token), ID)
  assert.strictEqual(L.readToken(ID + '.' + '0'.repeat(32)), null)
  assert.strictEqual(L.readToken('64b000000000000000000002.' + token.split('.')[1]), null)
  assert.strictEqual(L.readToken('nonsense'), null)
  assert.match(L.payUrlFor(usd), /^https:\/\/smartioushomeschool\.com\/api\/paystack\/pay\/64b0/)
})

test('a paid or cancelled invoice has no card option', () => {
  assert.strictEqual(L.payUrlFor({ ...usd, status: 'paid' }), '')
  assert.strictEqual(L.payUrlFor({ ...usd, status: 'cancelled' }), '')
  assert.strictEqual(L.payUrlFor({ ...usd, paidAmount: 423 }), '')
  assert.strictEqual(L.payButtonHTML({ ...usd, status: 'paid' }), '')
})

test('an invoice in another currency is charged in shillings, rounded up', () => {
  // 423 x 129.25 = 54,672.75, grossed up for the 3.8% international card fee.
  const q = L.quoteFor(usd, RATES)
  assert.deepStrictEqual({ charge: q.charge, cur: q.chargeCurrency, converted: q.converted, feePct: q.feePct, mid: q.midRate }, { charge: 56833, cur: 'KES', converted: true, feePct: 3.8, mid: 129.25 })
  // After Paystack takes its 3.8%, the school is left with the invoice amount.
  assert.ok(q.charge * (1 - 0.038) >= 54672.75 && q.charge * (1 - 0.038) < 54672.75 + 1)
  // The rate the payer is shown has the fee inside it.
  assert.strictEqual(q.rate, Math.round((56833 / 423) * 10000) / 10000)
  // Only the balance is charged after a part payment.
  assert.strictEqual(L.quoteFor({ ...usd, paidAmount: 223 }, RATES).charge, Math.ceil(200 * 129.25 / 0.962))
  // Through the dollar for other currencies.
  assert.strictEqual(L.quoteFor({ ...usd, currency: 'UGX', totalDue: 2900000 }, RATES).charge, Math.ceil(2900000 * 129.25 / 3700 / 0.962))
  // A shilling invoice carries the 2.9% local card fee and no conversion.
  const k = L.quoteFor({ ...usd, currency: 'KES', totalDue: 132000 }, {})
  assert.deepStrictEqual({ charge: k.charge, converted: k.converted, feePct: k.feePct, fee: k.fee }, { charge: 135943, converted: false, feePct: 2.9, fee: 3943 })
  // The fee can be switched off.
  process.env.PAYSTACK_FEE_PCT_INTL = '0'
  assert.strictEqual(L.quoteFor(usd, RATES).charge, 54673)
  delete process.env.PAYSTACK_FEE_PCT_INTL
  // No rate, no quote: the payer is never charged a guess.
  assert.strictEqual(L.quoteFor(usd, {}), null)
  assert.strictEqual(L.quoteFor({ ...usd, currency: 'UGX' }, { KES: 129.25 }), null)
})

test('the email button says when the charge is in shillings', () => {
  assert.match(L.payButtonHTML(usd), /Pay USD 423\.00 online/)
  assert.match(L.payButtonHTML(usd), /Kenya shillings at the day’s rate, which includes the card processing fee/)
  assert.match(L.payButtonHTML({ ...usd, currency: 'KES', totalDue: 132000 }), /A card processing fee is added/)
})

// ── The pay page and the checkout it starts ──────────────────────────
let invoice = usd, created = [], recent = null, paid = [], updates = []
const realLoad = Module._load
Module._load = function (req, ...rest) {
  if (/(^|\/)PaystackRequest$/.test(req)) return {
    findOne: () => ({ sort: () => ({ lean: async () => recent }) }),
    create: async (d) => { created.push(d); return d },
    updateOne: async () => ({}),
  }
  if (/(^|\/)Invoice$/.test(req)) return {
    findById: () => ({ lean: async () => invoice, then: (ok) => ok(invoice) }),
    updateOne: async (q, u) => { updates.push(u); return {} },
  }
  if (/(^|\/)issueInvoice$/.test(req)) return { getTransporter: () => null }
  if (/(^|\/)middleware\/auth$/.test(req)) return { auth: (q, r, n) => n(), requireRole: () => (q, r, n) => n() }
  if (/(^|\/)markInvoicePaid$/.test(req)) return { markInvoicePaid: async (id, o) => { paid.push(o); return { changed: true } } }
  if (/(^|\/)(paystackReceipt|invoicePdf)$/.test(req)) return { sendPaystackReceipt: async () => ({}), receiptFor: async () => ({}) }
  if (/(^|\/)fx$/.test(req)) return { getRates: async () => RATES }
  return realLoad.call(this, req, ...rest)
}
const router = require('../src/routes/paystack')
const { settleLinkedInvoice } = router._test
Module._load = realLoad

async function withServer(run) {
  const app = require('express')()
  app.use('/api/paystack', router)
  const server = http.createServer(app)
  await new Promise(r => server.listen(0, r))
  const base = 'http://127.0.0.1:' + server.address().port
  try { await run(base) } finally { await new Promise(r => server.close(r)) }
}
const get = (url) => new Promise((ok, no) => http.get(url, res => { let b = ''; res.on('data', c => b += c); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: b })) }).on('error', no))

test('opening the link shows the shilling amount and asks nothing of Paystack', async () => {
  invoice = usd; created = []
  const realFetch = global.fetch; let calls = 0; global.fetch = async () => { calls++; return { json: async () => ({}) } }
  try {
    await withServer(async base => {
      const r = await get(base + '/api/paystack/pay/' + L.tokenFor(usd))
      assert.strictEqual(r.status, 200)
      assert.match(r.body, /Pay invoice SM-INV-2026-1204-01/)
      assert.match(r.body, /USD 423\.00/)
      assert.match(r.body, /KES 56,833/)
      assert.match(r.body, /USD 1 = KES 134\.357/)
      assert.match(r.body, /rate includes the card processing fee/)
      assert.strictEqual(calls, 0)
      assert.strictEqual(created.length, 0)
      const bad = await get(base + '/api/paystack/pay/' + ID + '.' + 'f'.repeat(32))
      assert.strictEqual(bad.status, 404)
    })
  } finally { global.fetch = realFetch }
})

test('continuing creates a shilling checkout that remembers the invoice amount', async () => {
  invoice = usd; created = []; recent = null
  const realFetch = global.fetch; let sent = null
  global.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return { json: async () => ({ status: true, data: { authorization_url: 'https://checkout.paystack.com/abc123' } }) } }
  try {
    await withServer(async base => {
      const r = await get(base + '/api/paystack/pay/' + L.tokenFor(usd) + '?go=1')
      assert.strictEqual(r.status, 302)
      assert.strictEqual(r.headers.location, 'https://checkout.paystack.com/abc123')
      assert.strictEqual(sent.currency, 'KES')
      assert.strictEqual(sent.amount, 5683300)
      assert.match(sent.callback_url, /\/api\/paystack\/return$/)
      assert.strictEqual(sent.email, 'parent@example.com')
      assert.strictEqual(created.length, 1)
      assert.deepStrictEqual(
        { c: created[0].currency, a: created[0].amount, ic: created[0].invoiceCurrency, ia: created[0].invoiceAmount, fx: created[0].fxRate, auto: created[0].auto },
        { c: 'KES', a: 56833, ic: 'USD', ia: 423, fx: 134.357, auto: true })
      // Coming back within a few hours reuses the same checkout.
      recent = { authorizationUrl: 'https://checkout.paystack.com/abc123' }; created = []
      const again = await get(base + '/api/paystack/pay/' + L.tokenFor(usd) + '?go=1')
      assert.strictEqual(again.headers.location, 'https://checkout.paystack.com/abc123')
      assert.strictEqual(created.length, 0)
    })
  } finally { global.fetch = realFetch; recent = null }
})

test('a paid invoice says so instead of taking money twice', async () => {
  invoice = { ...usd, status: 'paid', paidAmount: 423 }
  await withServer(async base => {
    const r = await get(base + '/api/paystack/pay/' + L.tokenFor(usd) + '?go=1')
    assert.strictEqual(r.status, 200)
    assert.match(r.body, /already paid/)
  })
})

test('shillings received for a dollar invoice settle it in dollars', async () => {
  invoice = usd; paid = []; updates = []
  const doc = { invoiceId: ID, reference: 'SMT-X-1', amount: 56833, currency: 'KES', invoiceCurrency: 'USD', invoiceAmount: 423, fxRate: 134.357 }
  assert.strictEqual(await settleLinkedInvoice(doc, { amount: 5683300, currency: 'KES' }), 'marked_paid')
  assert.strictEqual(paid[0].paidAmount, 423)
  assert.match(paid[0].note, /KES 56833 = USD 423 at 134\.357 KES per USD, processing fee included/)
  // Half the shillings is half the invoice, left open for review.
  paid = []
  assert.strictEqual(await settleLinkedInvoice(doc, { amount: 2841650, currency: 'KES' }), 'partial')
  assert.strictEqual(updates.at(-1).$inc.paidAmount, 211.5)
  // A shilling invoice: the fee paid on top never counts towards the invoice.
  invoice = { ...usd, currency: 'KES', totalDue: 132000 }; paid = []
  assert.strictEqual(await settleLinkedInvoice({ invoiceId: ID, reference: 'SMT-X-3', amount: 135943, currency: 'KES', invoiceCurrency: 'KES', invoiceAmount: 132000, fxRate: 1.0299 }, { amount: 13594300, currency: 'KES' }), 'marked_paid')
  assert.strictEqual(paid[0].paidAmount, 132000)
  invoice = usd
  // Without a recorded conversion a currency difference is still flagged, never guessed.
  assert.strictEqual(await settleLinkedInvoice({ invoiceId: ID, reference: 'SMT-X-2', amount: 54673, currency: 'KES' }, { amount: 5467300, currency: 'KES' }), 'currency_mismatch')
})

test('a reminder carries all three ways to pay, in the email and its plain text', () => {
  const R = require('../src/lib/invoiceReminders')
  const inv = { ...usd, dueDate: new Date('2026-12-01'), status: 'overdue' }
  const html = R.buildReminderHTML(inv, 'overdue'), text = R.buildReminderText(inv, 'overdue')
  for (const part of [/M-PESA/i, /BANK TRANSFER/i, /CARD OR MOBILE MONEY/, /api\/paystack\/pay\/64b0/, /attached/]) assert.match(html, part)
  for (const part of [/M-Pesa/, /Bank transfer/, /PAYING ONLINE/, /api\/paystack\/pay\/64b0/, /Kenya shillings/]) assert.match(text, part)
  // The online option comes first.
  assert.ok(text.indexOf('PAYING ONLINE') < text.indexOf('PAYING FROM KENYA'))
  assert.ok(html.indexOf('CARD OR MOBILE MONEY') < html.search(/M-PESA/i))
  // A paid invoice is never reminded with a pay link.
  assert.doesNotMatch(R.buildReminderText({ ...inv, status: 'paid', paidAmount: 423 }, 'due'), /PAYING ONLINE/)
})
