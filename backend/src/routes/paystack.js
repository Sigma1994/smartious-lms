/**
 * paystack.js — card payments by Paystack checkout link.
 *
 * POST /api/paystack/request   { email, amount, currency, payerName, description, invoiceId? }
 *   → creates a Paystack checkout link, emails the parent a branded
 *     Pay Now button, records the request. Returns the link so the
 *     admin can also share it on WhatsApp. With invoiceId, the link is
 *     tied to that invoice: email, currency, payer and (unless given)
 *     amount come from the invoice, and a confirmed payment marks the
 *     invoice paid via lib/markInvoicePaid.
 *
 * GET  /api/paystack/requests  → recent requests with status.
 * GET  /api/paystack/verify/:reference
 *   → asks Paystack for the truth and updates the record. Safe to
 *     call any time; money status always comes from Paystack, never
 *     from the client.
 *
 * POST /api/paystack/verify-pending             check every pending request with Paystack
 * POST /api/paystack/requests/:ref/mark-paid     { method, note, paidAt?, sendReceipt? } accounts/admin
 * GET  /api/paystack/requests/:ref/receipt.pdf   the receipt (paid requests)
 * POST /api/paystack/requests/:ref/receipt       { email? } email the receipt (again)
 * POST /api/paystack/webhook                     Paystack's charge.success (signed)
 *
 * A confirmed payment emails the payer a receipt: the linked invoice's
 * receipt when the invoice is marked paid, otherwise a receipt for the
 * payment itself (lib/paystackReceipt.js).
 *
 * Env: PAYSTACK_SECRET_KEY (sk_live_... or sk_test_...).
 * Currencies must be enabled on the Paystack account to be usable.
 */
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { auth } = require('../middleware/auth');
const mongoose = require('mongoose');
const PaystackRequest = require('../models/PaystackRequest');
const { getTransporter } = require('../lib/issueInvoice');
const Invoice = require('../models/Invoice');
const { markInvoicePaid } = require('../lib/markInvoicePaid');
const { sendPaystackReceipt, receiptFor } = require('../lib/paystackReceipt');

const { CHARGE_CURRENCY, balanceOf, round2, readToken, cardBlock, quoteFor, siteUrl } = require('../lib/invoicePayLink');
const { getRates } = require('./fx');
const { publicPage } = require('../lib/publicPage');

const PAYSTACK_CURRENCIES = ['KES', 'USD', 'NGN', 'GHS', 'ZAR'];

const PAYSTACK = 'https://api.paystack.co';
const KEY = () => process.env.PAYSTACK_SECRET_KEY;

const ALLOWED = (req, res, next) => {
  const role = req.user?.role;
  // 'accounts' was never a real role name (the system's role is
  // 'accountant'), so accounts staff were silently locked out.
  // Accounts and sales both send Paystack invoices now.
  if (['admin', 'superadmin', 'accounts', 'accountant', 'sales', 'frontdesk', 'ops_manager', 'dos'].includes(role)) return next();
  return res.status(403).json({ success: false, message: 'Not allowed.' });
};

