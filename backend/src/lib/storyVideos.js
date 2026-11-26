/**
 * lib/storyVideos.js — story videos sent by parents and students.
 *
 * A video shows a real person, often a child, so nothing is used publicly
 * without consent: the sender must agree when sending, a student's video
 * also needs a parent or guardian's consent, and an administrator approves
 * it last. See routes/story-videos.js.
 */
const crypto = require('crypto')

const VIDEO_MIME = ['video/mp4', 'video/quicktime', 'video/webm']
const MAX_BYTES = 300 * 1024 * 1024
const MAX_PER_PERSON = 5
const STATUSES = ['new', 'approved', 'declined']
const PARENT_CONSENT = ['not_needed', 'pending', 'given']
const PREFIX = 'story-videos/'

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max)

function checkVideo({ mimeType, fileSize }) {
  if (!VIDEO_MIME.includes(mimeType)) return 'Send the video as an MP4, MOV or WebM file.'
  const size = Number(fileSize) || 0
  if (size <= 0) return 'That file is empty.'
  if (size > MAX_BYTES) return `This video is too large. The limit is ${Math.round(MAX_BYTES / 1048576)} MB, which is about three minutes from a phone.`
  return ''
}

const safeName = f => String(f || 'video').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'video'
const videoKey = (userId, fileName) => `${PREFIX}${userId}/${crypto.randomUUID()}-${safeName(fileName)}`
const ownsKey = (userId, key) => String(key || '').startsWith(`${PREFIX}${userId}/`)

/** Clean what the sender typed, or throw a 400. */
function cleanSubmission(body, user) {
  const b = body || {}
  if (b.consent !== true) throw Object.assign(new Error('Tick the box to say Smartious may share your video.'), { status: 400 })
  return {
    title: str(b.title, 120),
    note: str(b.note, 600),
    filename: str(b.filename, 200),
    mimeType: str(b.mimeType, 100),
    sizeBytes: Math.max(0, Number(b.sizeBytes) || 0),
    consent: true,
    consentAt: new Date(),
    parentConsent: user.role === 'student' ? 'pending' : 'not_needed',
  }
}

/** Why this video cannot be approved for sharing, or ''. */
function approvalBlock(video) {
  if (!video.consent) return 'The sender did not agree to the video being shared.'
  if (video.parentConsent === 'pending') return 'A parent or guardian has not yet consented to this student\'s video.'
  return ''
}

module.exports = { VIDEO_MIME, MAX_BYTES, MAX_PER_PERSON, STATUSES, PARENT_CONSENT, PREFIX, checkVideo, videoKey, ownsKey, cleanSubmission, approvalBlock }
