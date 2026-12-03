/**
 * lib/apiBase.js — a second road to the server.
 *
 * The site normally talks straight to the server's own address. Some
 * networks cannot reach that address at all, although they load this
 * website without trouble: the browser then reports a network failure with
 * no reply. When that happens we send the same request through this
 * website's own address instead (Netlify forwards /api/* to the server, see
 * public/_redirects) and remember the choice for a week, so later requests
 * go that way at once.
 */
const DIRECT = String(import.meta.env?.VITE_API_URL || 'https://smartious-backend.onrender.com').replace(/\/$/, '')
const KEY = 'sm_api_via_site'
const WEEK = 7 * 24 * 60 * 60 * 1000
const local = () => typeof window !== 'undefined' && window.location.hostname === 'localhost'

/** True where the direct address exists and a second road makes sense. */
export const hasSecondRoad = () => !!DIRECT && !local()

export function viaSite() {
  if (!hasSecondRoad()) return false
  try { const at = Number(localStorage.getItem(KEY)); return !!at && Date.now() - at < WEEK } catch (e) { return false }
}
export function markViaSite() { try { localStorage.setItem(KEY, String(Date.now())) } catch (e) { /* private mode */ } }

/** The address to put in front of "/api/...": the server's own, or none for this website. */
export const apiOrigin = () => (viaSite() ? '' : DIRECT)

/**
 * fetch() for server calls. Takes the full direct address or a path; on a
 * network failure it tries once more through this website.
 */
export async function apiFetch(url, opts) {
  const path = DIRECT && String(url).startsWith(DIRECT) ? String(url).slice(DIRECT.length) : null
  if (path !== null && viaSite()) return fetch(path, opts)
  try {
    return await fetch(url, opts)
  } catch (e) {
    if (path === null || !hasSecondRoad() || e?.name === 'AbortError') throw e
    const res = await fetch(path, opts)
    markViaSite()
    return res
  }
}
