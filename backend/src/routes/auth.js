/**
 * routes/auth.js
 * ============================================================
 * Authentication routes: login, forgot-password, reset.
 * Mounted at /api/auth in index.js with authLimiter.
 */

const express  = require('express');
const router   = express.Router();
const bcrypt   = require('bcryptjs');
const jwt      = require('jsonwebtoken');
const crypto   = require('crypto');
const nodemailer = require('nodemailer');

const User = require('../models/User');

const JWT_SECRET  = process.env.JWT_SECRET;
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '7d';
const CLIENT_URL  = (process.env.CLIENT_URL || 'https://smartioushomeschool.com').replace(/\/$/, '');

// ── Email transporter ──────────────────────────────────────
let _transporter = null;
function getTransporter() {
  if (_transporter) return _transporter;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASSWORD;
  if (!user || !pass) { console.error('[auth] EMAIL_USER/PASSWORD not set'); return null; }
  _transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT || '587', 10),
    secure: parseInt(process.env.EMAIL_PORT || '587', 10) === 465,
    auth: { user, pass },
  });
  return _transporter;
}

// ─────────────────────────────────────────────────────────
// POST /api/auth/login
// Body: { email, password }
// ─────────────────────────────────────────────────────────

// Fire and forget login event recording - analytics must never slow
// or break sign in.
function recordLogin(req, { user = null, email = '', success = true } = {}) {
  try {
    const LoginEvent = require('../models/LoginEvent');
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || '';
    LoginEvent.create({
      userId: user ? user._id : null,
      email: (user ? user.email : email) || '',
      role: user ? user.role : '',
      success,
      ip: String(ip).slice(0, 60),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 160),
    }).catch(() => {});
    if (user && success) {
      const User = require('../models/User');
      User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date(), lastActive: new Date() } }).catch(() => {});
    }
  } catch (e) { /* never propagate */ }
}

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email and password are required.' });

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user)
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    if (!user.isActive)
      return res.status(403).json({ success: false, message: 'Your account has been deactivated. Contact admin.' });

    // The demo portal was retired; demo-role accounts can no longer sign in.
    if (user.role === 'demo')
      return res.status(403).json({ success: false, message: 'The demo account has been retired.' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) { recordLogin(req, { user, success: false }); }
    if (!match)
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    // Checked after the password, so only the account holder learns of it.
    {
      const { isPaused, pauseInfo } = require('../lib/staffPause');
      if (isPaused(user)) {
        const until = user.staffPause.endAt
          ? ' until ' + new Date(user.staffPause.endAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' })
          : '';
        return res.status(403).json({
          success: false, code: 'ACCOUNT_PAUSED', pause: pauseInfo(user),
          message: 'Your account is paused' + until + '. Please contact the administrator.',
        });
      }
    }

    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

    const userOut = user.toObject();
    delete userOut.password;
    delete userOut.passwordResetToken;
    delete userOut.passwordResetExpires;

    recordLogin(req, { user, success: true });
    console.log('[auth] Login:', user.email, '| role:', user.role);
    return res.json({ success: true, token, user: userOut });
  } catch (err) {
    console.error('[auth/login]', err.message);
    return res.status(500).json({ success: false, message: 'Login failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/auth/forgot-password
// Public — sends a reset link email.
// Body: { email }
// Always returns success (don't reveal if email exists).
// ─────────────────────────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      // Don't reveal whether the email exists
      return res.json({ success: true, message: 'If that email is registered, a reset link has been sent.' });
    }

    // Generate token — store hash, send raw
    const rawToken  = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    user.passwordResetToken   = tokenHash;
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await user.save();

    const resetUrl = `${CLIENT_URL}/forgot-password/reset?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
    const from     = process.env.EMAIL_FROM || 'Smartious Homeschool <hello@smartioushomeschool.com>';

    const t = getTransporter();
    if (t) {
      await t.sendMail({
        from,
        to: user.email,
        subject: 'Reset your Smartious password',
        html: `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDFAF4;padding:40px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(139,26,46,.08);">
        <tr><td style="background:linear-gradient(135deg,#8B1A2E,#6E1424);padding:28px 32px;">
          <div style="font-family:Georgia,serif;font-size:22px;color:#fff;font-weight:700;">Reset your password</div>
          <div style="font-size:13px;color:rgba(255,255,255,.75);margin-top:4px;">Smartious Homeschool and eSchool</div>
        </td></tr>
        <tr><td style="padding:28px 32px;">
          <p style="font-size:15px;color:#2c2c2c;margin:0 0 14px;line-height:1.6;">Hi ${user.firstName || 'there'},</p>
          <p style="font-size:14px;color:#2c2c2c;margin:0 0 24px;line-height:1.65;">
            We received a request to reset the password on your Smartious account.
            Click the button below — this link expires in <strong>1 hour</strong>.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
            <tr><td align="center">
              <a href="${resetUrl}" style="display:inline-block;background:#8B1A2E;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:.01em;">
                Reset my password
              </a>
            </td></tr>
          </table>
          <p style="font-size:12.5px;color:#6B6B6B;margin:0 0 8px;line-height:1.6;">
            If you didn't request this, you can safely ignore this email. Your password won't change.
          </p>
          <p style="font-size:11px;color:#9CA3AF;margin:0;line-height:1.6;word-break:break-all;">
            Or paste this link in your browser: ${resetUrl}
          </p>
        </td></tr>
        <tr><td style="background:#FDFAF4;padding:18px 32px;border-top:1px solid #f0e8e8;">
          <p style="font-size:11px;color:#999;margin:0;">© ${new Date().getFullYear()} Smartious Homeschool and eSchool · smartioushomeschool.com</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`,
        text: `Hi ${user.firstName || 'there'},\n\nReset your Smartious password (link expires in 1 hour):\n\n${resetUrl}\n\nIf you didn't request this, ignore this email.\n\nSmartious Homeschool and eSchool`,
      }).catch(e => console.error('[auth] Reset email send failed:', e.message));
    }

    console.log('[auth/forgot-password] Reset link sent to', user.email);
    return res.json({ success: true, message: 'If that email is registered, a reset link has been sent.' });
  } catch (err) {
    console.error('[auth/forgot-password]', err.message);
    return res.json({ success: true, message: 'If that email is registered, a reset link has been sent.' });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/auth/reset-password-confirm
// Public — validates token and sets new password.
// Body: { email, token, newPassword }
// ─────────────────────────────────────────────────────────
router.post('/reset-password-confirm', async (req, res) => {
  try {
    const { email, token, newPassword } = req.body || {};

    if (!email || !token || !newPassword)
      return res.status(400).json({ success: false, message: 'Email, token and new password are required.' });
    if (newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const user = await User.findOne({
      email:                email.toLowerCase().trim(),
      passwordResetToken:   tokenHash,
      passwordResetExpires: { $gt: new Date() },
    });

    if (!user)
      return res.status(400).json({ success: false, message: 'This reset link is invalid or has expired. Please request a new one.' });

    // Set new password — pre-save hook hashes it
    user.password             = newPassword;
    user.passwordResetToken   = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    console.log('[auth/reset-password-confirm] Password reset for', user.email);
    return res.json({ success: true, message: 'Password reset successfully. You can now log in with your new password.' });
  } catch (err) {
    console.error('[auth/reset-password-confirm]', err.message);
    return res.status(500).json({ success: false, message: 'Password reset failed. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────
// POST /api/auth/reset-password
// Legacy endpoint (used by existing ResetPasswordPage for
// first-time login — no token required, user must be logged in).
// Body: { newPassword }
// ─────────────────────────────────────────────────────────
const { auth: authMiddleware } = require('../middleware/auth');
router.post('/reset-password', authMiddleware, async (req, res) => {
  try {
    const { newPassword } = req.body || {};
    if (!newPassword || newPassword.length < 8)
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    user.password = newPassword;
    // Signing in with the temporary password already proved who they
    // are: choosing their own clears the forced change (no email code).
    user.mustChangePassword = false;
    user.otpCode = undefined; user.otpExpires = undefined; user.otpVerified = false;
    user.passwordResetToken = undefined; user.passwordResetExpires = undefined;
    await user.save();

    return res.json({ success: true, message: 'Password updated.' });
  } catch (err) {
    console.error('[auth/reset-password]', err.message);
    return res.status(500).json({ success: false, message: 'Failed to reset password.' });
  }
});


// ─────────────────────────────────────────────────────────
// POST /api/auth/send-otp
// Sends a 6-digit OTP to the user's registered email.
// Used to verify identity before allowing password change.
// No auth required — user provides their email.
// ─────────────────────────────────────────────────────────
router.post('/send-otp', async (req, res) => {
  try {
    const { email } = req.body || {}
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' })

    const user = await User.findOne({ email: email.toLowerCase().trim() })
    // Always return success — don't reveal if email exists
    if (!user) return res.json({ success: true, message: 'If that email is registered, an OTP has been sent.' })

    // Generate 6-digit OTP
    const otp     = String(Math.floor(100000 + Math.random() * 900000))
    const hash    = crypto.createHash('sha256').update(otp).digest('hex')

    user.otpCode     = hash
    user.otpExpires  = new Date(Date.now() + 10 * 60 * 1000) // 10 min
    user.otpVerified = false
    await user.save()

    const t = getTransporter()
    if (t) {
      await t.sendMail({
        from: process.env.EMAIL_FROM || 'Smartious <hello@smartioushomeschool.com>',
        to: user.email,
        subject: 'Your Smartious verification code',
        html: `<!DOCTYPE html><html><head><meta charset="UTF-8"></head>
<body style="margin:0;padding:0;background:#FDFAF4;font-family:sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;background:#FDFAF4;">
<tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;overflow:hidden;">
<tr><td style="background:linear-gradient(135deg,#8B1A2E,#6E1424);padding:24px 32px;">
  <div style="font-size:20px;font-weight:800;color:#fff;">Verification Code</div>
  <div style="font-size:13px;color:rgba(255,255,255,.7);margin-top:4px;">Smartious Homeschool Global</div>
</td></tr>
<tr><td style="padding:32px;">
  <p style="font-size:14px;color:#2c2c2c;margin:0 0 24px;">Hi ${user.firstName || 'there'},</p>
  <p style="font-size:14px;color:#2c2c2c;margin:0 0 24px;">Your one-time verification code is:</p>
  <div style="background:#FDFAF4;border:2px solid #8B1A2E;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
    <div style="font-size:40px;font-weight:900;letter-spacing:12px;color:#8B1A2E;font-family:monospace;">${otp}</div>
  </div>
  <p style="font-size:13px;color:#6B6B6B;margin:0;">This code expires in <strong>10 minutes</strong>. If you didn't request this, you can ignore this email.</p>
</td></tr>
<tr><td style="background:#FDFAF4;padding:16px 32px;border-top:1px solid #f0e8e8;">
  <p style="font-size:11px;color:#999;margin:0;">© ${new Date().getFullYear()} Smartious Homeschool Global</p>
</td></tr>
</table></td></tr></table></body></html>`,
        text: `Your Smartious verification code is: ${otp}\n\nThis code expires in 10 minutes.`,
      }).catch(e => console.error('[otp email]', e.message))
    }

    console.log('[send-otp] OTP sent to', user.email)
    return res.json({ success: true, message: 'If that email is registered, an OTP has been sent.' })
  } catch (err) {
    console.error('[send-otp]', err.message)
    return res.status(500).json({ success: false, message: 'Could not send OTP.' })
  }
})

// ─────────────────────────────────────────────────────────
// POST /api/auth/verify-otp
// Verifies the OTP before allowing password change.
// Body: { email, otp }
// ─────────────────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body || {}
    if (!email || !otp) return res.status(400).json({ success: false, message: 'Email and OTP are required.' })

    const hash = crypto.createHash('sha256').update(String(otp).trim()).digest('hex')

    const user = await User.findOne({
      email:      email.toLowerCase().trim(),
      otpCode:    hash,
      otpExpires: { $gt: new Date() },
    })

    if (!user) return res.status(400).json({ success: false, message: 'Invalid or expired code. Please request a new one.' })

    user.otpVerified = true
    await user.save()

    return res.json({ success: true, message: 'Code verified. You may now change your password.' })
  } catch (err) {
    console.error('[verify-otp]', err.message)
    return res.status(500).json({ success: false, message: 'Verification failed.' })
  }
})

// ─────────────────────────────────────────────────────────
// POST /api/auth/change-password
// Requires OTP to have been verified first.
// Body: { email, newPassword }
// Also works for authenticated users (checks token OR otp)
// ─────────────────────────────────────────────────────────
/**
 * GET /api/auth/me
 *
 * Returns the signed-in user. The frontend has been calling this since
 * TeacherPortal was written, but the route never existed — every call
 * 404'd and the portal silently fell back to the localStorage copy of the
 * user. That works until the stored copy goes stale: a role change, a new
 * teaching specialty or a name correction would not appear until the user
 * cleared their browser storage.
 *
 * The password hash and reset fields are excluded.
 */
router.get('/me', authMiddleware, async (req, res) => {
  // Self healing academic identity: resolve legacy curriculum names
  // and lift a legacy grade into gradeLevel, so the portal always
  // reads the exact curriculum and grade the student is enrolled in.
  try {
    if (req.user && req.user.role === 'student') {
      const { canonCurriculum } = require('../lib/academic');
      const User = require('../models/User');
      const sets = {};
      const canon = canonCurriculum(req.user.curriculum);
      if (canon && req.user.curriculum !== canon) { sets.curriculum = canon; req.user.curriculum = canon; }
      if (!req.user.gradeLevel && req.user.grade) { sets.gradeLevel = req.user.grade; req.user.gradeLevel = req.user.grade; }
      if (Object.keys(sets).length) User.updateOne({ _id: req.user._id }, { $set: sets }).catch(() => {});
    }
  } catch (e) { /* identity healing is best effort */ }
  try {
    const user = await User.findById(req.user._id)
      .select('-password -resetToken -resetTokenExpiry -otp -otpExpiry')
      .lean();
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    return res.json({ success: true, user });
  } catch (e) {
    console.error('[auth me]', e.message);
    return res.status(500).json({ success: false, message: 'Failed to load user.' });
  }
});

/**
 * POST /api/auth/me/teaching-specialties
 *
 * Replaces the signed-in teacher's specialties. Also missing until now,
 * so the "save specialties" button in ManageSubjectTab failed silently.
 *
 * teachingSpecialties is the field allocation actually matches on — see
 * routes/allocations.js, which does an $elemMatch against it rather than
 * against User.curriculum. Keeping the two in step matters: a teacher
 * whose specialties are stale will not be offered students they can
 * teach.
 */
router.post('/me/teaching-specialties', authMiddleware, async (req, res) => {
  try {
    const { curricula, subjectIds } = req.body || {};
    if (!Array.isArray(curricula) || !Array.isArray(subjectIds))
      return res.status(400).json({ success: false, message: 'curricula and subjectIds must be arrays.' });

    const Subject = require('../models/Subject');
    const subjects = await Subject.find({ _id: { $in: subjectIds } })
      .select('subjectName curriculum').lean();

    // One specialty per (curriculum, subject) pair the teacher selected,
    // limited to curricula they actually chose.
    // The schema stores subjectId, not a subject name. Writing a name
    // here produced specialties that allowedSubjectsFor could not resolve
    // and that allocation's $elemMatch would never match.
    const specialties = [];
    for (const s of subjects) {
      if (!curricula.includes(s.curriculum)) continue;
      specialties.push({ subjectId: s._id, curriculum: s.curriculum });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { teachingSpecialties: specialties, curriculum: [...new Set(curricula)] } },
      { new: true })
      .select('-password -resetToken -resetTokenExpiry -otp -otpExpiry')
      .lean();

    return res.json({
      success: true,
      message: `Saved ${specialties.length} teaching specialt${specialties.length === 1 ? 'y' : 'ies'} across ${curricula.length} curriculum/a.`,
      user,
    });
  } catch (e) {
    console.error('[auth teaching-specialties]', e.message);
    return res.status(500).json({ success: false, message: e.message });
  }
});

router.post('/change-password', async (req, res) => {
  try {
    const { email, newPassword } = req.body || {}
    if (!email || !newPassword) return res.status(400).json({ success: false, message: 'Email and new password are required.' })
    if (newPassword.length < 8) return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' })

    const user = await User.findOne({ email: email.toLowerCase().trim() })
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' })

    // Must have verified OTP recently
    if (!user.otpVerified) return res.status(403).json({ success: false, message: 'Please verify your email OTP before changing your password.' })

    // Clear OTP + mustChangePassword flag
    user.password             = newPassword
    user.otpCode              = undefined
    user.otpExpires           = undefined
    user.otpVerified          = false
    user.mustChangePassword   = false
    user.passwordResetToken   = undefined
    user.passwordResetExpires = undefined
    await user.save()

    console.log('[change-password] Password changed for', user.email)
    return res.json({ success: true, message: 'Password changed successfully.' })
  } catch (err) {
    console.error('[change-password]', err.message)
    return res.status(500).json({ success: false, message: 'Could not change password.' })
  }
})

// ── Email notification preferences ──────────────────────────────────
// Any signed in user manages their own. Keys are fixed; values are
// booleans; anything else is rejected so the switch always means what
// it says.
router.patch('/me/email-prefs', authMiddleware, async (req, res) => {
  try {
    const ALLOWED = ['classReminders', 'classUpdates', 'examNotices', 'resultsEmails'];
    const sets = {};
    for (const k of Object.keys(req.body || {})) {
      if (!ALLOWED.includes(k)) return res.status(400).json({ success: false, message: `Unknown preference: ${k}` });
      if (typeof req.body[k] !== 'boolean') return res.status(400).json({ success: false, message: `${k} must be true or false` });
      sets['emailPrefs.' + k] = req.body[k];
    }
    if (!Object.keys(sets).length) return res.status(400).json({ success: false, message: 'Nothing to update.' });
    const User = require('../models/User');
    const u = await User.findByIdAndUpdate(req.user._id, { $set: sets }, { new: true }).select('emailPrefs').lean();
    res.json({ success: true, data: { emailPrefs: u.emailPrefs } });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

// ── Time zone (sent by the browser) ─────────────────────────────────
router.patch('/me/timezone', authMiddleware, async (req, res) => {
  try {
    const tz = String((req.body && req.body.timezone) || '').trim().slice(0, 64);
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { return res.status(400).json({ success: false, message: 'Unknown time zone.' }); }
    const User = require('../models/User');
    await User.updateOne({ _id: req.user._id }, { $set: { timezone: tz } });
    res.json({ success: true, data: { timezone: tz } });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;
