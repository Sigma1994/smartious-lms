require('dotenv').config();
// Mail policy must load before any module that creates a transporter:
// it gives EVERY outgoing email the school reply address and the
// permanent outbox copy. See src/lib/mailPolicy.js.
require('./lib/mailPolicy');
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
const mongoose   = require('mongoose');

const app = express();

// Render runs the app behind a reverse proxy; without this, every
// request appears to come from the proxy's IP and express-rate-limit
// throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR while rate-limiting all
// users as one. Trust exactly one proxy hop.
app.set('trust proxy', 1);

// ── Security headers ─────────────────────────────────────
// Disable CSP in development — Vite uses inline scripts for HMR
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production',
}));

// ── CORS ─────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  'https://smartioushomeschool.com',
  'https://www.smartioushomeschool.com',
  'https://winchestertuitionacademy.com',       // Winchester Tuition & Languages (apps/winchester): tutor requests
  'https://www.winchestertuitionacademy.com',
  process.env.CLIENT_URL,           // set in .env for each environment
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    // Allow requests with no origin (mobile apps, curl, Render health checks)
    if (!origin) return cb(null, true);
    if (ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    cb(new Error(`CORS blocked: ${origin}`));
  },
  credentials: true,
  exposedHeaders: ['x-renew-token'],
}));

// ── Body parsing ─────────────────────────────────────────
// The raw body is kept for the Paystack webhook, whose signature covers the exact bytes.
app.use(express.json({ limit: '50mb', verify: (req, res, buf) => { if (req.originalUrl.startsWith('/api/paystack/webhook')) req.rawBody = buf } }));
app.use(express.urlencoded({ extended: true }));

// ── Rate limiting ─────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many login attempts — please wait 15 minutes.' },
});

// Global limiter: 1000 req / 15 min per IP
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests — please try again later.' },
}));

