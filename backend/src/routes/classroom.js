/**
 * routes/classroom.js — REST support for the native Smartious Classroom.
 * Mounted at /api/classroom
 *
 *   GET /ice                — ICE server list for RTCPeerConnection.
 *                             Free public STUN always; TURN only when the
 *                             coturn env vars are set. TURN credentials are
 *                             time-limited HMAC (coturn static-auth-secret
 *                             mode) so the secret itself never leaves the
 *                             server and a leaked credential dies in 6 hours.
 *   GET /:liveClassId/status — is the native room live, how many people.
 *                             Lets the Student Portal show "Join classroom"
 *                             only once the teacher is actually inside.
 *
 * Env (all optional until you stand up coturn):
 *   TURN_URL     e.g. turn:turn.smartioushomeschool.com:3478
 *   TURN_SECRET  the static-auth-secret from /etc/turnserver.conf
 */
const router = require('express').Router();
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const { auth, requireRole } = require('../middleware/auth');
const { roomStatus } = require('../realtime/classroom');

// ── R2 client (same env vars as the Library) ───────────────
const { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { remuxWebm } = require('../lib/remuxWebm');
const R2_READY = !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET_NAME && process.env.R2_PUBLIC_URL);
const r2 = R2_READY ? new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
}) : null;

// ── Lesson recording: chunked upload ───────────────────────
// The teacher's browser records the lesson with MediaRecorder and
// posts 5-second WebM chunks as they are produced. Chunks append to
// a temp file on this server; on finish the whole file goes to R2
// and the URL is saved on the LiveClass. Memory use stays flat no
// matter how long the lesson runs.
//
// recId is minted at start and bound to (classId, teacher) so chunks
// cannot be appended to someone else's recording.
const activeRecordings = new Map();   // recId -> { classId, userId, path, bytes, startedAt }

async function requireOwnClass(req, res) {
  if (!mongoose.isValidObjectId(req.params.liveClassId)) {
    res.status(400).json({ success: false, message: 'Invalid id.' });
    return null;
  }
  const LiveClass = require('../models/LiveClass');
  const lc = await LiveClass.findById(req.params.liveClassId).select('teacherId title subject');
  if (!lc) { res.status(404).json({ success: false, message: 'Class not found.' }); return null; }
  const ok = String(lc.teacherId) === String(req.user._id) || req.user.role === 'admin';
  if (!ok) { res.status(403).json({ success: false, message: 'Not your class.' }); return null; }
  return lc;
}

router.post('/:liveClassId/recording/start', auth, async (req, res) => {
  try {
    if (!R2_READY) return res.status(503).json({ success: false, message: 'Recording storage (R2) is not configured.' });
    const lc = await requireOwnClass(req, res);
    if (!lc) return;
    const recId = crypto.randomUUID();
    const tmpPath = path.join(os.tmpdir(), `smartious-rec-${recId}.webm`);
    fs.writeFileSync(tmpPath, Buffer.alloc(0));
    activeRecordings.set(recId, {
      classId: String(lc._id), userId: String(req.user._id),
      path: tmpPath, bytes: 0, startedAt: Date.now(),
    });
    res.json({ success: true, data: { recId } });
  } catch (e) {
    console.error('[recording start]', e.message);
    res.status(500).json({ success: false, message: 'Could not start recording.' });
  }
});

router.post('/:liveClassId/recording/:recId/chunk', auth,
  express.raw({ type: 'application/octet-stream', limit: '25mb' }),
  async (req, res) => {
    try {
      const rec = activeRecordings.get(req.params.recId);
      if (!rec || rec.classId !== req.params.liveClassId || rec.userId !== String(req.user._id))
        return res.status(404).json({ success: false, message: 'Unknown recording.' });
      if (!req.body || !req.body.length)
        return res.json({ success: true });
      // 2 GB hard cap (~5 hours at lesson bitrate) protects the disk.
      if (rec.bytes + req.body.length > 2 * 1024 * 1024 * 1024)
        return res.status(413).json({ success: false, message: 'Recording too large.' });
      fs.appendFileSync(rec.path, req.body);
      rec.bytes += req.body.length;
      res.json({ success: true, data: { bytes: rec.bytes } });
    } catch (e) {
      console.error('[recording chunk]', e.message);
      res.status(500).json({ success: false, message: 'Chunk failed.' });
    }
  });

