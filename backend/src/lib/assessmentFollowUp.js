/**
 * lib/assessmentFollowUp.js — following up an assessment invoice.
 *
 * A family that asked for an assessment and has not yet paid the fee owes
 * the school nothing: they have not started. So these messages are an
 * invitation, never a demand. They say the place is held, show the three
 * ways to pay, and offer one click to say "we are no longer going ahead".
 *
 * They also run on their own clock (lib/invoiceReminders.js): every two
 * days from the day the invoice is issued, until the fee is paid or the
 * family withdraws. Withdrawing removes the invoice (routes/assessment.js).
 */
const crypto = require('crypto')
const { payButtonHTML, payUrlFor, CHARGE_CURRENCY } = require('./invoicePayLink')

// Days between two automatic follow-ups on the same assessment invoice.
const ASSESSMENT_DAYS_BETWEEN = 2
// With no answer at all after this many days, follow-ups stop on their own.
const ASSESSMENT_FOLLOW_UP_DAYS = 45

const ASSESSMENT_LABEL = 'Diagnostic Assessment'

/** True for the invoice raised when an assessment request is accepted. */
const isAssessmentInvoice = (inv) => !!inv && (inv.purpose === 'assessment' || inv.programmeLabel === ASSESSMENT_LABEL)

const secret = () => process.env.PAY_LINK_SECRET || process.env.JWT_SECRET || ''
const site = () => String(process.env.PUBLIC_SITE_URL || 'https://smartioushomeschool.com').replace(/\/$/, '')
const sign = (id) => crypto.createHmac('sha256', secret()).update('assessment-withdraw:' + id).digest('hex').slice(0, 32)

function withdrawTokenFor(inv) { const id = String(inv?._id || inv || ''); return id + '.' + sign(id) }
function readWithdrawToken(token) {
  const [id, sig] = String(token || '').split('.')
  if (!secret() || !/^[a-f0-9]{24}$/i.test(id || '') || !sig) return null
  const good = Buffer.from(sign(id)), got = Buffer.from(sig)
  return good.length === got.length && crypto.timingSafeEqual(good, got) ? id : null
}
/** The "we are no longer going ahead" link for an assessment invoice. */
const withdrawUrlFor = (inv) => (secret() && inv?._id ? site() + '/api/assessment/withdraw/' + withdrawTokenFor(inv) : '')

