/**
 * routes/school-reviews.js — mounted at /api/school-reviews
 *
 * The portal's occasional "How are we doing?" box for parents and students.
 *
 * GET   /prompt        — is this person due to be asked? (student, parent)
 * POST  /prompt        — record "Not now" or "opened Google" ({ action })
 * POST  /              — submit a rating ({ stars, comment, allowPublish, showAs })
 * GET   /              — every rating, newest first, with a summary (admin, Dean & Operations)
 * PATCH /:id           — approve or hide a rating for the website ({ status })
 */
const router = require('express').Router()
const { auth, requireRole } = require('../middleware/auth')
const User = require('../models/User')
const SchoolReview = require('../models/SchoolReview')
const { isDue, stamp, cleanReview, publicName, STATUSES } = require('../lib/reviewPrompt')

const fail = (res, e) => res.status(e.status || 500).json({ success: false, message: e.message })

router.get('/prompt', auth, requireRole('student', 'parent'), (req, res) => {
  res.json({ success: true, due: isDue(req.user) })
})

router.post('/prompt', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const set = stamp(req.body && req.body.action)
    if (!set || req.body.action === 'rated') return res.status(400).json({ success: false, message: 'Unknown action.' })
    await User.updateOne({ _id: req.user._id }, { $set: set })
    res.json({ success: true })
  } catch (e) { fail(res, e) }
})

router.post('/', auth, requireRole('student', 'parent'), async (req, res) => {
  try {
    const data = cleanReview(req.body)
    const review = await SchoolReview.create({
      ...data, user: req.user._id, role: req.user.role,
      name: `${req.user.firstName || ''} ${req.user.lastName || ''}`.trim(),
    })
    await User.updateOne({ _id: req.user._id }, { $set: stamp('rated') })
    res.json({ success: true, message: 'Thank you. Your rating has been sent to the school.', id: review._id })
  } catch (e) { fail(res, e) }
})

router.get('/', auth, requireRole('admin', 'ops_manager', 'dos'), async (req, res) => {
  try {
    const rows = await SchoolReview.find({}).sort({ createdAt: -1 }).limit(500).lean()
    const n = rows.length
    const average = n ? Math.round((rows.reduce((s, r) => s + r.stars, 0) / n) * 10) / 10 : 0
    const byStars = [1, 2, 3, 4, 5].map(s => ({ stars: s, count: rows.filter(r => r.stars === s).length }))
    const opened = await User.countDocuments({ 'reviewPrompt.googleOpenedAt': { $ne: null } })
    res.json({
      success: true,
      summary: { count: n, average, byStars, googleOpened: opened },
      reviews: rows.map(r => ({ ...r, publicName: publicName(r) })),
    })
  } catch (e) { fail(res, e) }
})

router.patch('/:id', auth, requireRole('admin', 'ops_manager', 'dos'), async (req, res) => {
  try {
    const status = req.body && req.body.status
    if (!STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Unknown status.' })
    const review = await SchoolReview.findById(req.params.id)
    if (!review) return res.status(404).json({ success: false, message: 'Rating not found.' })
    if (status === 'approved' && !review.allowPublish)
      return res.status(400).json({ success: false, message: 'This person did not allow their rating to be published.' })
    review.status = status
    review.decidedBy = req.user._id
    review.decidedAt = new Date()
    await review.save()
    res.json({ success: true, review: { ...review.toObject(), publicName: publicName(review) } })
  } catch (e) { fail(res, e) }
})

module.exports = router
