/**
 * routes/site-media.js: move the public website's media from Cloudinary to R2.
 * ============================================================
 *   GET  /api/site-media/status    what is in R2, and the copy job's progress
 *   POST /api/site-media/migrate   start copying (admin only; safe to repeat)
 *
 * The copy runs in the background and skips files already stored, so it
 * can be pressed again after a failure. See lib/siteMedia.js.
 */
const express = require('express')
const { auth, requireRole } = require('../middleware/auth')
const sm = require('../lib/siteMedia')

const router = express.Router()
const ok = (res, data, msg) => res.json({ success: true, data, message: msg || '' })
const fail = (res, code, msg) => res.status(code).json({ success: false, message: msg })

const jobView = () => ({ running: sm.job.running, startedAt: sm.job.startedAt, finishedAt: sm.job.finishedAt, total: sm.PATHS.length,
  done: sm.job.done, copied: sm.job.copied, skipped: sm.job.skipped, bytes: sm.job.bytes, failed: sm.job.failed })

router.get('/status', auth, requireRole('admin'), async (req, res) => {
  try {
    if (!sm.ready()) return ok(res, { configured: false, total: sm.PATHS.length, job: jobView() }, 'File storage (R2) is not configured on the server.')
    const inv = await sm.inventory()
    return ok(res, { configured: true, publicBase: sm.publicBase(), ...inv, missing: inv.missing.slice(0, 20), job: jobView() })
  } catch (e) { return fail(res, 500, 'Could not read file storage: ' + (e.message || e)) }
})

router.post('/migrate', auth, requireRole('admin'), (req, res) => {
  if (!sm.ready()) return fail(res, 503, 'File storage (R2) is not configured on the server.')
  if (!sm.publicBase()) return fail(res, 503, 'R2_PUBLIC_URL is not set on the server, so copied files would have no public address.')
  if (sm.job.running) return ok(res, { job: jobView() }, 'A copy is already running.')
  sm.run().catch(e => console.error('[site-media] copy failed:', e))
  return ok(res, { job: jobView() }, 'Copy started.')
})

module.exports = router