const money = (n, cur) => `${cur || 'USD'} ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const child = (inv) => String(inv.studentName || '').trim().split(/\s+/)[0] || 'your child'

const subjectFor = (inv) => `${inv.studentName ? inv.studentName + '’s' : 'Your child’s'} assessment: the place is held for you`

function buildAssessmentFollowUpHTML(inv) {
  const fee = Number(inv.totalDue || 0) - Number(inv.paidAmount || 0)
  const out = withdrawUrlFor(inv)
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:Georgia,'Times New Roman',serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#FDFAF4;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.06);">

  <tr><td style="background:#FDFAF4;border-bottom:3px solid #C9A030;padding:24px 32px;">
    <div style="font-size:11px;font-weight:700;color:#8A6212;letter-spacing:.1em;text-transform:uppercase;margin-bottom:6px;">Your assessment request</div>
    <div style="font-size:21px;font-weight:800;color:#8B1A2E;">${esc(child(inv))}’s place is held for you</div>
  </td></tr>

  <tr><td style="padding:26px 32px;">
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 16px;">Dear ${esc(inv.billedToName)},</p>
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 16px;">
      Thank you for requesting a diagnostic assessment for <strong>${esc(inv.studentName || 'your child')}</strong>. We have accepted the request and we are ready to book the assessment as soon as the fee is settled.
    </p>
    <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 20px;">
      There is no rush and nothing is owed until you decide to go ahead. When you are ready, choose whichever way to pay suits you below.
    </p>

    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #f0e8e8;border-radius:8px;margin-bottom:20px;">
      <tr><td style="padding:14px 18px;border-bottom:1px solid #f5efef;">
        <span style="font-size:11px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.06em;">Assessment for</span><br>
        <span style="font-size:15px;font-weight:700;color:#1a1a1a;">${esc(inv.studentName || 'Your child')}${inv.studentGrade ? ' &middot; ' + esc(inv.studentGrade) : ''}</span>
      </td></tr>
      <tr><td style="padding:14px 18px;border-bottom:1px solid #f5efef;">
        <span style="font-size:11px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.06em;">Payment reference</span><br>
        <span style="font-size:15px;font-weight:700;color:#1a1a1a;">${esc(inv.invoiceNo)}</span>
      </td></tr>
      <tr><td style="padding:14px 18px;background:#FDFAF4;">
        <span style="font-size:11px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.06em;">Assessment fee</span><br>
        <span style="font-size:20px;font-weight:800;color:#8B1A2E;">${money(fee, inv.currency)}</span>
      </td></tr>
    </table>

    ${payButtonHTML(inv)}
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      <tr>
        <td width="50%" valign="top" style="padding-right:8px;">
          <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E8E2D6;border-top:3px solid #8B1A2E;border-radius:8px;">
            <tr><td style="padding:12px 14px;">
              <div style="font-size:12px;font-weight:800;color:#1A1A1A;letter-spacing:.04em;">M-PESA</div>
              <div style="font-size:11px;color:#6B6B6B;font-style:italic;margin-bottom:9px;">Paying from Kenya</div>
              <div style="font-size:10px;color:#6B6B6B;letter-spacing:.05em;">PAYBILL</div>
              <div style="font-size:14px;font-weight:700;color:#1A1A1A;margin-bottom:6px;">247247</div>
              <div style="font-size:10px;color:#6B6B6B;letter-spacing:.05em;">ACCOUNT</div>
              <div style="font-size:14px;font-weight:700;color:#1A1A1A;margin-bottom:6px;">745021</div>
              <div style="font-size:10px;color:#6B6B6B;letter-spacing:.05em;">REFERENCE</div>
              <div style="font-size:13px;font-weight:700;color:#8B1A2E;">${esc(inv.invoiceNo)}</div>
            </td></tr>
          </table>
        </td>
        <td width="50%" valign="top" style="padding-left:8px;">
          <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E8E2D6;border-top:3px solid #C9A030;border-radius:8px;">
            <tr><td style="padding:12px 14px;">
              <div style="font-size:12px;font-weight:800;color:#1A1A1A;letter-spacing:.04em;">BANK TRANSFER</div>
              <div style="font-size:11px;color:#6B6B6B;font-style:italic;margin-bottom:9px;">Paying from outside Kenya</div>
              <div style="font-size:10px;color:#6B6B6B;letter-spacing:.05em;">BANK</div>
              <div style="font-size:13px;font-weight:700;color:#1A1A1A;margin-bottom:6px;">Equity Bank Kenya</div>
              <div style="font-size:10px;color:#6B6B6B;letter-spacing:.05em;">ACCOUNT</div>
              <div style="font-size:14px;font-weight:700;color:#1A1A1A;margin-bottom:6px;">0910186607556</div>
              <div style="font-size:10px;color:#6B6B6B;letter-spacing:.05em;">SWIFT / BENEFICIARY</div>
              <div style="font-size:12px;font-weight:700;color:#1A1A1A;">EQBLKENA &middot; Smartious Edtech</div>
            </td></tr>
          </table>
        </td>
      </tr>
    </table>


    <table width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;border-radius:8px;margin-bottom:20px;">
      <tr><td style="padding:16px 18px;">
        <div style="font-size:13.5px;font-weight:700;color:#1A1A1A;margin-bottom:6px;">Not going ahead, or need more time?</div>
        <div style="font-size:13px;line-height:1.65;color:#2c2c2c;">
          Just reply to this email with a question or to tell us when suits you better.${out ? ` If your plans have changed, <a href="${out}" style="color:#8B1A2E;font-weight:700;">let us know you are no longer going ahead</a> and we will close the request and stop these messages.` : ''}
        </div>
      </td></tr>
    </table>

    <p style="font-size:12.5px;line-height:1.6;color:#6B6B6B;margin:0 0 18px;">
      The invoice is attached for your records. If you have already paid, thank you: please ignore this message, as payments can take a day to show.
    </p>

    <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
      Warm regards,<br>
      <strong style="color:#8B1A2E;font-size:15px;">${esc(inv.issuedByName || 'Manuela Murithi')}</strong><br>
      ${esc(inv.issuedByTitle || 'Head of Admission Team')}<br>Smartious Edtech
    </p>
  </td></tr>

  <tr><td style="background:#FDFAF4;padding:18px 32px;border-top:1px solid #f0e8e8;">
    <p style="font-size:11px;color:#999;margin:0;">Questions? Reply to this email or contact hello@smartioushomeschool.com</p>
  </td></tr>
</table></td></tr></table></body></html>`
}

function buildAssessmentFollowUpText(inv) {
  const fee = Number(inv.totalDue || 0) - Number(inv.paidAmount || 0)
  const pay = payUrlFor(inv), out = withdrawUrlFor(inv)
  return [
    `Dear ${inv.billedToName},`,
    '',
    `Thank you for requesting a diagnostic assessment for ${inv.studentName || 'your child'}. We have accepted the request and we are ready to book the assessment as soon as the fee is settled.`,
    '',
    'There is no rush and nothing is owed until you decide to go ahead.',
    '',
    `Assessment fee: ${money(fee, inv.currency)}`,
    `Payment reference: ${inv.invoiceNo}`,
    '',
    ...(pay ? ['PAYING ONLINE (card or mobile money):', '  ' + pay,
      String(inv.currency || '').toUpperCase() === CHARGE_CURRENCY
        ? '  A card processing fee is added. The exact amount is shown before you pay.'
        : '  Charged in Kenya shillings at the day’s rate, which includes the card processing fee. The exact amount is shown before you pay.', ''] : []),
    'PAYING FROM KENYA (M-Pesa):',
    '  Paybill:   247247',
    '  Account:   745021',
    `  Reference: ${inv.invoiceNo}`,
    '',
    'PAYING FROM OUTSIDE KENYA (Bank transfer):',
    '  Bank:    Equity Bank Kenya',
    '  Account: 0910186607556',
    '  SWIFT:   EQBLKENA',
    '',
    'Need more time or have a question? Just reply to this email.',
    ...(out ? ['No longer going ahead? Tell us here and we will close the request and stop these messages:', '  ' + out] : []),
    '',
    'Warm regards,',
    inv.issuedByName || 'Manuela Murithi',
    inv.issuedByTitle || 'Head of Admission Team',
    'Smartious Edtech',
  ].join('\n')
}

module.exports = {
  ASSESSMENT_DAYS_BETWEEN, ASSESSMENT_FOLLOW_UP_DAYS, ASSESSMENT_LABEL,
  isAssessmentInvoice, withdrawTokenFor, readWithdrawToken, withdrawUrlFor,
  subjectFor, buildAssessmentFollowUpHTML, buildAssessmentFollowUpText,
}
