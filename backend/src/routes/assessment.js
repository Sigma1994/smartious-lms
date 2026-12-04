/**
 * routes/assessment.js
 * ============================================================
 * Public-facing assessment request endpoint.
 * Mounted at /api/assessment
 *
 * POST /request
 *   - validates the payload from AssessmentForm.jsx
 *   - persists an AssessmentRequest document with
 *     status='awaiting_review' (no payment collected here)
 *   - sends two emails in parallel:
 *       A. admin notification → hello@smartioushomeschool.com
 *       B. parent confirmation → form.parent1Email
 *   - rate limited to 5 submissions / IP / hour
 *
 * Returns { ok: true, requestRef } on success,
 *         { ok: false, error } on failure.
 */

const express   = require('express');
const router    = express.Router();
const rateLimit = require('express-rate-limit');
const nodemailer = require('nodemailer');

const AssessmentRequest = require('../models/AssessmentRequest');
// Assessment fees are invoiced like every other one-off charge, and the
// invoice carries its own online payment link (lib/invoicePayLink.js).
const { issueInvoice } = require('../lib/issueInvoice');
const { payButtonHTML, payUrlFor } = require('../lib/invoicePayLink');
const { auth, requireRole } = require('../middleware/auth');
const axios = require('axios');

// ── Paystack ──────────────────────────────────────────────────
const PS_BASE    = 'https://api.paystack.co';
const psHeaders  = () => ({ Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' });
// Assessment fee in KES (multiply by 100 for kobo/pesewas).
// Paystack Kenya uses KES; change currency below if needed.
const ASSESSMENT_AMOUNT_KES  = 5800;
const ASSESSMENT_AMOUNT_KOBO = ASSESSMENT_AMOUNT_KES * 100;
// Callback URL Paystack redirects to after payment
const paystackCallbackUrl = () =>
  `${(process.env.CLIENT_URL || 'https://smartioushomeschool.com').replace(/\/$/, '')}/assessment/payment-callback`;

// ─────────────────────────────────────────────────────────
// Rate limiter — 5 submissions per IP per hour
// ─────────────────────────────────────────────────────────
const assessmentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many assessment requests from this device. Please try again in an hour, or email hello@smartioushomeschool.com directly.' },
});

// ─────────────────────────────────────────────────────────
// Email transporter — reuses the same Gmail SMTP convention
// as lib/email.js (EMAIL_HOST / EMAIL_USER / EMAIL_PASSWORD).
// Kept local to this file rather than importing lib/email.js
// directly so this route has zero dependency on its internals;
// if lib/email.js changes shape later this route is unaffected.
// ─────────────────────────────────────────────────────────
let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  const host = process.env.EMAIL_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.EMAIL_PORT || '587', 10);
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASSWORD;
  if (!user || !pass) {
    console.error('[assessment] EMAIL_USER / EMAIL_PASSWORD not set — emails will not send');
    return null;
  }
  transporter = nodemailer.createTransport({
    host, port, secure: port === 465,
    auth: { user, pass },
  });
  return transporter;
}

const ADMIN_NOTIFY_EMAIL = 'hello@smartioushomeschool.com';
const ASSESSMENT_FEE_USD = 45;
const ASSESSMENT_FEE_KES = 5800;

// Admin panel review URL pattern — adjust to match the real
// Admin Portal route once that page exists. Uses requestRef as
// the lookup key so the link works regardless of Mongo _id format.
const adminReviewUrl = (requestRef) =>
  `https://smartioushomeschool.com/admin/assessment-requests/${encodeURIComponent(requestRef)}`;

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────
const isValidEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());

// Generate a short reference like 'A-12847'. Retries on the rare
// collision (unique index also guards this at the DB level).
async function generateRequestRef() {
  for (let i = 0; i < 5; i++) {
    const ref = 'A-' + Math.floor(10000 + Math.random() * 90000);
    const exists = await AssessmentRequest.exists({ requestRef: ref });
    if (!exists) return ref;
  }
  // Fallback — timestamp-based, astronomically unlikely to collide
  return 'A-' + Date.now().toString().slice(-6);
}

// Server-side validation mirroring AssessmentForm.jsx's validate()
function validatePayload(body) {
  const errors = {};

  if (!body.studentFirstName?.trim()) errors.studentFirstName = 'Required';
  if (!body.studentLastName?.trim())  errors.studentLastName  = 'Required';
  if (!body.studentDOB)               errors.studentDOB       = 'Required';
  if (!body.studentGrade)             errors.studentGrade     = 'Required';

  if (!body.parent1FirstName?.trim()) errors.parent1FirstName = 'Required';
  if (!body.parent1LastName?.trim())  errors.parent1LastName  = 'Required';
  if (!body.parent1Relationship)      errors.parent1Relationship = 'Required';

  if (!body.parent1Email?.trim())          errors.parent1Email = 'Required';
  else if (!isValidEmail(body.parent1Email)) errors.parent1Email = 'Invalid email';

  if (!body.parent1Phone?.trim())     errors.parent1Phone = 'Required';
  if (!body.preferredContact)         errors.preferredContact = 'Required';
  if (!body.countryIso)               errors.countryIso = 'Required';
  if (!body.city?.trim())             errors.city = 'Required';

  if (!Array.isArray(body.curriculumInterest) || body.curriculumInterest.length === 0)
    errors.curriculumInterest = 'Select at least one';

  if (body.feeAcknowledged !== true)
    errors.feeAcknowledged = 'Required to proceed';

  // Optional-but-if-present email validations
  if (body.studentEmail && !isValidEmail(body.studentEmail))
    errors.studentEmail = 'Invalid email';
  if (body.hasParent2 && body.parent2Email && !isValidEmail(body.parent2Email))
    errors.parent2Email = 'Invalid email';

  return errors;
}

// ═══════════════════════════════════════════════════════════
// EMAIL A — Admin notification
// ═══════════════════════════════════════════════════════════
// Our social pages, shown at the foot of the parent emails so families can follow us.
const { followHTML: socialsHTML, followText: socialsText } = require('../lib/socials');

