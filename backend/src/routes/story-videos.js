/**
 * routes/story-videos.js — mounted at /api/story-videos
 *
 * Parents and students send a short video telling their Smartious story.
 *
 * Parents and students:
 *   GET    /mine            — my videos
 *   POST   /presign         { fileName, mimeType, fileSize } → { uploadUrl, key }
 *   POST   /                { key, filename, mimeType, sizeBytes, title, note, consent }
 *   DELETE /:id             — withdraw my video (the file is removed)
 * Parents:
 *   GET    /children        — my children's videos waiting for my consent
 *   POST   /:id/consent     — I consent to my child's video being shared
 * Admin, Dean & Operations:
 *   GET    /                — every video, newest first
 *   GET    /:id/watch       — a short-lived link to play or download the file
 *   PATCH  /:id             { status, adminNote, parentConsentHow }
 */
const router = require('express').Router()
const { auth, requireRole } = require('../middleware/auth')
const r2 = require('../lib/r2Files')
const L = require('../lib/storyVideos')
const User = require('../models/User')
const StoryVideo = require('../models/StoryVideo')

const STAFF = ['admin', 'ops_manager', 'dos']
const fail = (res, code, message) => res.status(code).json({ success: false, message })
const nameOf = u => [u.firstName, u.lastName].filter(Boolean).join(' ') || u.email || ''
const childIds = req => require('./parent-portal').childIdsOf(req.user._id, req.user.email)

router.get('/mine', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const videos = await StoryVideo.find({ user: req.user._id }).sort({ createdAt: -1 }).select('-key').lean()
    res.json({ success: true, videos, limit: L.MAX_PER_PERSON, maxBytes: L.MAX_BYTES })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/presign', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    if (!r2.ready()) return fail(res, 503, 'Video uploads are not available right now. Please tell the school.')
    const { fileName, mimeType, fileSize } = req.body || {}
    const err = L.checkVideo({ mimeType, fileSize })
    if (err) return fail(res, 400, err)
    if (await StoryVideo.countDocuments({ user: req.user._id }) >= L.MAX_PER_PERSON)
      return fail(res, 400, `You have already sent ${L.MAX_PER_PERSON} videos. Withdraw one to send another.`)
    const key = L.videoKey(req.user._id, fileName)
    res.json({ success: true, uploadUrl: await r2.signedPut(key, mimeType), key })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const b = req.body || {}
    if (!L.ownsKey(req.user._id, b.key)) return fail(res, 400, 'That upload does not belong to you.')
    const err = L.checkVideo({ mimeType: b.mimeType, fileSize: b.sizeBytes })
    if (err) return fail(res, 400, err)
    if (await StoryVideo.countDocuments({ user: req.user._id }) >= L.MAX_PER_PERSON)
      return fail(res, 400, `You have already sent ${L.MAX_PER_PERSON} videos.`)
    const video = await StoryVideo.create({
      ...L.cleanSubmission(b, req.user), key: String(b.key).slice(0, 300),
      user: req.user._id, role: req.user.role, name: nameOf(req.user),
    })
    try {
      const staff = await User.find({ role: { $in: ['admin', 'ops_manager'] }, isActive: { $ne: false } }).select('_id').lean()
      require('../lib/notify').notify(staff.map(s => s._id), { title: 'New story video', body: `${video.name} (${video.role}) sent a story video.`, module: 'storyvideos' })
    } catch (e) { /* best effort */ }
    const out = video.toObject(); delete out.key
    res.json({
      success: true, video: out,
      message: req.user.role === 'student'
        ? 'Thank you. Your video has been sent. A parent or guardian must also consent before we share it.'
        : 'Thank you. Your video has been sent to the school.',
    })
  } catch (e) { fail(res, e.status || 500, e.code === 11000 ? 'That video has already been sent.' : e.message) }
})