const fmtAmount = (amount, currency) =>
  currency + ' ' + Number(amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const OUTCOME_TEXT = {
  marked_paid: 'marked paid, receipt sent',
  already_paid: 'was already paid \u2014 check for a double payment',
  partial: 'part payment recorded, invoice left open for review',
  currency_mismatch: 'currency differs from the invoice \u2014 needs manual review',
  invoice_missing: 'linked invoice not found',
};

/**
 * Apply a confirmed Paystack payment to the invoice it is tied to.
 * Uses the amount and currency Paystack reports, not what was asked.
 *  - full balance covered  → markInvoicePaid (receipt, billing clock)
 *  - less than the balance → paidAmount increased, note added, invoice
 *    left open for the accounts team to review
 *  - currency differs / invoice already paid → note only, for review
 * Called once per request (after the atomic flip to paid).
 */
async function settleLinkedInvoice(doc, d) {
  const inv = await Invoice.findById(doc.invoiceId).lean();
  if (!inv) return 'invoice_missing';
  let cur = String(d.currency || doc.currency || '').toUpperCase();
  let received = round2(Number(d.amount || 0) / 100);
  let tag = (doc.manual ? `${doc.manualMethod} (marked paid by ${doc.markedPaidByName || 'staff'}: ${doc.manualNote}) for Paystack request ` : 'Paystack ') + `${doc.reference}: ${cur} ${received}`;
  // The charge was worked out from the invoice (converted to shillings
  // where needed, and grossed up for the processing fee), so the invoice
  // is credited with what the request covers in the invoice's own
  // currency, in proportion to what was received. The fee never counts
  // as money paid towards the invoice.
  if (doc.invoiceCurrency && doc.invoiceCurrency === inv.currency &&
      cur === String(doc.currency || '').toUpperCase() && doc.amount > 0 && doc.invoiceAmount > 0) {
    const share = Math.min(1, received / doc.amount);
    received = share >= 0.999 ? round2(doc.invoiceAmount) : round2(doc.invoiceAmount * share);
    tag += cur !== inv.currency
      ? ` = ${inv.currency} ${received} at ${doc.fxRate} ${cur} per ${inv.currency}, processing fee included`
      : ` = ${inv.currency} ${received} towards the invoice, the rest being the processing fee`;
    cur = inv.currency;
  }
  const addNote = (text) => Invoice.updateOne({ _id: inv._id }, {
    $set: { paymentNote: [String(inv.paymentNote || '').trim(), text].filter(Boolean).join(' | ') },
  });

  if (inv.status === 'paid') {
    await addNote(`${tag} received after the invoice was already paid \u2014 review`);
    return 'already_paid';
  }
  if (cur !== inv.currency) {
    await addNote(`${tag} (invoice is ${inv.currency}) \u2014 review`);
    return 'currency_mismatch';
  }
  const total = round2(Number(inv.paidAmount || 0) + received);
  if (total + 0.005 >= round2(inv.totalDue)) {
    const { changed } = await markInvoicePaid(inv._id, {
      paidAmount: total,
      paidAt: doc.paidAt || new Date(),
      note: tag,
      source: doc.manual ? 'manual' : 'paystack',
      actorId: doc.manual ? doc.markedPaidBy : (doc.createdBy || null),
    });
    return changed ? 'marked_paid' : 'already_paid';
  }
  // Part payment: record the money, keep the invoice open.
  await Invoice.updateOne({ _id: inv._id, status: { $ne: 'paid' } }, {
    $inc: { paidAmount: received },
    $set: { paymentNote: [String(inv.paymentNote || '').trim(), `${tag} (part payment, balance ${inv.currency} ${round2(inv.totalDue - total)}) \u2014 review`].filter(Boolean).join(' | ') },
  });
  return 'partial';
}

// ── The payment-request email ─────────────────────────────
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function requestEmailHTML(doc) {
  return `
<div style="font-family:Georgia,'Times New Roman',serif;max-width:560px;margin:0 auto;border:1px solid #E7E1D4;border-radius:12px;overflow:hidden">
  <div style="background:#8B1A2E;padding:22px 28px">
    <div style="color:#fff;font-size:20px;font-weight:700">Smart<span style="color:#C9973A;font-style:italic">ious</span></div>
    <div style="color:#F3D9A4;font-size:10px;letter-spacing:3px">HOMESCHOOL</div>
  </div>
  <div style="padding:28px;background:#FDFAF4">
    <p style="font-size:15px;color:#080C14;margin:0 0 14px">Dear ${esc(doc.payerName) || 'Parent'},</p>
    <p style="font-size:14px;color:#2E3D55;line-height:1.7;margin:0 0 18px">
      This is a secure payment request from Smartious Homeschool for
      <strong>${esc(doc.description)}</strong>.
    </p>
    <div style="background:#fff;border:1px solid #E7E1D4;border-radius:10px;padding:18px 22px;margin-bottom:22px">
      <div style="font-size:12px;color:#5A5A62;margin-bottom:4px">Amount due</div>
      <div style="font-size:26px;color:#8B1A2E;font-weight:700">${fmtAmount(doc.amount, doc.currency)}</div>
      <div style="font-size:11.5px;color:#5A5A62;margin-top:6px">Reference: ${doc.reference}</div>
    </div>
    <a href="${doc.authorizationUrl}"
       style="display:block;text-align:center;background:#8B1A2E;color:#fff;text-decoration:none;padding:14px 20px;border-radius:9px;font-size:15px;font-weight:700">
      Pay Now by Card
    </a>
    <p style="font-size:12px;color:#5A5A62;line-height:1.6;margin:18px 0 0">
      Payment is processed securely by Paystack. Visa, Mastercard and other methods enabled on our account are accepted. If you have any question, simply reply to this email and our accounts team will assist you.
    </p>
  </div>
  <div style="background:#F1EADA;padding:14px 28px;font-size:11px;color:#5A5A62">
    Smartious Homeschool \u00b7 smartioushomeschool.com \u00b7 accounts@smartioushomeschool.com \u00b7 WhatsApp +254 745 021 212
  </div>
</div>`;
}

/**
 * Send (or resend) the Pay Now email for a request and record the
 * outcome on it: requestEmailSentAt/To on success, requestEmailError on
 * failure. Never throws; resolves { ok, error, to }.
 */
async function sendRequestEmail(doc, { to } = {}) {
  const email = String(to || doc.email || '').trim().toLowerCase();
  const fail = async (error) => {
    console.error('[paystack] request email failed:', doc.reference, error);
    await PaystackRequest.updateOne({ _id: doc._id }, { $set: { requestEmailError: String(error).slice(0, 300) } }).catch(() => {});
    return { ok: false, error: String(error), to: email };
  };
  if (!/.+@.+\..+/.test(email)) return fail('No valid email address for this request.');
  const t = getTransporter();
  if (!t) return fail('Email is not configured on the server (EMAIL_USER and EMAIL_PASSWORD, or SMTP_USER and SMTP_PASS).');
  try {
    const info = await Promise.race([
      t.sendMail({ smartiousBypassGate: true, // billing reaches paused or deactivated families (mailPolicy)

        from: process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>',
        to: email,
        replyTo: 'accounts@smartioushomeschool.com',
        subject: 'Payment request from Smartious Homeschool \u2014 ' + fmtAmount(doc.amount, doc.currency),
        html: requestEmailHTML(doc),
      }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('The mail server did not answer within 45 seconds.')), 45000)),
    ]);
    // mailPolicy skips archived, paused, deactivated and bounced addresses.
    if (info && (info.gateSkipped || info.suppressedSkip))
      return fail(info.gateSkipped
        ? 'Not sent: ' + email + ' belongs to an archived, paused or deactivated account.'
        : 'Not sent: ' + email + ' bounced or refused mail before.');
    await PaystackRequest.updateOne({ _id: doc._id }, { $set: { requestEmailSentAt: new Date(), requestEmailSentTo: email, requestEmailError: '' } });
    return { ok: true, to: email };
  } catch (e) {
    return fail(e.message || 'The email could not be sent.');
  }
}