function buildAdminEmailHTML(reqDoc) {
  const r = reqDoc;
  const fullName = `${r.studentFirstName} ${r.studentLastName}`;
  const countryLabel = r.countryIso === 'OTHER' ? 'Other (remote)' : r.countryIso;

  const row = (label, value) =>
    value ? `<tr>
      <td style="padding:8px 14px;font-size:12px;color:#6b6b6b;font-weight:700;text-transform:uppercase;letter-spacing:.05em;white-space:nowrap;vertical-align:top;border-bottom:1px solid #f0e8e8;">${label}</td>
      <td style="padding:8px 14px;font-size:13.5px;color:#1a1a1a;border-bottom:1px solid #f0e8e8;">${value}</td>
    </tr>` : '';

  const sectionHeader = (label) =>
    `<tr><td colspan="2" style="padding:18px 14px 6px;font-size:11px;color:#8B1A2E;font-weight:800;text-transform:uppercase;letter-spacing:.08em;">${label}</td></tr>`;

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#080C14;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(139,26,46,.1);">

        <tr><td style="background:linear-gradient(135deg,#8B1A2E 0%,#6E1424 100%);padding:26px 30px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#C9973A;margin-bottom:6px;">New Assessment Request</div>
          <div style="font-family:Georgia,serif;font-size:22px;color:#fff;">${fullName}</div>
          <div style="font-size:13px;color:rgba(255,255,255,.8);margin-top:4px;">${countryLabel} · Ref: ${r.requestRef}</div>
        </td></tr>

        <tr><td style="padding:24px 24px 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${sectionHeader('Student')}
            ${row('Name', fullName)}
            ${row('Date of birth', r.studentDOB)}
            ${row('Grade level', r.studentGrade)}
            ${row('Current school', r.currentSchool)}
            ${row('Student email', r.studentEmail)}
            ${row('Home language(s)', r.studentLanguages)}
            ${row('Learning needs', r.learningNeeds)}

            ${sectionHeader('Parent / Guardian')}
            ${row('Name', `${r.parent1FirstName} ${r.parent1LastName} (${r.parent1Relationship})`)}
            ${row('Email', `<a href="mailto:${r.parent1Email}" style="color:#8B1A2E;">${r.parent1Email}</a>`)}
            ${row('Phone', r.parent1Phone)}
            ${row('Preferred contact', r.preferredContact)}
            ${row('Preferred time', r.preferredContactTime)}
            ${r.hasParent2 ? row('Second parent', `${r.parent2FirstName} ${r.parent2LastName} (${r.parent2Relationship}) — ${r.parent2Email || ''} ${r.parent2Phone || ''}`) : ''}

            ${sectionHeader('Location')}
            ${row('Country', countryLabel)}
            ${row('State / Province', r.stateProvince)}
            ${row('City', r.city)}
            ${row('Timezone', r.timezone)}

            ${sectionHeader('Academic')}
            ${row('Curriculum interest', (r.curriculumInterest || []).join('; '))}
            ${row('Target university', (r.targetUniversity || []).join('; '))}
            ${row('Why considering Smartious', (r.whyConsidering || []).join('; '))}
            ${row('Preferred schedule', r.preferredSchedule)}

            ${sectionHeader('Additional')}
            ${row('How they heard about us', r.howDidYouHear)}
            ${row('Additional info', r.additionalInfo)}
          </table>
        </td></tr>

        <tr><td style="padding:8px 24px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center" style="padding-top:14px;">
              <a href="${adminReviewUrl(r.requestRef)}" style="display:inline-block;background:#8B1A2E;color:#fff;padding:13px 30px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Review in Admin Portal</a>
            </td></tr>
          </table>
        </td></tr>

        <tr><td style="background:#FDFAF4;padding:16px 24px;border-top:1px solid #f0e8e8;">
          <p style="font-size:11px;color:#999;margin:0;">Submitted ${new Date(r.createdAt || Date.now()).toLocaleString('en-KE', { timeZone: 'Africa/Nairobi' })} EAT · ${r.submittedIp || ''}</p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body></html>`;
}

function buildAdminEmailText(r) {
  const fullName = `${r.studentFirstName} ${r.studentLastName}`;
  const lines = [
    `New assessment request — ${fullName} (Ref: ${r.requestRef})`,
    '',
    '--- STUDENT ---',
    `Name: ${fullName}`,
    `DOB: ${r.studentDOB}`,
    `Grade: ${r.studentGrade}`,
    `Current school: ${r.currentSchool || '—'}`,
    `Learning needs: ${r.learningNeeds || '—'}`,
    '',
    '--- PARENT ---',
    `${r.parent1FirstName} ${r.parent1LastName} (${r.parent1Relationship})`,
    `Email: ${r.parent1Email}`,
    `Phone: ${r.parent1Phone}`,
    `Preferred contact: ${r.preferredContact}`,
    '',
    '--- LOCATION ---',
    `${r.city}, ${r.stateProvince || ''} ${r.countryIso}`.trim(),
    `Timezone: ${r.timezone || '—'}`,
    '',
    '--- ACADEMIC ---',
    `Curriculum interest: ${(r.curriculumInterest || []).join('; ')}`,
    `Why considering Smartious: ${(r.whyConsidering || []).join('; ')}`,
    '',
    `Review: ${adminReviewUrl(r.requestRef)}`,
  ];
  return lines.join('\n');
}

// ═══════════════════════════════════════════════════════════
// EMAIL B — Parent confirmation
// ═══════════════════════════════════════════════════════════
function buildParentEmailHTML(r) {
  const studentFirst = r.studentFirstName;
  const parentFirst  = r.parent1FirstName;

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#080C14;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(139,26,46,.08);">

        <tr><td style="background:linear-gradient(135deg,#8B1A2E 0%,#6E1424 100%);padding:32px 36px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#C9973A;margin-bottom:8px;">Request Received</div>
          <div style="font-family:Georgia,serif;font-size:26px;color:#fff;line-height:1.25;">Thank you, ${parentFirst}.</div>
          <div style="font-size:13px;color:rgba(255,255,255,.8);margin-top:8px;">Reference: ${r.requestRef}</div>
        </td></tr>

        <tr><td style="padding:32px 36px;">
          <p style="font-size:15px;line-height:1.65;color:#2c2c2c;margin:0 0 22px;">
            We've received your assessment request for <strong>${studentFirst}</strong>. Our Head of Admissions will review the request and respond to this email address within <strong>three business days</strong>, regardless of decision.
          </p>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;border-left:4px solid #C9973A;border-radius:6px;padding:18px 22px;margin-bottom:26px;">
            <tr><td>
              <div style="font-size:11px;color:#C9973A;font-weight:700;text-transform:uppercase;letter-spacing:.08em;margin-bottom:12px;">What happens next</div>
              <ol style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.85;color:#1a1a1a;">
                <li>Confirmation email (this one) acknowledging receipt of your request</li>
                <li>Admissions decision within three business days — one of three outcomes:
                  <ul style="margin:6px 0;padding-left:18px;color:#52616B;font-size:12.5px;">
                    <li><strong style="color:#1a1a1a;">Accepted</strong> — you'll receive an invoice for the USD ${ASSESSMENT_FEE_USD} (approx KES ${ASSESSMENT_FEE_KES.toLocaleString()}) assessment fee. The diagnostic is scheduled once payment is received.</li>
                    <li><strong style="color:#1a1a1a;">More information requested</strong> — we may ask clarifying questions before deciding.</li>
                    <li><strong style="color:#1a1a1a;">Not a current fit</strong> — we'll explain why and recommend better-suited alternatives where we can.</li>
                  </ul>
                </li>
                <li>If accepted and the fee is paid: a structured diagnostic across English, Mathematics and Science (approximately 90 minutes)</li>
                <li>A written report with subject-specific recommendations, plus a 30-minute consultation with our Head of Academics</li>
                <li>A curriculum pathway recommendation and, where results indicate fit, a formal enrolment offer</li>
              </ol>
            </td></tr>
          </table>

          <p style="font-size:13px;line-height:1.65;color:#6b6b6b;margin:0 0 4px;">Please keep your reference number for any follow-up correspondence:</p>
          <p style="font-size:18px;font-family:'JetBrains Mono',monospace;color:#8B1A2E;font-weight:700;margin:0 0 26px;">${r.requestRef}</p>

          <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
            Warm regards,<br>
            <strong>Alfred Ouko</strong><br>
            Founder &amp; Head of Academics<br>
            Smartious Homeschool and eSchool
          </p>
        </td></tr>

        <tr><td style="background:#FDFAF4;padding:22px 36px;border-top:1px solid #f0e8e8;">
          <p style="font-size:12px;line-height:1.55;color:#6b6b6b;margin:0 0 8px;">Questions in the meantime? Reply to this email or contact <a href="mailto:hello@smartioushomeschool.com" style="color:#8B1A2E;">hello@smartioushomeschool.com</a>.</p>
          ${socialsHTML()}
          <p style="font-size:11px;color:#999;margin:0;">© ${new Date().getFullYear()} Smartious Homeschool and eSchool · Nairobi, Kenya · <a href="https://smartioushomeschool.com" style="color:#999;">smartioushomeschool.com</a></p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body></html>`;
}

function buildParentEmailText(r) {
  const lines = [
    `Thank you, ${r.parent1FirstName}.`,
    '',
    `We've received your assessment request for ${r.studentFirstName}. Our Head of Admissions will review the request and respond within three business days, regardless of decision.`,
    '',
    'WHAT HAPPENS NEXT',
    '1. Confirmation email (this one)',
    '2. Admissions decision within three business days:',
    `   - Accepted: invoice for USD ${ASSESSMENT_FEE_USD} (approx KES ${ASSESSMENT_FEE_KES.toLocaleString()}) assessment fee`,
    '   - More information requested: clarifying questions before deciding',
    '   - Not a current fit: explanation and alternative recommendations',
    '3. If accepted: structured diagnostic (English, Mathematics, Science — approx 90 minutes)',
    '4. Written report plus 30-minute consultation with our Head of Academics',
    '5. Curriculum pathway recommendation and enrolment offer where results indicate fit',
    '',
    `Your reference number: ${r.requestRef}`,
    '',
    'Warm regards,',
    'Alfred Ouko',
    'Founder & Head of Academics',
    'Smartious Homeschool and eSchool',
    '',
    'Questions? Reply to this email or contact hello@smartioushomeschool.com',
    '',
    ...socialsText(),
  ];
  return lines.join('\n');
}