router.delete('/:id', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const video = await StoryVideo.findOne({ _id: req.params.id, user: req.user._id })
    if (!video) return fail(res, 404, 'Video not found.')
    try { await r2.remove([video.key]) } catch (e) { console.error('[story videos] could not remove file:', e.message) }
    await video.deleteOne()
    res.json({ success: true, message: 'Your video has been withdrawn and deleted.' })
  } catch (e) { fail(res, 500, e.message) }
})

router.get('/children', auth, requireRole('parent'), async (req, res) => {
  try {
    const ids = (await childIds(req)) || []
    const videos = ids.length
      ? await StoryVideo.find({ user: { $in: ids }, role: 'student' }).sort({ createdAt: -1 }).select('-key').lean()
      : []
    res.json({ success: true, videos })
  } catch (e) { fail(res, 500, e.message) }
})

router.post('/:id/consent', auth, requireRole('parent'), async (req, res) => {
  try {
    const video = await StoryVideo.findById(req.params.id)
    const ids = (await childIds(req)) || []
    if (!video || video.role !== 'student' || !ids.includes(String(video.user))) return fail(res, 404, 'Video not found.')
    if (video.parentConsent !== 'given') {
      video.parentConsent = 'given'
      video.parentConsentBy = req.user._id
      video.parentConsentByName = nameOf(req.user)
      video.parentConsentAt = new Date()
      video.parentConsentHow = 'portal'
      await video.save()
    }
    res.json({ success: true, message: 'Thank you. Your consent has been recorded.' })
  } catch (e) { fail(res, 500, e.message) }
})

router.get('/', auth, requireRole(...STAFF), async (req, res) => {
  try {
    const videos = await StoryVideo.find({}).sort({ createdAt: -1 }).limit(500).select('-key').lean()
    res.json({
      success: true, videos,
      summary: {
        total: videos.length,
        new: videos.filter(v => v.status === 'new').length,
        approved: videos.filter(v => v.status === 'approved').length,
        awaitingParent: videos.filter(v => v.parentConsent === 'pending').length,
      },
    })
  } catch (e) { fail(res, 500, e.message) }
})

router.get('/:id/watch', auth, async (req, res) => {
  try {
    const video = await StoryVideo.findById(req.params.id).lean()
    if (!video) return fail(res, 404, 'Video not found.')
    let allowed = STAFF.includes(req.user.role) || String(video.user) === String(req.user._id)
    if (!allowed && req.user.role === 'parent') allowed = ((await childIds(req)) || []).includes(String(video.user))
    if (!allowed) return fail(res, 403, 'You cannot open this video.')
    if (!r2.ready()) return fail(res, 503, 'Video storage is not available right now.')
    res.json({ success: true, url: await r2.signedGet(video.key, video.filename || 'story-video.mp4') })
  } catch (e) { fail(res, 500, e.message) }
})

router.patch('/:id', auth, requireRole(...STAFF), async (req, res) => {
  try {
    const b = req.body || {}
    const video = await StoryVideo.findById(req.params.id)
    if (!video) return fail(res, 404, 'Video not found.')
    // Consent taken outside the portal (a call, a signed form): recorded with how.
    if (b.parentConsentHow !== undefined && video.parentConsent === 'pending') {
      const how = String(b.parentConsentHow || '').trim().slice(0, 200)
      if (!how) return fail(res, 400, 'Say how the parent or guardian gave consent.')
      video.parentConsent = 'given'
      video.parentConsentByName = nameOf(req.user) + ' (recorded by staff)'
      video.parentConsentAt = new Date()
      video.parentConsentHow = how
    }
    if (b.status !== undefined) {
      if (!L.STATUSES.includes(b.status)) return fail(res, 400, 'Unknown status.')
      if (b.status === 'approved') { const no = L.approvalBlock(video); if (no) return fail(res, 400, no) }
      video.status = b.status
      video.decidedBy = req.user._id
      video.decidedAt = new Date()
    }
    if (b.adminNote !== undefined) video.adminNote = String(b.adminNote || '').trim().slice(0, 600)
    await video.save()
    const out = video.toObject(); delete out.key
    res.json({ success: true, video: out })
  } catch (e) { fail(res, 500, e.message) }
})

module.exports = router
