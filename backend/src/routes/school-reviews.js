/**
 * routes/school-reviews.js — mounted at /api/school-reviews
 *
 * The portal's occasional pop-up for parents and students: a Google review,
 * or a story video (routes/story-videos.js). Only when the person was last
 * asked is stored here.
 *
 * GET  /prompt — which pop-up is due: 'google', 'video' or null
 * POST /prompt — record what they did ({ action }: dismiss, google, video_dismiss, video_open)
 */
const router = require('express').Router()
const { auth, requireRole } = require('../middleware/auth')
const User = require('../models/User')
const { nextPrompt, stamp } = require('../lib/reviewPrompt')

router.get('/prompt', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const hasVideo = !!(await require('../models/StoryVideo').exists({ user: req.user._id }))
    res.json({ success: true, due: nextPrompt(req.user, { hasVideo }) })
  } catch (e) { res.json({ success: true, due: null }) }
})

router.post('/prompt', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const set = stamp(req.body && req.body.action)
    if (!set) return res.status(400).json({ success: false, message: 'Unknown action.' })
    await User.updateOne({ _id: req.user._id }, { $set: set })
    res.json({ success: true })
  } catch (e) { res.status(500).json({ success: false, message: e.message }) }
})

module.exports = router