// ═══════════════════════════════════════════════════════════
// POST /request
// ═══════════════════════════════════════════════════════════
router.post('/request', assessmentLimiter, async (req, res) => {
  try {
    const body = req.body || {};

    // ── Validate ──────────────────────────────────────────
    const errors = validatePayload(body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ ok: false, error: 'Validation failed', fieldErrors: errors });
    }

    // ── Generate reference and persist ───────────────────
    const requestRef = await generateRequestRef();

    const doc = await AssessmentRequest.create({
      studentFirstName: body.studentFirstName.trim(),
      studentLastName:  body.studentLastName.trim(),
      studentDOB:       body.studentDOB,
      studentGrade:     body.studentGrade,
      currentSchool:    (body.currentSchool || '').trim(),
      studentEmail:     (body.studentEmail || '').trim(),
      studentLanguages: (body.studentLanguages || '').trim(),
      learningNeeds:    (body.learningNeeds || '').trim(),

      parent1FirstName:    body.parent1FirstName.trim(),
      parent1LastName:     body.parent1LastName.trim(),
      parent1Relationship: body.parent1Relationship,
      parent1Email:        body.parent1Email.trim().toLowerCase(),
      parent1Phone:        body.parent1Phone.trim(),

      hasParent2:          !!body.hasParent2,
      parent2FirstName:    (body.parent2FirstName || '').trim(),
      parent2LastName:     (body.parent2LastName || '').trim(),
      parent2Relationship: body.parent2Relationship || '',
      parent2Email:        (body.parent2Email || '').trim().toLowerCase(),
      parent2Phone:        (body.parent2Phone || '').trim(),

      preferredContact:     body.preferredContact,
      preferredContactTime: (body.preferredContactTime || '').trim(),

      countryIso:    body.countryIso,
      stateProvince: (body.stateProvince || '').trim(),
      city:          body.city.trim(),
      timezone:      (body.timezone || '').trim(),

      curriculumInterest: Array.isArray(body.curriculumInterest) ? body.curriculumInterest : [],
      targetUniversity:   Array.isArray(body.targetUniversity) ? body.targetUniversity : [],
      whyConsidering:      Array.isArray(body.whyConsidering) ? body.whyConsidering : [],
      preferredSchedule:  (body.preferredSchedule || '').trim(),

      howDidYouHear:  body.howDidYouHear || '',
      additionalInfo: (body.additionalInfo || '').trim(),

      feeAcknowledged: body.feeAcknowledged === true,

      status: 'awaiting_review',
      requestRef,

      submittedIp:        req.ip || req.headers['x-forwarded-for'] || '',
      submittedUserAgent: req.headers['user-agent'] || '',
    });

    console.log('[assessment] new request created:', requestRef, '—', doc.studentFirstName, doc.studentLastName);

    // ── Send both emails in parallel ─────────────────────
    const t = getTransporter();
    const from = process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>';

    const emailResults = await Promise.allSettled([
      t ? t.sendMail({
        from,
        to: ADMIN_NOTIFY_EMAIL,
        subject: `New assessment request — ${doc.studentFirstName} ${doc.studentLastName} (${doc.countryIso})`,
        html: buildAdminEmailHTML(doc),
        text: buildAdminEmailText(doc),
      }) : Promise.reject(new Error('No transporter configured')),

      t ? t.sendMail({
        from,
        to: doc.parent1Email,
        subject: `Your Smartious assessment request — ${doc.studentFirstName} ${doc.studentLastName}`,
        html: buildParentEmailHTML(doc),
        text: buildParentEmailText(doc),
      }) : Promise.reject(new Error('No transporter configured')),
    ]);

    emailResults.forEach((result, i) => {
      const label = i === 0 ? 'admin notification' : 'parent confirmation';
      if (result.status === 'rejected') {
        console.error(`[assessment] Failed to send ${label} email for ${requestRef}:`, result.reason?.message || result.reason);
      } else {
        console.log(`[assessment] Sent ${label} email for ${requestRef}`);
      }
    });

    // Request succeeds even if email sending fails — the record
    // is saved either way. Email failures are logged, not surfaced
    // to the family (they'd just retry and create a duplicate).
    return res.json({ ok: true, requestRef });

  } catch (err) {
    console.error('[assessment request]', err.message);

    if (err.code === 11000) {
      // Extremely rare requestRef collision — ask the client to retry
      return res.status(500).json({ ok: false, error: 'Could not generate a unique reference. Please try submitting again.' });
    }

    return res.status(500).json({ ok: false, error: 'Something went wrong while submitting your request. Please try again or email hello@smartioushomeschool.com directly.' });
  }
});