// ── Create a payment request ──────────────────────────────
router.post('/request', auth, ALLOWED, async (req, res) => {
  try {
    if (!KEY()) return res.status(500).json({ success: false, message: 'PAYSTACK_SECRET_KEY is not set on the server.' });

    let { email, amount, currency = 'KES', payerName = '', description = 'School fees', invoiceId } = req.body || {};
    let conversion = null;

    // Tied to an invoice: the invoice decides who pays, in what
    // currency, and (unless an amount is given) how much.
    let inv = null;
    if (invoiceId) {
      if (!mongoose.isValidObjectId(String(invoiceId))) return res.status(400).json({ success: false, message: 'Invalid invoice.' });
      inv = await Invoice.findById(invoiceId).lean();
      if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });
      if (inv.status === 'paid') return res.status(400).json({ success: false, message: `Invoice ${inv.invoiceNo} is already paid.` });
      if (inv.status === 'cancelled') return res.status(400).json({ success: false, message: `Invoice ${inv.invoiceNo} is cancelled.` });
      const balance = round2(balanceOf(inv));
      if (balance <= 0) return res.status(400).json({ success: false, message: `Invoice ${inv.invoiceNo} has no balance to pay.` });
      email = String(email || '').trim() || inv.billedToEmail;
      payerName = String(payerName || '').trim() || inv.billedToName || '';
      // The account charges shillings only, so an invoice in another
      // currency is converted at the day's rate. `amount`, when given, is
      // in the invoice's currency.
      const part = Number(amount) > 0 ? Math.min(Number(amount), balance) : balance;
      const q = quoteFor({ ...inv, paidAmount: round2(Number(inv.totalDue || 0) - part) }, await getRates());
      if (!q) return res.status(502).json({ success: false, message: `Today's exchange rate for ${inv.currency} could not be fetched, so the card link was not created. Try again shortly.` });
      conversion = { invoiceCurrency: inv.currency, invoiceAmount: q.balance, fxRate: q.rate };
      currency = q.chargeCurrency;
      amount = q.charge;
      if (!String(description || '').trim() || description === 'School fees')
        description = `Invoice ${inv.invoiceNo}` + (inv.studentName ? ` \u2014 ${inv.studentName}` : '');
    }
    if (!PAYSTACK_CURRENCIES.includes(currency)) return res.status(400).json({ success: false, message: 'Unsupported currency.' });

    const amt = Number(amount);
    if (!email || !/.+@.+\..+/.test(String(email))) return res.status(400).json({ success: false, message: 'A valid email is required.' });
    if (!amt || amt <= 0) return res.status(400).json({ success: false, message: 'Amount must be greater than zero.' });

    const reference = 'SMT-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();

    const initRes = await fetch(PAYSTACK + '/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: String(email).trim().toLowerCase(),
        amount: Math.round(amt * 100),           // lowest currency unit
        currency,
        reference,
        metadata: {
          payerName, description,
          ...(inv ? { invoiceNo: inv.invoiceNo } : {}),
          custom_fields: [
            { display_name: 'For', variable_name: 'description', value: description },
            { display_name: 'Payer', variable_name: 'payer', value: payerName || email },
          ],
        },
      }),
    });
    const init = await initRes.json();
    if (!init.status || !init.data?.authorization_url) {
      return res.status(502).json({ success: false, message: 'Paystack: ' + (init.message || 'could not create the payment link.') });
    }

    const reqDoc = await PaystackRequest.create({
      payerName, email: String(email).trim().toLowerCase(),
      amount: amt, currency, description,
      reference, authorizationUrl: init.data.authorization_url,
      createdBy: req.user?._id || null,
      invoiceId: inv ? inv._id : null,
      invoiceNo: inv ? inv.invoiceNo : '',
      studentId: inv ? (inv.studentId || null) : null,
      ...(conversion || {}),
    });

    // Email the parent their Pay Now button and record the result on the
    // request, so the accounts team sees at once if it did not go out.
    const mail = await sendRequestEmail(reqDoc);
    const saved = await PaystackRequest.findById(reqDoc._id).lean();
    return res.json({ success: true, data: { request: saved || reqDoc, emailed: mail.ok, emailError: mail.error || '' } });
  } catch (e) {
    console.error('[paystack/request]', e);
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ── The invoice's own "Pay online" link ───────────────────
// Public: the link in the invoice email, the reminder emails and the
// parent portal. The page shows what will be charged and asks nothing
// of Paystack, so a mail scanner that opens the link creates no checkout.
// The button on that page (the same address with ?go=1) creates the
// checkout for whatever is owed at that moment and sends the payer on.
const money = (n, cur) => cur + ' ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: cur === CHARGE_CURRENCY ? 0 : 2, maximumFractionDigits: 2 });

const payPage = publicPage;
const OTHER_WAYS = '<p class="muted">You can also pay by M-Pesa or bank transfer using the details on your invoice.</p>';

async function loadForPay(req, res) {
  const id = readToken(req.params.token);
  const inv = id ? await Invoice.findById(id).lean() : null;
  if (!inv) { payPage({ status: 404, title: 'Link not recognised', body: '<h1>This payment link is not recognised.</h1><p>Please use the link in your most recent invoice email, or contact our accounts team.</p>' }, res); return null; }
  const block = cardBlock(inv);
  if (block === 'paid') { payPage({ title: 'Invoice paid', body: `<h1>Invoice ${esc(inv.invoiceNo)} is already paid.</h1><p>Thank you. There is nothing more to pay on this invoice.</p>` }, res); return null; }
  if (block === 'cancelled') { payPage({ title: 'Invoice cancelled', body: `<h1>Invoice ${esc(inv.invoiceNo)} has been cancelled.</h1><p>Nothing is due on it. If you were expecting to pay, please contact our accounts team.</p>` }, res); return null; }
  if (block) { payPage({ status: 503, title: 'Online payment unavailable', body: '<h1>Online payment is not available right now.</h1>' + OTHER_WAYS }, res); return null; }
  const q = quoteFor(inv, await getRates());
  if (!q) { payPage({ status: 503, title: 'Online payment unavailable', body: `<h1>We could not get today\u2019s exchange rate.</h1><p>Please try again in a few minutes.</p>` + OTHER_WAYS }, res); return null; }
  return { inv, q };
}

router.get('/pay/:token', async (req, res) => {
  try {
    const ctx = await loadForPay(req, res);
    if (!ctx) return;
    const { inv, q } = ctx;
    if (req.query.go) return startCheckout(inv, q, res);
    payPage({ title: 'Pay invoice ' + inv.invoiceNo, body: `
<h1>Pay invoice ${esc(inv.invoiceNo)}</h1>
<dl>
  <dt>Billed to</dt><dd>${esc(inv.billedToName || '')}</dd>
  ${inv.studentName ? `<dt>Student</dt><dd>${esc(inv.studentName)}</dd>` : ''}
  <dt>Amount due</dt><dd>${money(q.balance, q.currency)}</dd>
  ${q.converted ? `<dt>Today\u2019s rate</dt><dd>${q.currency} 1 = ${q.chargeCurrency} ${q.rate}</dd>` : (q.fee > 0 ? `<dt>Card processing fee</dt><dd>${money(q.fee, q.chargeCurrency)}</dd>` : '')}
</dl>
<div class="charge"><span>You will be charged</span><b>${money(q.charge, q.chargeCurrency)}</b></div>
${q.converted ? `<p class="muted">Online payments are charged in Kenya shillings.${q.feePct > 0 ? ' The rate includes the card processing fee.' : ''} Your invoice is settled in ${esc(q.currency)} in full.</p>` : (q.fee > 0 ? '<p class="muted">The processing fee is charged by the payment provider. Your invoice is settled in full. M-Pesa and bank transfer carry no fee from us.</p>' : '')}
<a class="btn" href="?go=1" rel="nofollow">Continue to secure payment</a>
<p class="muted">Card and mobile money, processed by Paystack. Your receipt is emailed once the payment is confirmed.</p>` }, res);
  } catch (e) {
    console.error('[paystack/pay]', e);
    payPage({ status: 500, title: 'Something went wrong', body: '<h1>Something went wrong on our side.</h1><p>Please try again in a moment.</p>' + OTHER_WAYS }, res);
  }
});

async function startCheckout(inv, q, res) {
  try {
    const email = String(inv.billedToEmail || '').trim().toLowerCase();
    if (!/.+@.+\..+/.test(email))
      return payPage({ status: 409, title: 'Online payment unavailable', body: '<h1>We have no email address on this invoice.</h1><p>Paystack needs one for your receipt. Please contact our accounts team and we will add it.</p>' + OTHER_WAYS }, res);

    // The same checkout again if the payer comes back within a few hours
    // and nothing has changed, so the accounts list is not filled with copies.
    const recent = await PaystackRequest.findOne({
      invoiceId: inv._id, status: 'pending', auto: true, amount: q.charge, currency: q.chargeCurrency,
      createdAt: { $gt: new Date(Date.now() - 6 * 60 * 60 * 1000) },
    }).sort({ createdAt: -1 }).lean();
    if (recent) return res.redirect(302, recent.authorizationUrl);

    const reference = 'SMT-' + Date.now().toString(36).toUpperCase() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const description = `Invoice ${inv.invoiceNo}` + (inv.studentName ? ` \u2014 ${inv.studentName}` : '');
    const initRes = await fetch(PAYSTACK + '/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email, amount: Math.round(q.charge * 100), currency: q.chargeCurrency, reference,
        // Paystack sends the payer back here, where the payment is checked
        // at once: the invoice is marked paid without waiting on a webhook.
        callback_url: siteUrl() + '/api/paystack/return',
        metadata: {
          payerName: inv.billedToName || '', description, invoiceNo: inv.invoiceNo,
          custom_fields: [
            { display_name: 'For', variable_name: 'description', value: description },
            { display_name: 'Payer', variable_name: 'payer', value: inv.billedToName || email },
            ...(q.converted ? [{ display_name: 'Invoice amount', variable_name: 'invoice_amount', value: money(q.balance, q.currency) }] : []),
          ],
        },
      }),
    });
    const init = await initRes.json();
    if (!init.status || !init.data?.authorization_url) {
      console.error('[paystack/pay] initialize failed:', inv.invoiceNo, init.message);
      return payPage({ status: 502, title: 'Online payment unavailable', body: '<h1>We could not start the payment.</h1><p>Please try again in a moment.</p>' + OTHER_WAYS }, res);
    }
    await PaystackRequest.create({
      payerName: inv.billedToName || '', email, amount: q.charge, currency: q.chargeCurrency, description,
      reference, authorizationUrl: init.data.authorization_url, createdBy: null, auto: true,
      invoiceId: inv._id, invoiceNo: inv.invoiceNo, studentId: inv.studentId || null,
      invoiceCurrency: q.currency, invoiceAmount: q.balance, fxRate: q.rate,
    });
    return res.redirect(302, init.data.authorization_url);
  } catch (e) {
    console.error('[paystack/pay]', e);
    payPage({ status: 500, title: 'Something went wrong', body: '<h1>Something went wrong on our side.</h1><p>Please try again in a moment.</p>' + OTHER_WAYS }, res);
  }
}