// ── Auto publish ──────────────────────────────────────────
// A finished recording used to wait for an admin to 'feature' it
// before students or parents could see it. Now every saved
// recording publishes itself: marked featured on the class (which
// the parent portal reads) and attached as a video on the matching
// lesson (which the student Lesson Player reads). The admin PATCH
// below still works as the way to UNPUBLISH a weak recording.
async function findLessonForClass(cls) {
  const Lesson = require('../models/Lesson');
  if (cls.preparationLessonId) {
    const l = await Lesson.findById(cls.preparationLessonId);
    if (l) return l;
  }
  if (cls.subjectId && cls.syllabusSubtopicName) {
    return Lesson.findOne({ subjectId: cls.subjectId, subtopicName: cls.syllabusSubtopicName });
  }
  return null;
}

async function attachRecordingToLesson(cls, rec, userId) {
  const lesson = await findLessonForClass(cls);
  if (!lesson) return { attached: false, reason: 'no matching lesson' };
  const already = (lesson.videos || []).find(v => v.source === 'recording' && v.r2Url === rec.url);
  if (already) return { attached: true, reason: 'already attached' };
  lesson.videos.push({
    source: 'recording',
    title: rec.title || cls.title || 'Recorded class',
    r2Url: rec.url,
    r2Key: rec.key || '',
    durationMins: Math.round((rec.durationSec || 0) / 60),
    durationSec: rec.durationSec || 0,
    liveClassId: cls._id,
    recordedAt: rec.recordedAt,
    createdBy: userId || null,
  });
  await lesson.save();
  return { attached: true, lessonStatus: lesson.status };
}

router.post('/:liveClassId/recording/:recId/finish', auth, async (req, res) => {
  const rec = activeRecordings.get(req.params.recId);
  try {
    if (!rec || rec.classId !== req.params.liveClassId || rec.userId !== String(req.user._id))
      return res.status(404).json({ success: false, message: 'Unknown recording.' });
    activeRecordings.delete(req.params.recId);
    if (rec.bytes === 0) { fs.unlinkSync(rec.path); return res.json({ success: true, data: { discarded: true } }); }

    // ── 20 minute minimum ────────────────────────────────────
    // Anything shorter is a false start, a tech check or a session
    // that fizzled: it is discarded here, never uploaded to R2 and
    // never attached to the class. Duration is measured on this
    // server from the moment recording started, so a client cannot
    // claim a longer lesson than it had.
    const MIN_RECORDING_SEC = 20 * 60;
    const durationSec = Math.round((Date.now() - rec.startedAt) / 1000);
    if (durationSec < MIN_RECORDING_SEC) {
      fs.unlink(rec.path, () => {});
      return res.json({ success: true, data: {
        discarded: true, reason: 'short',
        durationSec, minimumSec: MIN_RECORDING_SEC,
      } });
    }

    // A MediaRecorder file has no duration and no seek index, so players
    // cannot move forward or back in it. Copy it through ffmpeg (no
    // re-encoding) to add both. If that fails we upload the original.
    const seekable = await remuxWebm(rec.path);
    const uploadPath = seekable ? seekable.path : rec.path;
    const uploadBytes = seekable ? seekable.bytes : rec.bytes;
    if (!seekable) console.log('[recording finish] could not make the recording seekable; uploading it as recorded (class ' + rec.classId + ')');

    const key = `recordings/${rec.classId}/${req.params.recId}.webm`;
    await r2.send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: fs.createReadStream(uploadPath),
      ContentType: 'video/webm',
      ContentLength: uploadBytes,
    }));
    fs.unlink(rec.path, () => {});
    if (seekable) fs.unlink(seekable.path, () => {});

    const url = `${process.env.R2_PUBLIC_URL.replace(/\/$/, '')}/${key}`;
    const LiveClass = require('../models/LiveClass');
    const cls = await LiveClass.findById(rec.classId);
    if (!cls) return res.status(404).json({ success: false, message: 'Class not found.' });
    const sub = {
      url, key, sizeBytes: uploadBytes,
      durationSec,
      recordedAt: new Date(rec.startedAt),
      // Published on arrival: visible to parents on the class and,
      // via the attach below, to students in the Lesson Player.
      featured: true,
      title: cls.title || '',
    };
    cls.recordings.push(sub);
    await cls.save();
    // Best effort: a lesson-matching failure must never lose the
    // upload - the recording is saved and parent-visible already.
    try {
      const out = await attachRecordingToLesson(cls, sub, rec.userId);
      if (!out.attached) console.log('[recording finish] not attached to a lesson: ' + out.reason + ' (class ' + cls._id + ')');
      else if (out.lessonStatus === 'draft') console.log('[recording finish] attached to a DRAFT lesson - students will see it when the lesson is published (class ' + cls._id + ')');
    } catch (e) { console.error('[recording finish] lesson attach failed:', e.message); }
    res.json({ success: true, data: { url, published: true } });
  } catch (e) {
    console.error('[recording finish]', e.message);
    if (rec) { fs.unlink(rec.path, () => {}); fs.unlink(rec.path.replace(/\.webm$/i, '') + '.seekable.webm', () => {}); }
    res.status(500).json({ success: false, message: 'Could not save the recording.' });
  }
});