// ═══════════════════════════════════════════════════════════
// EMAIL C — "More information requested" notice to parent
// ═══════════════════════════════════════════════════════════
function buildInfoRequestedHTML(r, message) {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#080C14;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(139,26,46,.08);">
        <tr><td style="background:linear-gradient(135deg,#8B1A2E 0%,#6E1424 100%);padding:32px 36px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#C9973A;margin-bottom:8px;">A Quick Follow-Up</div>
          <div style="font-family:Georgia,serif;font-size:24px;color:#fff;line-height:1.25;">We need a little more information</div>
          <div style="font-size:13px;color:rgba(255,255,255,.8);margin-top:8px;">Reference: ${r.requestRef}</div>
        </td></tr>
        <tr><td style="padding:32px 36px;">
          <p style="font-size:15px;line-height:1.65;color:#2c2c2c;margin:0 0 18px;">
            Dear ${r.parent1FirstName},
          </p>
          <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 18px;">
            Thank you for your assessment request for ${r.studentFirstName}. Before our Head of Admissions can make a decision, we'd like to ask:
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;border-left:4px solid #C9973A;border-radius:6px;padding:18px 22px;margin-bottom:24px;">
            <tr><td style="font-size:14px;line-height:1.7;color:#1a1a1a;white-space:pre-line;">${message || 'Please reply to this email with any additional details about your enquiry.'}</td></tr>
          </table>
          <p style="font-size:14px;line-height:1.65;color:#2c2c2c;margin:0 0 22px;">
            Simply reply to this email with the requested information and we'll continue the review right away.
          </p>
          <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
            Warm regards,<br><strong>Alfred Ouko</strong><br>Founder &amp; Head of Academics<br>Smartious Homeschool and eSchool
          </p>
        </td></tr>
        <tr><td style="background:#FDFAF4;padding:22px 36px;border-top:1px solid #f0e8e8;">
          <p style="font-size:11px;color:#999;margin:0;">© ${new Date().getFullYear()} Smartious Homeschool and eSchool · smartioushomeschool.com</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function buildInfoRequestedText(r, message) {
  return [
    `Dear ${r.parent1FirstName},`,
    '',
    `Thank you for your assessment request for ${r.studentFirstName}. Before our Head of Admissions can make a decision, we'd like to ask:`,
    '',
    message || 'Please reply to this email with any additional details about your enquiry.',
    '',
    "Simply reply to this email with the requested information and we'll continue the review right away.",
    '',
    'Warm regards,',
    'Alfred Ouko',
    'Founder & Head of Academics',
    'Smartious Homeschool and eSchool',
  ].join('\n');
}

// ═══════════════════════════════════════════════════════════
// EMAIL D — "Declined" notice to parent
// ═══════════════════════════════════════════════════════════
function buildDeclinedHTML(r, message) {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#080C14;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(139,26,46,.08);">
        <tr><td style="background:linear-gradient(135deg,#52616B 0%,#3B454D 100%);padding:32px 36px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#C9973A;margin-bottom:8px;">Assessment Request Update</div>
          <div style="font-family:Georgia,serif;font-size:24px;color:#fff;line-height:1.25;">Thank you for your interest in Smartious</div>
          <div style="font-size:13px;color:rgba(255,255,255,.8);margin-top:8px;">Reference: ${r.requestRef}</div>
        </td></tr>
        <tr><td style="padding:32px 36px;">
          <p style="font-size:15px;line-height:1.65;color:#2c2c2c;margin:0 0 18px;">
            Dear ${r.parent1FirstName},
          </p>
          <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 18px;">
            Thank you for submitting an assessment request for ${r.studentFirstName}. After careful review, we don't believe we're the right fit at this time.
          </p>
          ${message ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;border-left:4px solid #C9973A;border-radius:6px;padding:18px 22px;margin-bottom:24px;">
            <tr><td style="font-size:14px;line-height:1.7;color:#1a1a1a;white-space:pre-line;">${message}</td></tr>
          </table>` : ''}
          <p style="font-size:14px;line-height:1.65;color:#2c2c2c;margin:0 0 22px;">
            We're grateful for the time you took to share details about ${r.studentFirstName}, and we wish your family all the best in finding the right educational fit.
          </p>
          <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
            Warm regards,<br><strong>Alfred Ouko</strong><br>Founder &amp; Head of Academics<br>Smartious Homeschool and eSchool
          </p>
        </td></tr>
        <tr><td style="background:#FDFAF4;padding:22px 36px;border-top:1px solid #f0e8e8;">
          <p style="font-size:11px;color:#999;margin:0;">© ${new Date().getFullYear()} Smartious Homeschool and eSchool · smartioushomeschool.com</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function buildDeclinedText(r, message) {
  return [
    `Dear ${r.parent1FirstName},`,
    '',
    `Thank you for submitting an assessment request for ${r.studentFirstName}. After careful review, we don't believe we're the right fit at this time.`,
    '',
    message || '',
    '',
    `We're grateful for the time you took to share details about ${r.studentFirstName}, and we wish your family all the best in finding the right educational fit.`,
    '',
    'Warm regards,',
    'Alfred Ouko',
    'Founder & Head of Academics',
    'Smartious Homeschool and eSchool',
  ].filter(Boolean).join('\n');
}

// ═══════════════════════════════════════════════════════════
// EMAIL E — Acceptance + payment invoice to parent
// ═══════════════════════════════════════════════════════════
function buildAcceptedHTML(r, invoice) {
  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#080C14;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(139,26,46,.08);">
        <tr><td style="background:linear-gradient(135deg,#166534 0%,#14532D 100%);padding:32px 36px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#86EFAC;margin-bottom:8px;">Great news</div>
          <div style="font-family:Georgia,serif;font-size:26px;color:#fff;line-height:1.25;">Your request has been accepted</div>
          <div style="font-size:13px;color:rgba(255,255,255,.8);margin-top:8px;">Reference: ${r.requestRef}</div>
        </td></tr>
        <tr><td style="padding:32px 36px;">
          <p style="font-size:15px;line-height:1.65;color:#2c2c2c;margin:0 0 18px;">
            Dear ${r.parent1FirstName},
          </p>
          <p style="font-size:14.5px;line-height:1.7;color:#2c2c2c;margin:0 0 18px;">
            We're pleased to accept your assessment request for <strong>${r.studentFirstName}</strong>. Invoice <strong>${invoice.invoiceNo}</strong> for the assessment fee of <strong>USD ${ASSESSMENT_FEE_USD}</strong> (approx KES ${ASSESSMENT_FEE_KES.toLocaleString()}) is attached to this email. Payment details are below.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F0FDF4;border-left:4px solid #166534;border-radius:6px;padding:16px 20px;margin-bottom:26px;">
            <tr><td>
              <div style="font-size:12px;color:#166534;font-weight:700;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px;">What you're paying for</div>
              <ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.8;color:#1a1a1a;">
                <li>Structured diagnostic across English, Mathematics and Science (~90 minutes)</li>
                <li>Detailed written report with subject-specific recommendations</li>
                <li>30-minute consultation with our Head of Academics</li>
                <li>Curriculum pathway recommendation</li>
              </ul>
            </td></tr>
          </table>
          ${payButtonHTML(invoice)}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:22px;">
            <tr>
              <td width="50%" valign="top" style="padding-right:8px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #f0e8e8;border-radius:8px;overflow:hidden;">
                  <tr><td style="background:#8B1A2E;padding:8px 14px;">
                    <div style="font-size:11px;font-weight:800;color:#fff;letter-spacing:.06em;text-transform:uppercase;">M-Pesa</div>
                    <div style="font-size:10px;color:#F7CED4;">Paying from Kenya</div>
                  </td></tr>
                  <tr><td style="padding:12px 14px;">
                    <div style="font-size:10px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Paybill</div>
                    <div style="font-size:15px;font-weight:800;color:#1a1a1a;margin-bottom:8px;">247247</div>
                    <div style="font-size:10px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Account</div>
                    <div style="font-size:15px;font-weight:800;color:#1a1a1a;margin-bottom:8px;">745021</div>
                    <div style="font-size:10px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Reference</div>
                    <div style="font-size:13px;font-weight:700;color:#8B1A2E;">${invoice.invoiceNo}</div>
                  </td></tr>
                </table>
              </td>
              <td width="50%" valign="top" style="padding-left:8px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #f0e8e8;border-radius:8px;overflow:hidden;">
                  <tr><td style="background:#C9973A;padding:8px 14px;">
                    <div style="font-size:11px;font-weight:800;color:#fff;letter-spacing:.06em;text-transform:uppercase;">Bank Transfer</div>
                    <div style="font-size:10px;color:#FDFAF4;">Paying from outside Kenya</div>
                  </td></tr>
                  <tr><td style="padding:12px 14px;">
                    <div style="font-size:10px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Bank</div>
                    <div style="font-size:13px;font-weight:700;color:#1a1a1a;margin-bottom:8px;">Equity Bank Kenya</div>
                    <div style="font-size:10px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">Account</div>
                    <div style="font-size:14px;font-weight:800;color:#1a1a1a;margin-bottom:8px;">0910186607556</div>
                    <div style="font-size:10px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em;">SWIFT</div>
                    <div style="font-size:13px;font-weight:700;color:#1a1a1a;">EQBLKENA</div>
                  </td></tr>
                </table>
              </td>
            </tr>
          </table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;border-left:3px solid #C9973A;border-radius:4px;margin-bottom:24px;">
            <tr><td style="padding:12px 16px;">
              <p style="margin:0;font-size:12.5px;color:#2c2c2c;line-height:1.6;">
                Please quote <strong>${invoice.invoiceNo}</strong> as the payment reference, and send the confirmation message to <a href="mailto:hello@smartioushomeschool.com" style="color:#8B1A2E;">hello@smartioushomeschool.com</a> so we can allocate it promptly.
              </p>
            </td></tr>
          </table>
          <p style="font-size:13px;line-height:1.6;color:#6B6B6B;margin:0 0 22px;">
            Once payment is received, our Head of Admissions will contact you within one business day to schedule the assessment at a time that suits your timezone.
          </p>
          <p style="font-size:13.5px;line-height:1.65;color:#2c2c2c;margin:0;">
            Warm regards,<br>
            <span style="font-size:11px;color:#6B6B6B;">Issued by</span><br>
            <strong style="color:#8B1A2E;font-size:15px;">Manuela Murithi</strong><br>Head of Admission Team<br>Smartious Edtech
          </p>
        </td></tr>
        <tr><td style="background:#FDFAF4;padding:22px 36px;border-top:1px solid #f0e8e8;">
          ${socialsHTML()}
          <p style="font-size:11px;color:#999;margin:0;">Questions? Reply to this email or contact <a href="mailto:hello@smartioushomeschool.com" style="color:#8B1A2E;">hello@smartioushomeschool.com</a></p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function buildAcceptedText(r, invoice) {
  return [
    `Dear ${r.parent1FirstName},`,
    '',
    `Great news — we've accepted your assessment request for ${r.studentFirstName}.`,
    '',
    `Invoice ${invoice.invoiceNo} for the assessment fee of USD ${ASSESSMENT_FEE_USD} (approx KES ${ASSESSMENT_FEE_KES.toLocaleString()}) is attached to this email.`,
    '',
    ...(payUrlFor(invoice) ? ['PAYING ONLINE (card or mobile money):', '  ' + payUrlFor(invoice), '  Charged in Kenya shillings at the day\u2019s rate, which includes the card processing fee. The exact amount is shown before you pay.', ''] : []),
    'PAYING FROM KENYA (M-Pesa):',
    '  Paybill:   247247',
    '  Account:   745021',
    `  Reference: ${invoice.invoiceNo}`,
    '',
    'PAYING FROM OUTSIDE KENYA (Bank transfer):',
    '  Bank:    Equity Bank Kenya',
    '  Account: 0910186607556',
    '  SWIFT:   EQBLKENA',
    '',
    `Please quote ${invoice.invoiceNo} as the payment reference and send the confirmation to hello@smartioushomeschool.com.`,
    '',
    'This covers:',
    '- Structured diagnostic across English, Mathematics and Science (~90 minutes)',
    '- Detailed written report with subject-specific recommendations',
    '- 30-minute consultation with our Head of Academics',
    '',
    'Warm regards,',
    '',
    'Issued by',
    'Manuela Murithi',
    'Head of Admission Team',
    'Smartious Edtech',
    '',
    ...socialsText(),
  ].join('\n');
}

// ═══════════════════════════════════════════════════════════
// GET /requests — list with filters + pagination (admin only)
// Query params: status, search, page (1-based), limit
// ═══════════════════════════════════════════════════════════
router.get('/requests', auth, requireRole('admin', 'sales', 'ops_manager'), async (req, res) => {
  try {
    const { status, outcome, search, page = 1, limit = 25 } = req.query;
    const filter = {};

    if (status && status !== 'all') filter.status = status;
    // Outcome: enrolled, waiting, pulled_out, or 'none' for not yet marked.
    if (outcome === 'none') filter.outcome = { $in: ['', null] };
    else if (['enrolled', 'waiting', 'pulled_out'].includes(outcome)) filter.outcome = outcome;

    if (search && String(search).trim()) {
      const term = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { studentFirstName: { $regex: term, $options: 'i' } },
        { studentLastName:  { $regex: term, $options: 'i' } },
        { parent1FirstName: { $regex: term, $options: 'i' } },
        { parent1LastName:  { $regex: term, $options: 'i' } },
        { parent1Email:     { $regex: term, $options: 'i' } },
        { requestRef:       { $regex: term, $options: 'i' } },
      ];
    }

    const pageNum  = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip     = (pageNum - 1) * limitNum;

    const [requests, total, statusCounts, outcomeRows] = await Promise.all([
      AssessmentRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .select('-submittedUserAgent')
        .lean(),
      AssessmentRequest.countDocuments(filter),
      AssessmentRequest.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      AssessmentRequest.aggregate([
        { $group: { _id: { $ifNull: ['$outcome', ''] }, count: { $sum: 1 } } },
      ]),
    ]);
    const outcomeCounts = { enrolled: 0, waiting: 0, pulled_out: 0, none: 0 };
    outcomeRows.forEach(c => { outcomeCounts[c._id || 'none'] = (outcomeCounts[c._id || 'none'] || 0) + c.count; });

    const counts = { awaiting_review: 0, info_requested: 0, accepted: 0, declined: 0, payment_pending: 0, payment_received: 0, withdrawn: 0 };
    statusCounts.forEach(c => { if (c._id in counts) counts[c._id] = c.count; });

    return res.json({
      ok: true,
      data: {
        requests,
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
        counts,
        outcomeCounts,
      },
    });
  } catch (err) {
    console.error('[assessment list]', err.message);
    return res.status(500).json({ ok: false, error: 'Failed to load requests.' });
  }
});

// ═══════════════════════════════════════════════════════════
// GET /requests/:id — single request detail (admin only)
// ═══════════════════════════════════════════════════════════
router.get('/requests/:id', auth, requireRole('admin', 'sales', 'ops_manager'), async (req, res) => {
  try {
    const doc = await AssessmentRequest.findById(req.params.id)
      .populate('reviewedBy', 'firstName lastName email')
      .lean();
    if (!doc) return res.status(404).json({ ok: false, error: 'Request not found.' });
    return res.json({ ok: true, data: { request: doc } });
  } catch (err) {
    console.error('[assessment get]', err.message);
    return res.status(500).json({ ok: false, error: 'Failed to load request.' });
  }
});

// ═══════════════════════════════════════════════════════════
// PATCH /requests/:id — update status / notes (admin only)
// Body: { status?, internalNotes?, message? }
//   status        — one of the four enum values
//   internalNotes — admin-only notes, always saved if provided
//   message       — optional custom text included in the
//                   "info_requested" or "declined" parent email
//
// Triggers a parent email automatically when status changes to
// 'info_requested' or 'declined'. 'accepted' does NOT send an
// email here — that's tied to the separate Paystack invoicing
// workflow which is out of scope for this endpoint.
// ═══════════════════════════════════════════════════════════
router.patch('/requests/:id', auth, requireRole('admin', 'ops_manager', 'sales'), async (req, res) => {
  try {
    const { status, internalNotes, message } = req.body || {};
    const doc = await AssessmentRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ ok: false, error: 'Request not found.' });

    const VALID_STATUSES = ['awaiting_review', 'info_requested', 'accepted', 'payment_pending', 'declined'];
    const statusChanged = status && status !== doc.status;

    // For 'accepted' we don't save yet — Paystack must succeed first.
    // For all other statuses, save immediately.
    if (status && status !== 'accepted') {
      if (!VALID_STATUSES.includes(status))
        return res.status(400).json({ ok: false, error: 'Invalid status value.' });
      doc.status = status;
      doc.reviewedAt = new Date();
      doc.reviewedBy = req.user._id;
    }

    if (internalNotes !== undefined) {
      doc.internalNotes = String(internalNotes).trim();
    }

    // Save now for non-accept transitions; accept saves after Paystack succeeds
    if (status !== 'accepted') {
      await doc.save();
    }

    // Fire appropriate email on status transition
    if (statusChanged) {
      const t = getTransporter();
      const from = process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>';

      if (status === 'accepted') {
        // ── Issue an assessment fee invoice ───────────────────
        // The parent receives a normal Smartious invoice with both
        // payment panels (M-Pesa paybill and bank transfer), exactly
        // as for tuition. No card checkout is created here.
        try {
          const studentFullName = `${doc.studentFirstName} ${doc.studentLastName}`.trim();
          const parentFullName  = `${doc.parent1FirstName} ${doc.parent1LastName}`.trim();

          const dueDate = new Date();
          dueDate.setDate(dueDate.getDate() + 7);

          const invoice = await issueInvoice({
            billedToName:  parentFullName,
            billedToEmail: doc.parent1Email,
            studentName:   studentFullName,
            studentGrade:  doc.gradeApplyingFor || '',
            programmeLabel: 'Diagnostic Assessment',
            purpose: 'assessment',
            dueDate,
            currency: 'USD',
            lineItems: [{
              // Kept short so it renders on one line in the PDF table.
              description: `Diagnostic assessment fee — ${studentFullName}`,
              amount: ASSESSMENT_FEE_USD,
            }],
            notes: `Assessment reference ${doc.requestRef}.`,
            // Assessment acceptances are handled by the admissions team,
            // so the invoice is signed by the Head of Admission Team.
            issuedByRole: 'sales',
            issuedBy: req.user._id,
            sendEmail: false,   // the acceptance email below carries the detail
          });

          doc.invoiceId     = invoice._id;
          doc.invoiceNo     = invoice.invoiceNo;
          doc.status        = 'payment_pending';
          doc.invoiceSentAt = new Date();
          doc.reviewedAt    = new Date();
          doc.reviewedBy    = req.user._id;
          await doc.save();
          console.log(`[assessment] Invoice ${invoice.invoiceNo} issued for ${doc.requestRef}`);

          if (t) {
            // Attach the invoice PDF so the parent has the same document
            // they would receive from the billing screen.
            let attachments = [];
            try {
              const { buildInvoicePdfBuffer } = require('../lib/invoicePdf');
              const pdf = await buildInvoicePdfBuffer(invoice);
              attachments = [{ filename: `${invoice.invoiceNo}.pdf`, content: pdf, contentType: 'application/pdf' }];
            } catch (pdfErr) {
              console.error('[assessment] invoice PDF failed:', pdfErr.message);
            }
            t.sendMail({
              from, to: doc.parent1Email,
              subject: `Your Smartious assessment request is accepted — invoice ${invoice.invoiceNo}`,
              html: buildAcceptedHTML(doc, invoice),
              text: buildAcceptedText(doc, invoice),
              attachments,
            })
              .then(() => console.log(`[assessment] Sent acceptance+invoice email for ${doc.requestRef}`))
              .catch(e => console.error(`[assessment] Failed to send acceptance email for ${doc.requestRef}:`, e.message));
          }
        } catch (invErr) {
          console.error(`[assessment] Invoice creation failed for ${doc.requestRef}:`, invErr.message);
          return res.status(500).json({ ok: false, error: 'Request accepted but the invoice could not be created: ' + invErr.message });
        }

      } else if (status === 'info_requested' || status === 'declined') {
        if (t) {
          const mail = status === 'info_requested'
            ? {
                from, to: doc.parent1Email,
                subject: `A quick follow-up on your Smartious assessment request — ${doc.requestRef}`,
                html: buildInfoRequestedHTML(doc, message),
                text: buildInfoRequestedText(doc, message),
              }
            : {
                from, to: doc.parent1Email,
                subject: `Update on your Smartious assessment request — ${doc.requestRef}`,
                html: buildDeclinedHTML(doc, message),
                text: buildDeclinedText(doc, message),
              };
          t.sendMail(mail)
            .then(() => console.log(`[assessment] Sent ${status} email for ${doc.requestRef}`))
            .catch(e => console.error(`[assessment] Failed to send ${status} email for ${doc.requestRef}:`, e.message));
        } else {
          console.error('[assessment] No transporter — could not send', status, 'email for', doc.requestRef);
        }
      }
    }

    return res.json({ ok: true, data: { request: doc } });
  } catch (err) {
    console.error('[assessment patch]', err.message);
    return res.status(500).json({ ok: false, error: 'Failed to update request.' });
  }
});

