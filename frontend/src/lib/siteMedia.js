/**
 * siteMedia.js: where the public website's videos and photos are served from.
 * ============================================================
 * These files used to be linked straight to Cloudinary. They now live in
 * the school's own R2 bucket, under site-media/, copied there once by
 * backend/src/routes/site-media.js (Admin > Settings > Site media).
 *
 * media(path) takes the old Cloudinary path, such as
 * 'video/upload/so_0/0528_1_fb8yz8.jpg', and returns the R2 address when
 * VITE_MEDIA_BASE is set at build time (Netlify), or the Cloudinary
 * address when it is not. Leaving the variable unset is the rollback.
 *
 * mediaKey() must stay identical to backend/src/lib/siteMedia.js.
 */
const CLOUDINARY = 'https://res.cloudinary.com/dae99gz1m/'
const BASE = String(import.meta.env?.VITE_MEDIA_BASE || '').trim().replace(/\/+$/, '')

/** R2 object key for a Cloudinary path: transformation characters become underscores. */
export const mediaKey = (path) => 'site-media/' + String(path).replace(/^\/+/, '').replace(/[^A-Za-z0-9._/-]/g, '_')

export const media = (path) => BASE ? BASE + '/' + mediaKey(path) : CLOUDINARY + String(path).replace(/^\/+/, '')

/**
 * A file that ships with the website itself (frontend/public/), such as
 * 'hero/hero-mobile.mp4'. Served from R2 once moved, and from the
 * website's own copy until then.
 */
export const siteFile = (path) => BASE ? BASE + '/' + mediaKey(path) : '/' + String(path).replace(/^\/+/, '')

/** Host to preconnect to: the R2 public host once moved, Cloudinary before. */
export const MEDIA_ORIGIN = BASE ? new URL(BASE).origin : 'https://res.cloudinary.com'