// ── Routes ────────────────────────────────────────────────
app.use('/api/auth',           authLimiter, require('./routes/auth'));
app.use('/api/client-errors',  require('./routes/client-errors'));
app.use('/api/careers',        require('./routes/careers'));
app.use('/api/partnerships',   require('./routes/partnerships'));
app.use('/api/site-media',     require('./routes/site-media'));
app.use('/api/leads',      require('./routes/leads'));
app.use('/api/downloads',  require('./routes/downloads'));
app.use('/api/users',          require('./routes/users'));
app.use('/api/communication', require('./routes/communication'));
app.use('/api/teachers',       require('./routes/teachers'));
app.use('/api/teacher-profile', require('./routes/teacher-profile'));
app.use('/api/allocations',    require('./routes/allocations'));
app.use('/api/subjects',       require('./routes/subjects'));
app.use('/api/lessons', require('./routes/lessons'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/syllabus-progress', require('./routes/syllabus-progress'));
app.use('/api/lesson-progress', require('./routes/lesson-progress'));
app.use('/api/curriculum',     require('./routes/curriculum'));
app.use('/api/syllabus', require('./routes/syllabus'));
app.use('/api/classroom', require('./routes/classroom'));
app.use('/api/timetable', require('./routes/timetable'));
app.use('/api/lesson-plan', require('./routes/lessonPlan'));
app.use('/api/school-calendar', require('./routes/schoolCalendar'));
app.use('/api/student-profile', require('./routes/student-profile'));
app.use('/api/students',       require('./routes/students'));
app.use('/api/student-sessions', require('./routes/student-sessions'));
app.use('/api/birthdays', require('./routes/birthdays'));
app.use('/api/suggestions', require('./routes/suggestions'));
app.use('/api/parents', require('./routes/parents'));
app.use('/api/dashboard',      require('./routes/dashboard'));
app.use('/api/grouprooms',     require('./routes/grouprooms'));
app.use('/api/liveclasses', require('./routes/liveclasses'));
// question-bank MUST be mounted before routes/questions.js: that file
// has GET /:id, which would otherwise capture named routes such as
// /selftest and /spine and fail with "Invalid question ID".
app.use('/api/questions', require('./routes/question-bank'));
app.use('/api/questions', require('./routes/questions'));

app.use('/api/homework', require('./routes/homework'));
app.use('/api/exams', require('./routes/exams'));
app.use('/api/status',         require('./routes/status-management'));
app.use('/api/frontdesk', require('./routes/frontdesk'));
app.use('/api/library', require('./routes/library'));
app.use('/api/teacher-documents', require('./routes/teacher-documents'));
app.use('/api/admission-documents', require('./routes/admission-documents'));
app.use('/api/lab', require('./routes/lab'));                 // Virtual Science Laboratory
app.use('/api/ib', require('./routes/ib'));                   // IB Projects: IAs, Extended Essay, TOK, CAS, Visual Arts, MYP projects
app.use('/api/qa', require('./routes/qa'));
app.use('/api/leave-requests', require('./routes/status-management'));
app.use('/api/invoices',   require('./routes/invoices'));
app.use('/api/paystack',   require('./routes/paystack'));
app.use('/api/community',  require('./routes/community'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/user-logs', require('./routes/user-logs'));
app.use('/api/mail-suppressions', require('./routes/mail-suppressions'));
app.use('/api/support', require('./routes/support'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/dm', require('./routes/dm'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/clubs', require('./routes/clubs'));
app.use('/api/mastery', require('./routes/mastery'));
app.use('/api/livekit', require('./routes/livekit'));
app.use('/api/dos-reports', require('./routes/dos-reports'));
app.use('/api/class-register', require('./routes/class-register'));
app.use('/api/centre-register', require('./routes/centre-register'));
app.use('/api/marks', require('./routes/marks'));
app.use('/api/predicted', require('./routes/predicted'));
app.use('/api/oversight', require('./routes/oversight'));
app.use('/api/staff-attendance', require('./routes/staff-attendance'));
app.use('/api/stat-reports', require('./routes/stat-reports'));
app.use('/api/snapshots', require('./routes/snapshots'));
app.use('/api/ops-reports', require('./routes/ops-reports'));
app.use('/api/observations', require('./routes/observations'));
app.use('/api/community-chat', require('./routes/communityChat'));
app.use('/api/inquiries',  require('./routes/inquiries'));
app.use('/api/assessment', require('./routes/assessment'));
app.use('/api/reports',    require('./routes/reports'));
app.use('/api/dos',        require('./routes/dos-analytics'));
app.use('/api/fees',       require('./routes/fee-collection'));
app.use('/api/payroll',    require('./routes/payroll'));
app.use('/api/parent',     require('./routes/parent-portal'));
app.use('/api/ratings',        require('./routes/ratings'));
app.use('/api/school-reviews', require('./routes/school-reviews'));
app.use('/api/story-videos',   require('./routes/story-videos'));
app.use('/api/fx',             require('./routes/fx'));
app.use('/api/weekly-reports', require('./routes/weekly-reports'));
app.use('/api/seed-subjects',  require('./routes/seed-subjects'));
app.use('/api/quiz',           require('./routes/quiz'));
app.use('/api/checkin',    require('./routes/checkin'));

// ── Health check ──────────────────────────────────────────
app.get('/api/health', (_, res) =>
  res.json({ status: 'ok', env: process.env.NODE_ENV, ts: new Date().toISOString() })
);

// ── 404 ───────────────────────────────────────────────────
app.use((req, res) =>
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.path}` })
);

// ── Error handler ─────────────────────────────────────────
app.use((err, req, res, next) => {   // eslint-disable-line no-unused-vars
  console.error('[ERROR]', err.message);
  res.status(err.status || 500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Server error' : err.message,
  });
});

// ── Timetable roll-forward promotion job ──────────────────
// Promotes near-term timetable sessions into LiveClass records.
// Best-effort daily interval (not a precise cron). On Render's
// free tier the timer pauses while the instance sleeps and
// catches up on wake — the 14-day window absorbs that lag.
const { startReminderScheduler } = require('./lib/reminderScheduler');
const { startHomeworkCycle } = require('./services/homeworkCycle');
const { startTimetableConfirm } = require('./services/timetableConfirm');

// ── AUTO TIMETABLE KILL SWITCH ──────────────────────────
// The auto timetable (slot confirmation from taught lessons) is OFF by
// default after it created night-time classes from a timezone bug.
// The underlying fix is in place; re-enable deliberately by setting
// AUTO_TIMETABLE=on in the environment when ready to trust it again.
const AUTO_TIMETABLE_ON = String(process.env.AUTO_TIMETABLE || '').toLowerCase() === 'on';

const { sendDueReminders  } = require('./routes/fee-collection');
const { sendClassReminders } = require('./routes/parent-portal');
const { scheduleShowCauseCron } = require('./services/showCauseCron');
try { require('./services/autoHomeworkCron').start(); } catch (e) { console.error('[auto-homework] start failed:', e.message); }
try { require('./services/pauseAutoResume').startPauseAutoResumeCron(); } catch (e) { console.error('[pause-cron] start failed:', e.message); }
try { require('./lib/snapshots').startSnapshotJobs(); } catch (e) { console.error('[snapshots]', e.message); }
try { require('./lib/timetableMaterializer').startTimetableMaterializer(); } catch (e) { console.error('[timetable]', e.message); }
try { require('./services/birthdayCron').startBirthdayCron(); } catch (e) { console.error('[birthday-cron] start failed:', e.message); }
try { require('./services/announcementMailer').startAnnouncementMailer(); } catch (e) { console.error('[announcement-mailer] failed to start:', e.message); }

// ── Database + start ──────────────────────────────────────
const PORT        = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  console.error('[ERROR] MONGODB_URI is not set. Exiting.');
  process.exit(1);
}

// Database connection drops are logged: while disconnected, requests fail
// (the sign-in check answers 503 and the app retries rather than signing
// anyone out), so these lines explain any burst of failed requests.
mongoose.connection.on('disconnected', () => console.error('[db] MongoDB disconnected'));
mongoose.connection.on('reconnected', () => console.log('[db] MongoDB reconnected'));
mongoose.connection.on('error', (e) => console.error('[db] MongoDB error:', e.message));
if (!process.env.JWT_SECRET) console.error('[auth] JWT_SECRET is not set: every sign-in will be rejected.');

mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log('[OK] MongoDB connected');
    // Socket.IO needs the raw http server (WebSocket upgrade requests
    // never reach Express routes), so wrap the app before listening.
    const httpServer = require('http').createServer(app);
    require('./realtime/classroom').attachClassroom(httpServer, ALLOWED_ORIGINS);
    httpServer.listen(PORT, () =>
      console.log(`API running on port ${PORT} [${process.env.NODE_ENV || 'development'}]`)
    );

    // Reports made before the admission number was read from the right
    // field carry a dash: fill them in from the student's record.
    (async () => {
      const Report = require('./models/Report'), User = require('./models/User')
      const blank = await Report.find({ admissionNo: { $in: ['—', '', null] } }).select('studentId').lean()
      if (!blank.length) return
      const users = await User.find({ _id: { $in: blank.map(r => r.studentId) }, admissionNumber: { $nin: ['', null] } }).select('admissionNumber').lean()
      const byId = new Map(users.map(u => [String(u._id), u.admissionNumber]))
      let n = 0
      for (const r of blank) { const adm = byId.get(String(r.studentId)); if (adm) { await Report.updateOne({ _id: r._id }, { $set: { admissionNo: adm } }); n++ } }
      if (n) console.log(`[reports] admission number filled in on ${n} report(s)`)
    })().catch(e => console.error('[reports] admission backfill', e.message));

    // New subjects in the built-in catalogue are created on their own.
    require('./routes/seed-subjects').addMissingSubjects()
      .then(r => { if (r.created) console.log(`[subjects] added ${r.created}: ${r.names.join(', ')}`) })
      .catch(e => console.error('[subjects] sync', e.message));

    // Remove the records left by the retired daily self check-in (keeps
    // students' pre-cutover days, which are their attendance history).
    require('./lib/purgeCheckins').purgeOldCheckins().catch(e => console.error('[checkin] purge', e.message));

    // Students who graduated or left before lib/studentExit existed are
    // still on upcoming lessons; take them off (idempotent).
    // Read delivery-failure notices from the school inbox, stop mailing the
    // addresses that bounced and file the notices away (lib/bounceScanner.js).
    require('./lib/bounceScanner').startBounceScanner();
    // Careers: drafts nobody submitted are removed after 14 days, with their files.
    {
      const purge = () => require('./routes/careers').purgeStaleDrafts()
        .then(n => { if (n) console.log(`[careers] removed ${n} unfinished application draft(s)`) })
        .catch(e => console.error('[careers] draft purge', e.message))
      setTimeout(purge, 5 * 60 * 1000)
      setInterval(purge, 24 * 3600 * 1000)
    }
    // Partnerships: documents uploaded for an enquiry that was never sent, after two days.
    {
      const purge = () => require('./routes/partnerships').purgeOrphanUploads()
        .then(n => { if (n) console.log(`[partnerships] removed ${n} unused upload(s)`) })
        .catch(e => console.error('[partnerships] upload purge', e.message))
      setTimeout(purge, 7 * 60 * 1000)
      setInterval(purge, 24 * 3600 * 1000)
    }

    require('./lib/studentExit').detachAllLeavers().catch(e => console.error('[leavers] detach', e.message));

    // Invoice reminder scheduler: chases unpaid invoices three days
    // before each service period ends, skipping students on a break.
    startReminderScheduler();

    // Homework must be submitted, marked, reviewed and released before
    // the next lesson. This warns whoever is holding that up.
    startHomeworkCycle();

    // Confirms provisional timetable slots from lessons actually taught,
    // and keeps each entry's title pointing at the next lesson.
    if (AUTO_TIMETABLE_ON) {
      startTimetableConfirm();
    } else {
      console.log('[timetable] AUTO TIMETABLE IS OFF — timetables and classes are manual only. Set AUTO_TIMETABLE=on to re-enable.');
    }

    // Fee payment reminders — daily at 8 AM EAT
    const scheduleFeeReminder = () => {
      const now = new Date();
      const eat = new Date(now.getTime() + 3*60*60*1000);
      const next8am = new Date(eat);
      next8am.setHours(8, 0, 0, 0);
      if (next8am <= eat) next8am.setDate(next8am.getDate() + 1);
      const ms = next8am.getTime() - eat.getTime();
      console.log('[fees] Next fee reminder in', Math.round(ms/60000), 'minutes');
      setTimeout(() => {
        sendDueReminders()
          .then(r => console.log('[fees] Auto-reminders sent:', r.sent, 'skipped:', r.skipped))
          .catch(e => console.error('[fees] Cron error:', e.message));
        setInterval(() => {
          sendDueReminders()
            .then(r => console.log('[fees] Auto-reminders sent:', r.sent))
            .catch(e => console.error('[fees] Cron error:', e.message));
        }, 24*60*60*1000);
      }, ms);
    };
    scheduleFeeReminder();

    // Class reminders — runs every minute, sends email 30min before class starts
    setInterval(() => {
      sendClassReminders().catch(e => console.error('[class reminder]', e.message));
    }, 60 * 1000);
    console.log('[class reminder] Cron started — checks every minute');

    // "Has not joined" alerts to families 10 minutes into a lesson, and
    // to the academic office after two missed lessons in a row.
    setInterval(() => {
      require('./lib/absenceAlerts').runAbsenceAlerts().catch(e => console.error('[absence alert]', e.message));
    }, 60 * 1000);
    // Morning digest of lessons teachers have not closed (07:00 Nairobi).
    setInterval(() => {
      require('./lib/absenceAlerts').runUnconfirmedDigest().catch(e => console.error('[unconfirmed digest]', e.message));
    }, 10 * 60 * 1000);

    // IB Projects: deadline reminders to students and supervisors, once a day
    // from 07:00 Nairobi (lib/ibReminders.js).
    setInterval(() => {
      require('./lib/ibReminders').runIbReminders().catch(e => console.error('[ib reminders]', e.message));
    }, 30 * 60 * 1000);

    // Tomorrow's timetable for In-person and Hybrid families (from 18:00
    // Nairobi); in-person lessons send no join reminders.
    setInterval(() => {
      require('./lib/dailyTimetable').runDailyTimetable().catch(e => console.error('[daily timetable]', e.message));
    }, 10 * 60 * 1000);

    // Show-cause cron — runs every Friday at 5PM EAT
    scheduleShowCauseCron();
  })
  .catch(err => {
    console.error('[ERROR] MongoDB connection error:', err.message);
    process.exit(1);
  });

module.exports = app;