// ═══════════════════════════════════════════════════════════
// GET /payment-callback
// Paystack redirects here after payment (success or failure).
// Public endpoint — no auth (parent is not a logged-in user).
// Verifies the transaction with Paystack API, updates status
// to 'payment_received', then redirects parent to a result page.
// ═══════════════════════════════════════════════════════════
// LEGACY: assessment fees are now invoiced rather than collected by
// card, so no new Paystack links are created. This route remains so
// that any link issued before the change still resolves correctly.
router.get('/payment-callback', async (req, res) => {
  const { reference, trxref } = req.query;
  const ref = reference || trxref;

  const frontendBase = (process.env.CLIENT_URL || 'https://smartioushomeschool.com').replace(/\/$/, '');

  if (!ref) {
    return res.redirect(`${frontendBase}/assessment/payment-result?status=error&reason=missing_reference`);
  }

  try {
    // Verify with Paystack
    const { data: psData } = await axios.get(
      `${PS_BASE}/transaction/verify/${encodeURIComponent(ref)}`,
      { headers: psHeaders() }
    );

    const txn = psData?.data;
    const requestDoc = await AssessmentRequest.findOne({ paystackReference: ref });

    if (!requestDoc) {
      console.error('[assessment callback] No request found for reference:', ref);
      return res.redirect(`${frontendBase}/assessment/payment-result?status=error&reason=not_found`);
    }

    if (txn?.status === 'success') {
      requestDoc.status      = 'payment_received';
      requestDoc.paidAt      = new Date();
      requestDoc.paystackData = txn;
      await requestDoc.save();
      console.log(`[assessment] Payment received for ${requestDoc.requestRef}`);

      // The invoice is the source of truth: if this request carries one,
      // settle it through the shared path (receipt, billing clock).
      // Idempotent, so a parent reloading the callback changes nothing.
      // The legacy links charged the assessment fee itself, so a paid
      // link settles the invoice in full; Paystack's amount/currency
      // are recorded in the note for the accounts team.
      if (requestDoc.invoiceId) {
        try {
          const { markInvoicePaid } = require('../lib/markInvoicePaid');
          const cur = String(txn.currency || '').toUpperCase();
          await markInvoicePaid(requestDoc.invoiceId, {
            paidAt: txn.paid_at ? new Date(txn.paid_at) : new Date(),
            note: `Paystack ${ref}: ${cur} ${Math.round(Number(txn.amount || 0)) / 100}`,
            source: 'paystack-legacy',
          });
        } catch (e) {
          console.error(`[assessment callback] invoice settle failed for ${requestDoc.requestRef}:`, e.message);
        }
      }

      // Notify admin
      const t = getTransporter();
      const from = process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>';
      if (t) {
        t.sendMail({
          from,
          to: ADMIN_NOTIFY_EMAIL,
          subject: `Assessment fee paid — ${requestDoc.studentFirstName} ${requestDoc.studentLastName} (${requestDoc.requestRef})`,
          html: `<p>The assessment fee for <strong>${requestDoc.studentFirstName} ${requestDoc.studentLastName}</strong> (Ref: ${requestDoc.requestRef}) has been paid.<br>Amount: KES ${Math.round((txn.amount || 0) / 100).toLocaleString()}<br>Schedule the assessment now.</p>`,
          text: `Assessment fee paid — ${requestDoc.requestRef}\nAmount: KES ${Math.round((txn.amount || 0) / 100).toLocaleString()}\nSchedule the assessment now.`,
        }).catch(e => console.error('[assessment callback] admin notify email failed:', e.message));
      }

      return res.redirect(`${frontendBase}/assessment/payment-result?status=success&ref=${encodeURIComponent(requestDoc.requestRef)}&name=${encodeURIComponent(requestDoc.studentFirstName)}`);
    } else {
      requestDoc.paystackData = txn;
      await requestDoc.save();
      console.log(`[assessment] Payment not successful for ${requestDoc.requestRef}:`, txn?.status);
      return res.redirect(`${frontendBase}/assessment/payment-result?status=failed&ref=${encodeURIComponent(requestDoc.requestRef)}&payUrl=${encodeURIComponent(requestDoc.paystackAuthUrl || '')}`);
    }
  } catch (err) {
    console.error('[assessment callback] error:', err.message);
    return res.redirect(`${frontendBase}/assessment/payment-result?status=error&reason=${encodeURIComponent(err.message)}`);
  }
});