router.get('/ice', auth, (req, res) => {
  const iceServers = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ];

  if (process.env.TURN_URL && process.env.TURN_SECRET) {
    // coturn "use-auth-secret" convention: username = expiry:userId,
    // credential = base64(HMAC-SHA1(secret, username)).
    const ttl = 6 * 60 * 60;
    const username = `${Math.floor(Date.now() / 1000) + ttl}:${req.user._id}`;
    const credential = crypto
      .createHmac('sha1', process.env.TURN_SECRET)
      .update(username).digest('base64');
    // Plain TURN (UDP 3478) plus, when configured, TURN-over-TLS on
    // 443 — indistinguishable from HTTPS traffic, so it works on
    // school and office networks that block everything else.
    const urls = [process.env.TURN_URL];
    if (process.env.TURNS_URL) urls.push(process.env.TURNS_URL);
    iceServers.push({ urls, username, credential });
  }

  res.json({ success: true, data: { iceServers } });
});

/**
 * GET /:liveClassId/attendance — per-student session report for a
 * native class: joined time, minutes connected, reconnects, lateness.
 * Includes assigned students who never joined (marked absent) so the
 * teacher sees the full register. Teacher of the class or staff only.
 */
router.get('/:liveClassId/attendance', auth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.liveClassId))
      return res.status(400).json({ success: false, message: 'Invalid id.' });

    const LiveClass = require('../models/LiveClass');
    const lc = await LiveClass.findById(req.params.liveClassId)
      .select('title subject scheduledAt durationMins teacherId assignedStudents')
      .populate('assignedStudents', 'firstName lastName')
      .lean();
    if (!lc) return res.status(404).json({ success: false, message: 'Class not found.' });

    const isOwner = String(lc.teacherId) === String(req.user._id);
    const isStaff = ['admin', 'dos', 'ops_manager'].includes(req.user.role);
    if (!isOwner && !isStaff)
      return res.status(403).json({ success: false, message: 'Not your class.' });

    const ClassroomSession = require('../models/ClassroomSession');
    const sessions = await ClassroomSession.find({ liveClassId: lc._id }).lean();
    const byUser = new Map(sessions.map(s => [String(s.userId), s]));

    const scheduled = new Date(lc.scheduledAt);
    const students = (lc.assignedStudents || []).map(stu => {
      const s = byUser.get(String(stu._id));
      // Teacher's register amendments win: present:false discounts a join,
      // present:true with markedBy records off-platform presence.
      const amended = !!s?.markedBy;
      if (!s || !s.firstJoinedAt) {
        const markedPresent = !!s && s.present === true && amended;
        return {
          userId: stu._id,
          name: `${stu.firstName || ''} ${stu.lastName || ''}`.trim(),
          status: markedPresent ? 'present' : 'absent', joinedAt: null, minutes: 0, joinCount: 0, lateByMin: 0, amended,
        };
      }
      const lateByMin = Math.max(0, Math.round((new Date(s.firstJoinedAt) - scheduled) / 60000));
      return {
        userId: stu._id,
        name: `${stu.firstName || ''} ${stu.lastName || ''}`.trim() || s.name,
        amended,
        status: s.present === false ? 'absent' : lateByMin > 10 ? 'late' : 'present',
        joinedAt: s.firstJoinedAt,
        minutes: Math.round((s.durationMs || 0) / 60000),
        joinCount: s.joinCount || 0,
        lateByMin,
      };
    });

    // Teacher's own session, for the record.
    const teacherSession = sessions.find(s => String(s.userId) === String(lc.teacherId));

    res.json({
      success: true,
      data: {
        classInfo: { title: lc.title, subject: lc.subject, scheduledAt: lc.scheduledAt, durationMins: lc.durationMins },
        teacher: teacherSession ? {
          joinedAt: teacherSession.firstJoinedAt,
          minutes: Math.round((teacherSession.durationMs || 0) / 60000),
        } : null,
        students,
      },
    });
  } catch (e) {
    console.error('[classroom attendance]', e.message);
    res.status(500).json({ success: false, message: 'Failed to load attendance.' });
  }
});

