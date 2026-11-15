/**
 * lib/siteMedia.js: the public website's videos and photos in R2.
 * ============================================================
 * The marketing site linked these files straight to Cloudinary. This
 * copies each one into the school's R2 bucket under site-media/, so the
 * site can be served without Cloudinary. The list of files is
 * data/siteMedia.json; the key rule matches frontend/src/lib/siteMedia.js.
 *
 * Videos are fetched at the size and quality the site already asked
 * Cloudinary for, so what visitors receive does not change. Gallery
 * photos were served at full camera size; they are fetched at up to
 * 1600px wide, which is lighter for visitors and looks the same.
 */
const CLOUDINARY = 'https://res.cloudinary.com/dae99gz1m/'
const SITE = 'https://smartioushomeschool.com/'
const PATHS = require('../data/siteMedia.json')

const mediaKey = (path) => 'site-media/' + String(path).replace(/^\/+/, '').replace(/[^A-Za-z0-9._/-]/g, '_')

/** Address to copy from. Untransformed photos are fetched resized; everything else exactly as the site requested it. */
function sourceUrl(path) {
  // Files that ship with the website (the hero video) are copied from the live site.
  if (/^hero\//.test(path)) return SITE + path
  const m = /^image\/upload\/(v\d+\/.+)$/.exec(path)
  return CLOUDINARY + (m ? 'image/upload/q_auto:good,w_1600,c_limit/' + m[1] : path)
}

const READY = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET_NAME)
const publicBase = () => String(process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '')
let s3 = null
function client() {
  if (!s3) {
    const { S3Client } = require('@aws-sdk/client-s3')
    s3 = new S3Client({ region: 'auto', endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } })
  }
  return s3
}

/** Size in bytes of a stored file, or null when it is not in the bucket. */
async function stored(key) {
  const { HeadObjectCommand } = require('@aws-sdk/client-s3')
  try { const r = await client().send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key })); return r.ContentLength || 0 }
  catch (e) { if (e?.$metadata?.httpStatusCode === 404 || e?.name === 'NotFound') return null; throw e }
}

async function copyOne(path) {
  const key = mediaKey(path)
  const res = await fetch(sourceUrl(path), { signal: AbortSignal.timeout(180000) })
  if (!res.ok) throw new Error('Cloudinary answered ' + res.status)
  const type = res.headers.get('content-type') || ''
  if (!/^(image|video)\//.test(type)) throw new Error('Unexpected file type: ' + (type || 'none'))
  const body = Buffer.from(await res.arrayBuffer())
  if (!body.length) throw new Error('Empty file')
  const { PutObjectCommand } = require('@aws-sdk/client-s3')
  await client().send(new PutObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key, Body: body, ContentType: type,
    CacheControl: 'public, max-age=31536000, immutable' }))
  return body.length
}

// One copy job at a time, kept in memory: it is a one-off and can be re-run safely.
const job = { running: false, startedAt: null, finishedAt: null, done: 0, copied: 0, skipped: 0, bytes: 0, failed: [] }

async function run() {
  if (job.running) return
  Object.assign(job, { running: true, startedAt: new Date(), finishedAt: null, done: 0, copied: 0, skipped: 0, bytes: 0, failed: [] })
  try {
    for (const path of PATHS) {
      try {
        if (await stored(mediaKey(path)) > 0) job.skipped++
        else { job.bytes += await copyOne(path); job.copied++ }
      } catch (e) { job.failed.push({ path, error: String(e.message || e).slice(0, 200) }) }
      job.done++
    }
  } finally { job.running = false; job.finishedAt = new Date() }
}

/** How many of the listed files are already in R2. */
async function inventory() {
  let present = 0, bytes = 0
  const missing = []
  for (const path of PATHS) {
    const size = await stored(mediaKey(path))
    if (size > 0) { present++; bytes += size } else missing.push(path)
  }
  return { total: PATHS.length, present, bytes, missing }
}

module.exports = { PATHS, mediaKey, sourceUrl, ready: READY, publicBase, run, job, inventory }