// ── Resend the acceptance + invoice email ────────────────────────────
// Parents sometimes never receive the one-shot acceptance email (spam,
// typo, full inbox). Staff can resend it here, optionally to a corrected
// address, with the invoice PDF re-attached. Only for accepted requests
// that already have their invoice.
router.post('/requests/:id/resend-acceptance', auth, requireRole('admin', 'ops_manager', 'sales', 'accountant', 'dos'), async (req, res) => {
  try {
    const doc = await AssessmentRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });
    // Acceptance moves through payment statuses (Paystack), so any
    // post-acceptance state qualifies for a resend.
    const POST_ACCEPT = ['accepted', 'payment_pending', 'payment_received'];
    if (POST_ACCEPT.includes(doc.status) === false)
      return res.status(400).json({ success: false, message: 'This request has not been accepted yet, so there is no acceptance email to resend.' });
    if (!doc.invoiceId) return res.status(400).json({ success: false, message: 'No invoice is linked to this acceptance yet.' });

    const Invoice = require('../models/Invoice');
    const invoice = await Invoice.findById(doc.invoiceId);
    if (!invoice) return res.status(404).json({ success: false, message: 'The linked invoice no longer exists.' });

    const t = getTransporter();
    if (!t) return res.status(503).json({ success: false, message: 'Email is not configured on the server.' });
    const from = process.env.EMAIL_FROM || 'Smartious Homeschool <no-reply@smartioushomeschool.com>';

    const overrideEmail = String(req.body?.email || '').trim();
    const to = overrideEmail || doc.parent1Email;
    if (!to) return res.status(400).json({ success: false, message: 'No parent email on file - provide one in the request body.' });

    let attachments = [];
    try {
      const { buildInvoicePdfBuffer } = require('../lib/invoicePdf');
      const pdf = await buildInvoicePdfBuffer(invoice);
      attachments = [{ filename: `${invoice.invoiceNo}.pdf`, content: pdf, contentType: 'application/pdf' }];
    } catch (pdfErr) {
      console.error('[assessment] resend: invoice PDF failed:', pdfErr.message);
    }

    await t.sendMail({
      from, to,
      subject: `Your Smartious assessment request is accepted - invoice ${invoice.invoiceNo}`,
      html: buildAcceptedHTML(doc, invoice),
      text: buildAcceptedText(doc, invoice),
      attachments,
    });
    console.log(`[assessment] Resent acceptance+invoice email for ${doc.requestNo || doc._id} to ${to}`);
    res.json({ success: true, message: `Acceptance email resent to ${to}.` });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// PATCH /api/assessment/requests/:id/outcome
//   { outcome: 'enrolled' | 'waiting' | 'pulled_out' | '', note?, feePaid?, feeMethod? }
// Staff mark what became of a request, whatever its payment status.
//   enrolled    follow-ups stop. With feePaid, the assessment invoice is
//               marked paid (for a family that paid in cash, say) and the
//               receipt is sent.
//   waiting     follow-ups pause until the mark is cleared.
//   pulled_out  the unpaid invoice is removed and the request is closed,
//               as when the family uses the link in the follow-up email.
//   ''          clears the mark; follow-ups resume on an unpaid invoice.
// ═══════════════════════════════════════════════════════════════
const { publicPage, esc: escPage } = require('../lib/publicPage');
const { readWithdrawToken, isAssessmentInvoice } = require('../lib/assessmentFollowUp');
const WithdrawInvoice = require('../models/Invoice');
const { sendReminder } = require('../lib/invoiceReminders');
const { markInvoicePaid: markPaid } = require('../lib/markInvoicePaid');

const OUTCOME_STOP = { enrolled: 'The student enrolled: follow-ups stopped', waiting: 'The family is waiting for the right time: follow-ups paused' };
router.patch('/requests/:id/outcome', auth, requireRole('admin', 'ops_manager', 'sales'), async (req, res) => {
  try {
    const outcome = String(req.body?.outcome || '');
    if (!['', 'enrolled', 'waiting', 'pulled_out'].includes(outcome)) return res.status(400).json({ success: false, message: 'Unknown outcome.' });
    const note = String(req.body?.note || '').trim().slice(0, 500);
    const doc = await AssessmentRequest.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Request not found.' });

    const Invoice = WithdrawInvoice;
    const inv = doc.invoiceId ? await Invoice.findById(doc.invoiceId) : null;
    const unpaid = !!inv && inv.status !== 'paid' && inv.status !== 'cancelled' && Number(inv.totalDue || 0) - Number(inv.paidAmount || 0) > 0;
    const who = [req.user?.firstName, req.user?.lastName].filter(Boolean).join(' ') || req.user?.email || 'staff';
    const said = [];

    if (outcome === 'enrolled' && unpaid && req.body?.feePaid) {
      const method = String(req.body?.feeMethod || 'Cash').trim().slice(0, 60) || 'Cash';
      await markPaid(inv._id, { paidAmount: Number(inv.totalDue || 0), paidAt: new Date(), note: `${method}, recorded when the student was marked enrolled by ${who}`, source: 'manual', actorId: req.user?._id || null });
      if (doc.status === 'payment_pending' || doc.status === 'accepted') doc.status = 'payment_received';
      if (!doc.paidAt) doc.paidAt = new Date();
      said.push(`Invoice ${inv.invoiceNo} marked paid (${method}).`);
    } else if ((outcome === 'enrolled' || outcome === 'waiting') && unpaid) {
      await Invoice.updateOne({ _id: inv._id }, { $set: { autoRemind: false, remindersStoppedAt: new Date(), remindersStoppedReason: OUTCOME_STOP[outcome] } });
      said.push(outcome === 'waiting' ? 'Follow-ups are paused.' : `Follow-ups stopped. Invoice ${inv.invoiceNo} is still unpaid.`);
    } else if (outcome === 'pulled_out' && unpaid) {
      if (Number(inv.paidAmount || 0) > 0) {
        await Invoice.updateOne({ _id: inv._id }, { $set: { autoRemind: false, remindersStoppedAt: new Date(), remindersStoppedReason: 'The family pulled out: follow-ups stopped' } });
        said.push(`Invoice ${inv.invoiceNo} has a payment on it, so it was kept. Follow-ups stopped.`);
      } else {
        await Invoice.deleteOne({ _id: inv._id });
        console.log(`[assessment] invoice ${inv.invoiceNo} removed: ${doc.requestRef} marked pulled out by ${who} at ${new Date().toISOString()}`);
        doc.invoiceId = null;
        doc.status = 'withdrawn';
        said.push(`Invoice ${inv.invoiceNo} removed.`);
      }
    } else if (outcome === '' && unpaid && inv.autoRemind === false && /follow-ups (stopped|paused)$/.test(String(inv.remindersStoppedReason || ''))) {
      await Invoice.updateOne({ _id: inv._id }, { $set: { autoRemind: true, followUpRestartedAt: new Date(), remindersStoppedAt: null, remindersStoppedReason: '' } });
      said.push('Follow-ups resumed.');
    }

    doc.outcome = outcome;
    doc.outcomeAt = outcome ? new Date() : null;
    doc.outcomeBy = outcome ? (req.user?._id || null) : null;
    doc.outcomeNote = outcome ? note : '';
    await doc.save();
    const label = { enrolled: 'Marked enrolled.', waiting: 'Marked waiting for the right time.', pulled_out: 'Marked pulled out.', '': 'Outcome cleared.' }[outcome];
    return res.json({ success: true, message: [label, ...said].join(' '), data: { request: doc.toObject() } });
  } catch (e) {
    console.error('[assessment/outcome]', e);
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// POST /api/assessment/follow-ups  { send?: true }
// Follow up every assessment that was accepted and invoiced but not yet
// paid, with the current follow-up email. Without `send` it only reports
// who would be written to. With it, each family is emailed now, their
// invoice is marked as an assessment invoice, and the two-day follow-ups
// are switched (back) on, including where the old three-week rule had
// stopped them. Sending runs in the background; admissions is emailed a
// summary when it finishes.
// ═══════════════════════════════════════════════════════════════
let followUpRunning = false;
async function pendingAssessmentInvoices() {
  // Families already marked enrolled, waiting or pulled out are left alone.
  const requests = await AssessmentRequest.find({ status: 'payment_pending', invoiceId: { $ne: null }, outcome: { $in: ['', null] } })
    .select('requestRef studentFirstName studentLastName parent1FirstName parent1LastName parent1Email invoiceId invoiceNo').lean();
  const out = { ready: [], skipped: [] };
  for (const r of requests) {
    const inv = await WithdrawInvoice.findById(r.invoiceId);
    const who = `${r.studentFirstName || ''} ${r.studentLastName || ''}`.trim();
    const balance = inv ? Number(inv.totalDue || 0) - Number(inv.paidAmount || 0) : 0;
    const why = !inv ? 'invoice not found' : inv.status === 'paid' || balance <= 0 ? 'already paid' : inv.status === 'cancelled' ? 'invoice cancelled' : inv.status === 'draft' ? 'invoice is a draft' : '';
    if (why) out.skipped.push({ requestRef: r.requestRef, student: who, invoiceNo: r.invoiceNo, reason: why });
    else out.ready.push({ request: r, inv, student: who });
  }
  return out;
}

router.post('/follow-ups', auth, requireRole('admin', 'ops_manager', 'sales'), async (req, res) => {
  try {
    const { ready, skipped } = await pendingAssessmentInvoices();
    const list = ready.map(x => ({
      requestRef: x.request.requestRef, student: x.student, invoiceNo: x.inv.invoiceNo,
      parent: `${x.request.parent1FirstName || ''} ${x.request.parent1LastName || ''}`.trim(), email: x.inv.billedToEmail || x.request.parent1Email || '',
      issued: x.inv.createdAt, lastFollowUp: x.inv.lastReminderAt || null, followUpsOff: x.inv.autoRemind === false,
    }));
    if (!req.body?.send) return res.json({ success: true, data: { ready: list, skipped } });
    if (followUpRunning) return res.status(409).json({ success: false, message: 'A follow-up run is already in progress. You will get its summary by email.' });
    if (!list.length) return res.json({ success: true, message: 'No unpaid assessment invoices to follow up.', data: { started: 0, skipped } });

    followUpRunning = true;
    const by = req.user?._id || null;
    ;(async () => {
      const sent = [], failed = [];
      for (const x of ready) {
        try {
          const inv = x.inv;
          inv.purpose = 'assessment';
          inv.autoRemind = true;
          inv.followUpRestartedAt = new Date();
          if (inv.status === 'overdue') inv.status = 'sent';   // nothing is owed on an assessment not yet taken
          await sendReminder(inv, { kind: 'assessment', sentBy: by, automatic: false, note: 'Follow-up sent to all booked assessments' });
          sent.push(`${x.student} (${inv.invoiceNo})`);
        } catch (e) {
          failed.push(`${x.student} (${x.inv.invoiceNo}): ${e.message}`);
          console.error('[assessment/follow-ups]', x.inv.invoiceNo, e.message);
        }
        await new Promise(r => setTimeout(r, 500));   // gentle on the mail server
      }
      followUpRunning = false;
      console.log(`[assessment/follow-ups] sent=${sent.length} failed=${failed.length} skipped=${skipped.length}`);
      try {
        const t = getTransporter();
        if (t) await t.sendMail({
          from: process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>',
          to: ADMIN_NOTIFY_EMAIL,
          subject: `Assessment follow-ups sent: ${sent.length} of ${ready.length}`,
          text: `Follow-ups sent (${sent.length}):\n${sent.join('\n') || 'none'}\n\n` +
            `Could not be sent (${failed.length}):\n${failed.join('\n') || 'none'}\n\n` +
            `Left out (${skipped.length}):\n${skipped.map(k => `${k.student} (${k.invoiceNo || 'no invoice'}): ${k.reason}`).join('\n') || 'none'}\n\n` +
            'Each family followed up will now hear from us every two days until they pay or tell us they are no longer going ahead.',
        });
      } catch (e) { console.error('[assessment/follow-ups] summary email failed:', e.message); }
    })().catch(e => { followUpRunning = false; console.error('[assessment/follow-ups]', e); });

    return res.json({ success: true, message: `Sending ${list.length} follow-up${list.length === 1 ? '' : 's'} now. A summary will be emailed to admissions when it finishes.`, data: { started: list.length, skipped } });
  } catch (e) {
    console.error('[assessment/follow-ups]', e);
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// GET /api/assessment/withdraw/:token   (public, from the follow-up email)
// The family tells us they are no longer going ahead. The first visit
// only asks them to confirm, so a mail scanner that opens the link
// changes nothing. Confirming (?go=1) closes the request, removes the
// unpaid invoice so no more follow-ups go out, and tells admissions.
// ═══════════════════════════════════════════════════════════════
router.get('/withdraw/:token', async (req, res) => {
  const esc = escPage, Invoice = WithdrawInvoice;
  const DONE = { title: 'Request closed', body: '<h1>Your assessment request is closed.</h1><p>Thank you for letting us know. You will receive no more messages about it.</p><p class="muted">If you change your mind, you are welcome to request an assessment again at any time.</p>' };
  try {
    const id = readWithdrawToken(req.params.token);
    if (!id) return publicPage({ status: 404, title: 'Link not recognised', body: '<h1>This link is not recognised.</h1><p>Please use the link in our most recent email, or reply to that email and we will help.</p>' }, res);

    const inv = await Invoice.findById(id);
    const request = await AssessmentRequest.findOne({ invoiceId: id });
    // Already withdrawn (the invoice is gone), or the link was opened twice.
    if (!inv) return publicPage(DONE, res);
    if (!isAssessmentInvoice(inv)) return publicPage({ status: 404, title: 'Link not recognised', body: '<h1>This link is not recognised.</h1><p>Please reply to our email and we will help.</p>' }, res);

    const received = Number(inv.paidAmount || 0) > 0 || inv.status === 'paid';
    if (received) return publicPage({ title: 'Payment received', body: `<h1>We have already received a payment for this assessment.</h1><p>So that nothing is lost, please reply to our email or message us on WhatsApp and we will sort this out with you.</p>` }, res);

    const student = inv.studentName || 'your child';
    if (!req.query.go) return publicPage({ title: 'Close your assessment request', body: `
<h1>Close the assessment request for ${esc(student)}?</h1>
<p>We will cancel the request, remove the invoice and stop sending you messages about it. Nothing is owed.</p>
<a class="btn" href="?go=1" rel="nofollow">Yes, close my request</a>
<p class="muted">Opened this by mistake? Simply close this page and nothing changes.</p>` }, res);

    const invoiceNo = inv.invoiceNo;
    await Invoice.deleteOne({ _id: inv._id });
    console.log(`[assessment] invoice ${invoiceNo} removed: the family withdrew the assessment request${request ? ' ' + request.requestRef : ''} at ${new Date().toISOString()}`);
    if (request) {
      const note = `${new Date().toISOString().slice(0, 10)}: the family withdrew through the follow-up email. Invoice ${invoiceNo} removed.`;
      await AssessmentRequest.updateOne({ _id: request._id }, {
        $set: { status: 'withdrawn', outcome: 'pulled_out', outcomeAt: new Date(), outcomeNote: 'Through the follow-up email', invoiceId: null, internalNotes: [String(request.internalNotes || '').trim(), note].filter(Boolean).join('\n').slice(0, 5000) },
      });
    }
    // Tell admissions, without holding up the family's page.
    ;(async () => {
      try {
        const t = getTransporter();
        if (!t) return;
        await t.sendMail({
          from: process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>',
          to: ADMIN_NOTIFY_EMAIL,
          subject: `Assessment withdrawn: ${student}${request ? ' (' + request.requestRef + ')' : ''}`,
          text: `${inv.billedToName || 'The family'} has told us they are no longer going ahead with the assessment for ${student}.\n\n` +
            `Request: ${request ? request.requestRef : 'not found'}\nInvoice removed: ${invoiceNo}\nParent email: ${inv.billedToEmail || ''}\n\n` +
            'They used the link in the follow-up email. No more follow-ups will be sent.',
        });
      } catch (e) { console.error('[assessment] withdrawal notice failed:', e.message); }
    })();
    return publicPage(DONE, res);
  } catch (e) {
    console.error('[assessment/withdraw]', e);
    return publicPage({ status: 500, title: 'Something went wrong', body: '<h1>Something went wrong on our side.</h1><p>Please reply to our email and we will close the request for you.</p>' }, res);
  }
});

module.exports = router;