router.get('/:liveClassId/status', auth, (req, res) => {
  if (!mongoose.isValidObjectId(req.params.liveClassId))
    return res.status(400).json({ success: false, message: 'Invalid id.' });
  res.json({ success: true, data: roomStatus(req.params.liveClassId) });
});


// ════════════════════════════════════════════════════════════
// RECORDINGS LIBRARY  admin oversight + student public library
// Every class auto-records; admins browse, play, delete the weak
// ones, and mark the good ones 'featured' to enter the public
// student library. Over years this becomes the school's best asset.
// ════════════════════════════════════════════════════════════
const ADMIN = ['admin', 'ops_manager', 'dos'];

// GET /api/classroom/recordings  admin: every recording across all classes
router.get('/recordings/all', auth, requireRole(...ADMIN), async (req, res) => {
  try {
    const LiveClass = require('../models/LiveClass');
    const classes = await LiveClass.find({ 'recordings.0': { $exists: true } })
      .populate('teacherId', 'firstName lastName')
      .sort({ scheduledAt: -1 })
      .limit(500)
      .lean();
    const rows = [];
    for (const c of classes) {
      (c.recordings || []).forEach((r, idx) => {
        rows.push({
          liveClassId: c._id,
          recIndex: idx,
          recId: r._id,
          url: r.url,
          title: r.title || c.title || 'Untitled class',
          classTitle: c.title || '',
          subject: c.subject || c.subjectId?.subjectName || '',
          curriculum: c.curriculum || c.subjectId?.curriculum || '',
          teacher: c.teacherId ? `${c.teacherId.firstName || ''} ${c.teacherId.lastName || ''}`.trim() : '',
          durationSec: r.durationSec || 0,
          sizeBytes: r.sizeBytes || 0,
          recordedAt: r.recordedAt,
          featured: !!r.featured,
        });
      });
    }
    res.json({ success: true, data: { recordings: rows, count: rows.length } });
  } catch (e) {
    console.error('[recordings/all]', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

// GET /api/classroom/recordings/library  students: featured recordings only
// (visible to any student, even for a class that was not theirs).
router.get('/recordings/library', auth, async (req, res) => {
  try {
    const LiveClass = require('../models/LiveClass');
    const classes = await LiveClass.find({ 'recordings.featured': true })
      .populate('teacherId', 'firstName lastName')
      .sort({ scheduledAt: -1 })
      .limit(500)
      .lean();
    const rows = [];
    for (const c of classes) {
      (c.recordings || []).filter(r => r.featured).forEach((r) => {
        rows.push({
          recId: r._id,
          url: r.url,
          title: r.title || c.title || 'Recorded class',
          subject: c.subject || c.subjectId?.subjectName || '',
          curriculum: c.curriculum || c.subjectId?.curriculum || '',
          teacher: c.teacherId ? `${c.teacherId.firstName || ''} ${c.teacherId.lastName || ''}`.trim() : '',
          durationSec: r.durationSec || 0,
          recordedAt: r.recordedAt,
        });
      });
    }
    res.json({ success: true, data: { recordings: rows, count: rows.length } });
  } catch (e) {
    console.error('[recordings/library]', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

// GET /api/classroom/:liveClassId/recordings/:recId/download  admin only
// Returns a link, valid for ten minutes, that makes the browser save the
// recording as a file instead of playing it. Signed with our R2 keys, so
// it keeps working if the bucket is ever closed to the public.
router.get('/:liveClassId/recordings/:recId/download', auth, requireRole('admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.liveClassId) || !mongoose.isValidObjectId(req.params.recId))
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    if (!r2) return res.status(503).json({ success: false, message: 'File storage is not configured.' });
    const LiveClass = require('../models/LiveClass');
    const cls = await LiveClass.findById(req.params.liveClassId).select('title recordings').lean();
    const rec = cls && (cls.recordings || []).find(r => String(r._id) === req.params.recId);
    if (!rec) return res.status(404).json({ success: false, message: 'Recording not found.' });
    if (!rec.key) return res.status(409).json({ success: false, message: 'This recording has no stored file to download.' });
    const day = rec.recordedAt ? new Date(rec.recordedAt).toISOString().slice(0, 10) : '';
    const name = (String(rec.title || cls.title || 'Recorded class').replace(/[^\w.\- ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Recorded class') + (day ? ' ' + day : '') + '.webm';
    const url = await getSignedUrl(r2, new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: rec.key,
      ResponseContentDisposition: `attachment; filename="${name}"`,
      ResponseContentType: 'video/webm',
    }), { expiresIn: 600 });
    res.json({ success: true, data: { url, filename: name } });
  } catch (e) {
    console.error('[recordings download]', e.message);
    res.status(500).json({ success: false, message: 'Could not prepare the download.' });
  }
});

// PATCH /api/classroom/:liveClassId/recordings/:recId  admin: feature/rename.
// Featuring a recording ATTACHES it as a video on the matching lesson, so it
// appears in the Lesson Player (which already supports multiple videos per
// lesson). Unfeaturing detaches it. No separate library screen: the lesson
// player IS the library.
router.patch('/:liveClassId/recordings/:recId', auth, requireRole(...ADMIN), async (req, res) => {
  try {
    const LiveClass = require('../models/LiveClass');
    const Lesson = require('../models/Lesson');
    const cls = await LiveClass.findById(req.params.liveClassId);
    if (!cls) return res.status(404).json({ success: false, message: 'Class not found.' });
    const rec = cls.recordings.id(req.params.recId);
    if (!rec) return res.status(404).json({ success: false, message: 'Recording not found.' });

    if (typeof req.body.title === 'string') rec.title = req.body.title.trim().slice(0, 200);
    rec.reviewedBy = req.user._id;

    // Find the lesson this class belongs to: direct link first, then subtopic match.
    const findLesson = async () => {
      if (cls.preparationLessonId) {
        const l = await Lesson.findById(cls.preparationLessonId);
        if (l) return l;
      }
      if (cls.subjectId && cls.syllabusSubtopicName) {
        return Lesson.findOne({ subjectId: cls.subjectId, subtopicName: cls.syllabusSubtopicName });
      }
      return null;
    };

    if (typeof req.body.featured === 'boolean') {
      rec.featured = req.body.featured;
      const lesson = await findLesson();
      if (lesson) {
        const already = (lesson.videos || []).find(v => v.source === 'recording' && v.r2Url === rec.url);
        if (req.body.featured && !already) {
          // Attach as a video on the lesson.
          lesson.videos.push({
            source: 'recording',
            title: rec.title || cls.title || 'Recorded class',
            r2Url: rec.url,
            r2Key: rec.key || '',
            durationMins: Math.round((rec.durationSec || 0) / 60),
            durationSec: rec.durationSec || 0,
            liveClassId: cls._id,
            recordedAt: rec.recordedAt,
            createdBy: req.user._id,
          });
          await lesson.save();
        } else if (!req.body.featured && already) {
          // Detach it.
          lesson.videos = lesson.videos.filter(v => !(v.source === 'recording' && v.r2Url === rec.url));
          await lesson.save();
        }
      }
    }

    await cls.save();
    res.json({ success: true, data: { attachedToLesson: !!(await findLesson()) } });
  } catch (e) {
    console.error('[recordings patch]', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

// DELETE /api/classroom/:liveClassId/recordings/:recId  admin: remove a weak class
router.delete('/:liveClassId/recordings/:recId', auth, requireRole(...ADMIN), async (req, res) => {
  try {
    const LiveClass = require('../models/LiveClass');
    const cls = await LiveClass.findById(req.params.liveClassId).select('recordings');
    if (!cls) return res.status(404).json({ success: false, message: 'Class not found.' });
    const rec = cls.recordings.id(req.params.recId);
    if (!rec) return res.status(404).json({ success: false, message: 'Recording not found.' });
    // Best-effort delete the object from R2 (never block on it).
    if (r2 && rec.key) {
      try { await r2.send(new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: rec.key })); }
      catch (e) { console.warn('[recordings delete] R2 remove failed:', e.message); }
    }
    // If this recording was featured onto a lesson, detach it there too.
    if (rec.url) {
      const Lesson = require('../models/Lesson');
      await Lesson.updateMany(
        { 'videos.r2Url': rec.url },
        { $pull: { videos: { source: 'recording', r2Url: rec.url } } }
      );
    }
    rec.deleteOne();
    await cls.save();
    res.json({ success: true });
  } catch (e) {
    console.error('[recordings delete]', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

// GET /api/classroom/live/all  admin: every live/scheduled class to join or watch
router.get('/live/all', auth, requireRole(...ADMIN), async (req, res) => {
  try {
    const LiveClass = require('../models/LiveClass');
    const now = new Date();
    // Statuses in the DB go stale: most teachers never press "end", so a
    // taught class can sit at 'scheduled' forever. Truth is DERIVED from
    // time: a class is over once scheduledAt + duration has passed, unless
    // explicitly cancelled. This is the same rule computeStatus() applies
    // in the teacher list, applied here so nothing can hide.
    const all = await LiveClass.find({
      status: { $ne: 'cancelled' },
      $or: [
        { scheduledAt: { $gte: new Date(now.getTime() - 30 * 24 * 3600 * 1000) } },
        { status: 'live' },
      ],
    })
      .populate('teacherId', 'firstName lastName')
      .sort({ scheduledAt: -1 })
      .limit(400)
      .select('title subject grade kind scheduledAt durationMins status endedAt recordings assignedStudents teacherId')
      .lean();

    const { classStatus } = require('../lib/classWindow');
    const effective = (c) => classStatus(c, now);

    const shape = (c, eff) => ({
      _id: c._id, title: c.title, subject: c.subject, grade: c.grade,
      kind: c.kind || 'lesson', status: eff, storedStatus: c.status,
      teacher: c.teacherId ? `${c.teacherId.firstName || ''} ${c.teacherId.lastName || ''}`.trim() : '',
      scheduledAt: c.scheduledAt, durationMins: c.durationMins || 60,
      endedAt: c.endedAt || null,
      recordingCount: (c.recordings || []).length,
      assigned: (c.assignedStudents || []).length,
    });

    const rows = [], pastRows = [];
    all.forEach((c) => {
      const eff = effective(c);
      if (eff === 'ended') pastRows.push(shape(c, eff));
      else rows.push(shape(c, eff));
    });
    rows.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));

    // Did anyone actually attend the past ones? Join data tells the DOS
    // whether a class ran, ran unrecorded, or silently did not happen.
    const ClassroomSession = require('../models/ClassroomSession');
    const pastIds = pastRows.map((r) => r._id);
    const joins = pastIds.length ? await ClassroomSession.aggregate([
      { $match: { liveClassId: { $in: pastIds }, joinCount: { $gt: 0 } } },
      { $group: { _id: '$liveClassId', n: { $sum: 1 } } },
    ]) : [];
    const joinMap = Object.fromEntries(joins.map((r) => [String(r._id), r.n]));
    pastRows.forEach((r) => { r.joined = joinMap[String(r._id)] || 0; });

    res.json({ success: true, data: { classes: rows, past: pastRows } });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});


module.exports = router;