// ── Recent requests ───────────────────────────────────────
router.get('/requests', auth, ALLOWED, async (req, res) => {
  try {
    const rows = await PaystackRequest.find({}).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({ success: true, data: { requests: rows } });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ── Confirmation (shared by Check status, the webhook and Mark paid) ──

function paidNotice(paidDoc) {
  ;(async () => {
    try {
      const t = getTransporter();
      if (!t) throw new Error('email is not configured on the server');
      await t.sendMail({
        from: process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>',
        to: 'accounts@smartioushomeschool.com',
        subject: 'PAID — ' + fmtAmount(paidDoc.amount, paidDoc.currency) + ' from ' + (paidDoc.payerName || paidDoc.email) + (paidDoc.manual ? ' (marked by hand)' : ''),
        text: (paidDoc.manual ? 'Payment marked paid by ' + (paidDoc.markedPaidByName || 'staff') + ' (' + paidDoc.manualMethod + '): ' + paidDoc.manualNote : 'Card payment received.') +
          '\n\nPayer: ' + (paidDoc.payerName || '') + '\nEmail: ' + paidDoc.email +
          '\nAmount: ' + fmtAmount(paidDoc.amount, paidDoc.currency) + '\nFor: ' + paidDoc.description +
          '\nReference: ' + paidDoc.reference + '\nChannel: ' + (paidDoc.channel || '') + '\nPaid at: ' + paidDoc.paidAt +
          (paidDoc.invoiceNo ? '\nInvoice: ' + paidDoc.invoiceNo + ' (' + (OUTCOME_TEXT[paidDoc.invoiceOutcome] || paidDoc.invoiceOutcome || 'not updated') + ')' : ''),
      });
    } catch (e) { console.error('[paystack] paid notice failed:', e.message); }
  })();
}

/**
 * After the one atomic flip to paid: settle the linked invoice (which
 * emails its own receipt), or email the payer a receipt for the payment
 * itself, and tell accounts. d: { amount (lowest unit), currency }.
 */
async function afterFirstPaid(doc, d, { sendReceipt = true } = {}) {
  if (doc.invoiceId) {
    try {
      const outcome = await settleLinkedInvoice(doc, d);
      doc = await PaystackRequest.findByIdAndUpdate(doc._id, { $set: { invoiceOutcome: outcome } }, { new: true });
    } catch (e) { console.error('[paystack] invoice settle failed:', doc.reference, e.message); }
  }
  // The invoice receipt goes out when the invoice is marked paid; any other
  // case (no invoice, part payment, mismatch) gets a receipt for this payment.
  if (sendReceipt && doc.invoiceOutcome !== 'marked_paid') {
    try { await sendPaystackReceipt(doc); doc = await PaystackRequest.findById(doc._id); }
    catch (e) { console.error('[paystack] receipt failed:', doc.reference, e.message); }
  } else if (doc.invoiceOutcome === 'marked_paid') {
    doc = await PaystackRequest.findByIdAndUpdate(doc._id, { $set: { receiptSentAt: new Date(), receiptSentTo: doc.email } }, { new: true });
  }
  paidNotice(doc);
  return doc;
}

/** Ask Paystack for the truth about one request and record it. */
async function syncWithPaystack(doc) {
  const vRes = await fetch(PAYSTACK + '/transaction/verify/' + encodeURIComponent(doc.reference), {
    headers: { Authorization: 'Bearer ' + KEY() },
  });
  const v = await vRes.json();
  const d = v?.data;
  if (!(v.status && d)) return { doc, paystackStatus: null };
  const map = { success: 'paid', failed: 'failed', abandoned: 'abandoned' };
  const newStatus = map[d.status] || 'pending';
  const fields = { channel: d.channel || doc.channel, gatewayResponse: d.gateway_response || doc.gatewayResponse };
  if (newStatus === 'paid') {
    // Atomic flip: two confirmations at once must not both count as the
    // first (double receipts, double notes).
    const flipped = await PaystackRequest.findOneAndUpdate(
      { _id: doc._id, status: { $ne: 'paid' } },
      { $set: { ...fields, status: 'paid', paidAt: d.paid_at ? new Date(d.paid_at) : new Date() } },
      { new: true }
    );
    doc = flipped ? await afterFirstPaid(flipped, d) : await PaystackRequest.findById(doc._id);
  } else if (doc.status !== 'paid') {
    // A confirmed payment is never downgraded.
    Object.assign(doc, fields, { status: newStatus });
    await doc.save();
  }
  return { doc, paystackStatus: d.status };
}

/**
 * Ask Paystack about every checkout that is still open. Run once a day
 * (lib/reminderScheduler.js) before reminders go out, so a family that
 * paid but closed the page early is not reminded. Looks back two weeks,
 * and includes checkouts Paystack once reported abandoned, since the same
 * link can still be paid later.
 */
async function checkOpenPayments() {
  if (!KEY()) return { checked: 0, paid: 0 };
  const open = await PaystackRequest.find({ status: { $in: ['pending', 'abandoned'] }, createdAt: { $gte: new Date(Date.now() - 14 * 864e5) } }).limit(150);
  let paid = 0;
  for (const doc of open) {
    try { const out = await syncWithPaystack(doc); if (out.doc.status === 'paid') paid++; } catch (e) { console.error('[paystack] daily check', doc.reference, e.message); }
  }
  return { checked: open.length, paid };
}

// ── Back from Paystack ────────────────────────────────────
// Public: where the payer lands after the checkout. The payment is
// verified with Paystack here and now, which marks the invoice paid and
// emails the receipt, and the payer is told the outcome.
router.get('/return', async (req, res) => {
  const reference = String(req.query.reference || req.query.trxref || '').trim();
  try {
    let doc = reference ? await PaystackRequest.findOne({ reference }) : null;
    if (!doc) return payPage({ status: 404, title: 'Payment not found', body: '<h1>We could not find this payment.</h1><p>If you have just paid, your receipt will reach you by email. Otherwise please contact our accounts team.</p>' }, res);
    if (doc.status !== 'paid' && KEY()) { try { doc = (await syncWithPaystack(doc)).doc; } catch (e) { console.error('[paystack/return]', reference, e.message); } }
    if (doc.status === 'paid')
      return payPage({ title: 'Payment received', body: `<h1>Thank you. Your payment is received.</h1>
<dl><dt>Paid</dt><dd>${money(doc.amount, doc.currency)}</dd>${doc.invoiceNo ? `<dt>Invoice</dt><dd>${esc(doc.invoiceNo)}</dd>` : ''}<dt>Reference</dt><dd>${esc(doc.reference)}</dd></dl>
<p>Your receipt is on its way to ${esc(doc.email)}.</p>` }, res);
    return payPage({ title: 'Payment not completed', body: `<h1>This payment was not completed.</h1><p>No money has been taken as far as we can see. You can try again from the link in your invoice email.</p><p class="muted">If you did pay, the confirmation can take a few minutes. Your receipt will reach you by email.</p>` }, res);
  } catch (e) {
    console.error('[paystack/return]', e);
    payPage({ status: 500, title: 'Something went wrong', body: '<h1>Something went wrong on our side.</h1><p>If you paid, your receipt will reach you by email once the payment is confirmed.</p>' }, res);
  }
});

// ── Verify against Paystack (the source of truth) ─────────
router.get('/verify/:reference', auth, ALLOWED, async (req, res) => {
  try {
    if (!KEY()) return res.status(500).json({ success: false, message: 'PAYSTACK_SECRET_KEY is not set on the server.' });
    const doc = await PaystackRequest.findOne({ reference: req.params.reference });
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });
    const out = await syncWithPaystack(doc);
    return res.json({ success: true, data: { request: out.doc } });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ── Check every pending request at once ───────────────────
router.post('/verify-pending', auth, ALLOWED, async (req, res) => {
  try {
    if (!KEY()) return res.status(500).json({ success: false, message: 'PAYSTACK_SECRET_KEY is not set on the server.' });
    const pending = await PaystackRequest.find({ status: 'pending', createdAt: { $gte: new Date(Date.now() - 90 * 864e5) } }).limit(60);
    let paid = 0;
    for (const doc of pending) {
      try { const out = await syncWithPaystack(doc); if (out.doc.status === 'paid') paid++; } catch (e) { console.error('[paystack] verify-pending', doc.reference, e.message); }
    }
    return res.json({ success: true, data: { checked: pending.length, paid } });
  } catch (e) { return res.status(500).json({ success: false, message: e.message }); }
});

// ── Mark paid by hand ─────────────────────────────────────
// For money that reached us another way (bank transfer, M-Pesa, cash)
// against a card request, or a payment Paystack shows but this record
// missed. Paystack is asked first: if it confirms the payment, that is
// recorded as a normal card payment. Accounts and admin only.
const CAN_MARK = ['admin', 'superadmin', 'accountant', 'accounts'];
router.post('/requests/:reference/mark-paid', auth, async (req, res) => {
  try {
    if (!CAN_MARK.includes(req.user?.role)) return res.status(403).json({ success: false, message: 'Only accounts or an admin can mark a payment paid.' });
    const doc = await PaystackRequest.findOne({ reference: req.params.reference });
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (doc.status === 'paid') return res.status(400).json({ success: false, message: 'This request is already paid.' });
    const method = String(req.body?.method || '').trim().slice(0, 60);
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (!method) return res.status(400).json({ success: false, message: 'Choose how the money was paid.' });
    if (!note) return res.status(400).json({ success: false, message: 'Add a note: the transaction or bank reference, or why it is being marked paid.' });
    const paidAt = req.body?.paidAt && !isNaN(new Date(req.body.paidAt)) ? new Date(req.body.paidAt) : new Date();
    if (paidAt > new Date(Date.now() + 864e5)) return res.status(400).json({ success: false, message: 'The payment date cannot be in the future.' });

    // Paystack first: a real card payment is recorded as one.
    if (KEY()) {
      try {
        const out = await syncWithPaystack(doc);
        if (out.doc.status === 'paid') return res.json({ success: true, message: 'Paystack confirms this payment; recorded as a card payment.', data: { request: out.doc } });
      } catch (e) { console.error('[paystack] mark-paid verify', e.message); }
    }
    const who = [req.user.firstName, req.user.lastName].filter(Boolean).join(' ') || req.user.email || '';
    const flipped = await PaystackRequest.findOneAndUpdate(
      { _id: doc._id, status: { $ne: 'paid' } },
      { $set: { status: 'paid', paidAt, manual: true, manualMethod: method, manualNote: note, channel: method, markedPaidBy: req.user._id, markedPaidByName: who } },
      { new: true }
    );
    if (!flipped) return res.status(409).json({ success: false, message: 'This request was just marked paid.' });
    const out = await afterFirstPaid(flipped, { amount: Math.round(Number(flipped.amount) * 100), currency: flipped.currency }, { sendReceipt: req.body?.sendReceipt !== false });
    return res.json({ success: true, message: 'Marked paid.' + (out.receiptSentAt ? ' Receipt sent to ' + out.receiptSentTo + '.' : ''), data: { request: out } });
  } catch (e) { return res.status(500).json({ success: false, message: e.message }); }
});

// ── POST /requests/:reference/email { email? } — (re)send the Pay Now email ──
router.post('/requests/:reference/email', auth, ALLOWED, async (req, res) => {
  try {
    const doc = await PaystackRequest.findOne({ reference: req.params.reference });
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (doc.status === 'paid') return res.status(400).json({ success: false, message: 'This request is already paid; send the receipt instead.' });
    const out = await sendRequestEmail(doc, { to: req.body?.email });
    if (!out.ok) return res.status(502).json({ success: false, message: out.error });
    return res.json({ success: true, message: 'Payment link emailed to ' + out.to + '.' });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ── Receipts ──────────────────────────────────────────────
router.get('/requests/:reference/receipt.pdf', auth, ALLOWED, async (req, res) => {
  try {
    const doc = await PaystackRequest.findOne({ reference: req.params.reference }).lean();
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });
    if (doc.status !== 'paid') return res.status(400).json({ success: false, message: 'A receipt is only available once the payment is paid.' });
    const { buildReceiptPdfBuffer } = require('../lib/invoicePdf');
    const { inv, receiptNo } = await receiptFor(doc);
    const pdf = await buildReceiptPdfBuffer(inv, receiptNo);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', (req.query.download ? 'attachment' : 'inline') + '; filename="' + receiptNo + '.pdf"');
    return res.send(pdf);
  } catch (e) { return res.status(500).json({ success: false, message: e.message }); }
});

router.post('/requests/:reference/receipt', auth, ALLOWED, async (req, res) => {
  try {
    const doc = await PaystackRequest.findOne({ reference: req.params.reference }).lean();
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });
    const out = await sendPaystackReceipt(doc, { to: req.body?.email });
    return res.json({ success: true, message: `Receipt ${out.receiptNo} sent to ${out.to}.`, data: { request: await PaystackRequest.findById(doc._id).lean() } });
  } catch (e) { return res.status(400).json({ success: false, message: e.message }); }
});

// ── Webhook: Paystack tells us the moment a payment succeeds ──
// Set https://<api>/api/paystack/webhook as the webhook URL in the
// Paystack dashboard. Signed with the secret key (x-paystack-signature,
// HMAC-SHA512 of the raw body); the payment is then re-checked with
// Paystack before anything is recorded.
router.post('/webhook', async (req, res) => {
  try {
    if (!KEY() || !req.rawBody) return res.sendStatus(400);
    const sig = crypto.createHmac('sha512', KEY()).update(req.rawBody).digest('hex');
    const given = String(req.headers['x-paystack-signature'] || '');
    if (sig.length !== given.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(given))) return res.sendStatus(401);
    res.sendStatus(200);   // acknowledge at once; Paystack retries slow endpoints
    const ev = req.body || {};
    if (ev.event !== 'charge.success' || !ev.data?.reference) return;
    const doc = await PaystackRequest.findOne({ reference: ev.data.reference });
    if (doc && doc.status !== 'paid') await syncWithPaystack(doc);
  } catch (e) {
    console.error('[paystack webhook]', e.message);
    if (!res.headersSent) res.sendStatus(500);
  }
});

module.exports = router;
module.exports._test = { sendRequestEmail, requestEmailHTML, settleLinkedInvoice };
module.exports.checkOpenPayments = checkOpenPayments;
