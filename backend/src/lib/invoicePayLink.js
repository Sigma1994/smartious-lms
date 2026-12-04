/**
 * lib/invoicePayLink.js — the "Pay by card" link every invoice carries.
 *
 * The link is the school's own address, not a Paystack one. It names the
 * invoice and carries a signature, so it needs no sign-in and cannot be
 * guessed or pointed at another invoice. When the payer opens it, the
 * server asks Paystack for a checkout for whatever is still owed at that
 * moment and sends the payer there (routes/paystack.js, GET /pay/:token).
 *
 * That is why the link never goes stale: it works after a part payment,
 * after the invoice has been reminded, and months after it was first sent.
 * A paid or cancelled invoice gets no card option.
 *
 * The school's Paystack account charges Kenya shillings only. An invoice
 * in any other currency is converted to shillings at the day's rate when
 * the payer opens the link (quoteFor), and the payment is credited to the
 * invoice in the invoice's own currency.
 */
const crypto = require('crypto')

// The one currency the Paystack account can charge.
const CHARGE_CURRENCY = String(process.env.PAYSTACK_CHARGE_CURRENCY || 'KES').toUpperCase()

// Paystack's fee is passed on to the payer, so the school receives the
// invoice amount in full. Paystack Kenya charges 2.9% on local cards and
// 3.8% on international cards (1.5% on M-Pesa). The method is not known
// before the payer chooses it, so a shilling invoice carries the local
// card rate and an invoice in any other currency, which is nearly always
// paid from abroad, carries the international one. Set either to 0 to
// absorb the fee again.
const pct = (v, d) => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 && n < 50 ? n : d }
const feePctLocal = () => pct(process.env.PAYSTACK_FEE_PCT_LOCAL, 2.9)
const feePctIntl  = () => pct(process.env.PAYSTACK_FEE_PCT_INTL, 3.8)

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100
const balanceOf = (inv) => Math.max(0, Number(inv?.totalDue || 0) - Number(inv?.paidAmount || 0))

const secret = () => process.env.PAY_LINK_SECRET || process.env.JWT_SECRET || ''
const site = () => String(process.env.PUBLIC_SITE_URL || 'https://smartioushomeschool.com').replace(/\/$/, '')

const sign = (id) => crypto.createHmac('sha256', secret()).update('invoice-pay:' + id).digest('hex').slice(0, 32)

function tokenFor(inv) { const id = String(inv?._id || inv || ''); return id + '.' + sign(id) }

/** The invoice id inside a link token, or null when the signature is wrong. */
function readToken(token) {
  const [id, sig] = String(token || '').split('.')
  if (!secret() || !/^[a-f0-9]{24}$/i.test(id || '') || !sig) return null
  const good = Buffer.from(sign(id)), got = Buffer.from(sig)
  return good.length === got.length && crypto.timingSafeEqual(good, got) ? id : null
}

/** Why this invoice cannot be paid by card, or '' when it can. */
function cardBlock(inv) {
  if (!inv) return 'missing'
  if (!process.env.PAYSTACK_SECRET_KEY || !secret()) return 'not_configured'
  if (inv.status === 'paid') return 'paid'
  if (inv.status === 'cancelled') return 'cancelled'
  if (round2(balanceOf(inv)) <= 0) return 'paid'
  return ''
}

/**
 * What the payer is charged for an invoice's balance, in shillings.
 * `rates` are units of each currency for one US dollar (routes/fx.js).
 *
 * The charge is grossed up so that, after Paystack takes its fee, the
 * school is left with the invoice amount: charge = amount / (1 - fee).
 * For an invoice in another currency the fee is folded into the rate the
 * payer is shown. Shillings are rounded up to a whole shilling. Returns
 * null when the exchange rate is not known.
 */
function quoteFor(inv, rates = {}) {
  const balance = round2(balanceOf(inv))
  const cur = String(inv.currency || '').toUpperCase()
  if (balance <= 0) return null
  const converted = cur !== CHARGE_CURRENCY
  let mid = 1
  if (converted) {
    const to = Number(rates[CHARGE_CURRENCY]), from = cur === 'USD' ? 1 : Number(rates[cur])
    if (!(to > 0) || !(from > 0)) return null
    mid = to / from                           // shillings for one unit of the invoice currency
  }
  const feePct = converted ? feePctIntl() : feePctLocal()
  const net = balance * mid                   // what the school should be left with
  const charge = Math.ceil(net / (1 - feePct / 100) - 1e-9)
  return {
    balance, currency: cur, charge, chargeCurrency: CHARGE_CURRENCY, converted, feePct,
    fee: Math.max(0, Math.round((charge - net) * 100) / 100),
    midRate: Math.round(mid * 10000) / 10000,
    rate: Math.round((charge / balance) * 10000) / 10000,   // what the payer is shown: the fee is inside it
  }
}

/** The card link for an invoice, or '' when it has no card option. */
function payUrlFor(inv) { return cardBlock(inv) ? '' : site() + '/api/paystack/pay/' + tokenFor(inv) }

/** The button block for invoice and reminder emails ('' when there is no card option). */
function payButtonHTML(inv) {
  const url = payUrlFor(inv)
  if (!url) return ''
  const amount = Number(round2(balanceOf(inv))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const converted = String(inv.currency || '').toUpperCase() !== CHARGE_CURRENCY
  return `<table width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;border:1px solid #E8E2D6;border-top:3px solid #1A1A1A;border-radius:8px;margin-bottom:24px;">
    <tr><td align="center" style="padding:16px 16px 18px;">
      <div style="font-size:12px;font-weight:800;color:#1A1A1A;letter-spacing:.04em;">CARD OR MOBILE MONEY</div>
      <div style="font-size:11px;color:#6B6B6B;font-style:italic;margin-bottom:12px;">Paying online, from anywhere</div>
      <a href="${url}" style="display:inline-block;background:#8B1A2E;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 28px;border-radius:8px;">Pay ${inv.currency} ${amount} online</a>
      <div style="font-size:11px;color:#6B6B6B;line-height:1.6;margin-top:10px;">${converted ? 'Charged in Kenya shillings at the day\u2019s rate, which includes the card processing fee. The exact amount is shown before you pay. ' : 'A card processing fee is added. The exact amount is shown before you pay. '}Secure payment by Paystack. Your receipt is emailed once the payment is confirmed.</div>
    </td></tr>
  </table>`
}

module.exports = { siteUrl: site, CHARGE_CURRENCY, balanceOf, round2, tokenFor, readToken, cardBlock, quoteFor, payUrlFor, payButtonHTML }
