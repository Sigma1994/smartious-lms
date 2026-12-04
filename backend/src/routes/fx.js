/**
 * routes/fx.js — mounted at /api/fx
 *
 * GET /api/fx → { success, base: 'USD', rates: { NGN, EGP, ... every currency the source gives }, asOf }
 *
 * The day's exchange rates, for the fee calculator's "about ... in your
 * currency" line. Fetched from a public rates service and kept in memory
 * for twelve hours. If the service cannot be reached the route answers
 * with no rates and the calculator shows US dollars only. Fees are never
 * computed from these rates: they only translate a dollar figure for
 * display.
 */
const router = require('express').Router()

const SOURCE = process.env.FX_RATES_URL || 'https://open.er-api.com/v6/latest/USD'
const TTL_MS = 12 * 60 * 60 * 1000

let cache = { at: 0, rates: null, asOf: null }

/** Keep only sane rates, keyed by a three-letter currency code, from the service's answer. */
function pickRates(body) {
  const src = body && body.rates
  if (!src || typeof src !== 'object') return null
  const out = {}
  for (const code of Object.keys(src)) {
    if (!/^[A-Z]{3}$/.test(code)) continue
    const v = Number(src[code])
    if (Number.isFinite(v) && v > 0) out[code] = v
  }
  return Object.keys(out).length ? out : null
}

async function refresh() {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 6000)
  try {
    const res = await fetch(SOURCE, { signal: ctrl.signal })
    if (!res.ok) throw new Error('rates service answered ' + res.status)
    const body = await res.json()
    const rates = pickRates(body)
    if (!rates) throw new Error('rates service sent no usable rates')
    cache = { at: Date.now(), rates, asOf: body.time_last_update_utc || new Date().toUTCString() }
  } finally { clearTimeout(timer) }
}

/** The day's rates (units of each currency for one US dollar), or {} when the service cannot be reached. */
async function getRates() {
  if (!cache.rates || Date.now() - cache.at > TTL_MS) {
    try { await refresh() } catch (e) { console.error('[fx] could not refresh rates:', e.message) }
  }
  return cache.rates || {}
}

router.get('/', async (req, res) => {
  await getRates()
  res.set('Cache-Control', 'public, max-age=3600')
  res.json({ success: true, base: 'USD', rates: cache.rates || {}, asOf: cache.asOf })
})

module.exports = router
module.exports.pickRates = pickRates
module.exports.getRates = getRates
