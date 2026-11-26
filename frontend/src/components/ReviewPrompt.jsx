/**
 * components/ReviewPrompt.jsx
 * The occasional "How are we doing?" box in the parent and student portals.
 *
 * The server decides when a person is due (backend/src/lib/reviewPrompt.js:
 * not in the first 30 days, 45 days after "Not now", 180 days after they
 * rated or opened Google). Everyone is offered the same two things whatever
 * stars they give: a rating kept by the school, and a Google review.
 */
import React, { useEffect, useState } from 'react'
import { api } from '../context/ctx.jsx'
import { PORTAL_REVIEW_URL } from '../data/googleReviews.js'

const WAIT_MS = 25000   // let the person settle into the portal first
const SERIF = '"Source Serif 4",Georgia,serif'
const SANS = '"DM Sans",system-ui,sans-serif'
const INK = '#080C14', CRIMSON = '#7D1025', GOLD = '#C9A030'

function Star({ on, size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? GOLD : 'none'} stroke={on ? GOLD : '#C9C2B4'} strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  )
}

export default function ReviewPrompt({ role = 'parent', preview = false }) {
  const [open, setOpen] = useState(preview)
  const [stars, setStars] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [allowPublish, setAllowPublish] = useState(false)
  const [showAs, setShowAs] = useState('first_name')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (preview) return
    let alive = true
    const timer = setTimeout(() => {
      api.get('/school-reviews/prompt')
        .then(r => { if (alive && r.data?.due) setOpen(true) })
        .catch(() => {})
    }, WAIT_MS)
    return () => { alive = false; clearTimeout(timer) }
  }, [preview])

  if (!open) return null

  const record = action => { if (!preview) api.post('/school-reviews/prompt', { action }).catch(() => {}) }
  const notNow = () => { if (!sent) record('dismiss'); setOpen(false) }
  const openGoogle = () => { record('google') }
  const submit = async () => {
    if (!stars) { setError('Choose a star rating first.'); return }
    setBusy(true); setError('')
    try {
      if (!preview) await api.post('/school-reviews', { stars, comment, allowPublish, showAs })
      setSent(true)
    } catch (e) {
      setError(e?.response?.data?.message || 'Could not send your rating. Please try again.')
    } finally { setBusy(false) }
  }

  const shown = hover || stars
  const btn = { fontFamily: SANS, fontSize: 14, fontWeight: 700, borderRadius: 8, padding: '11px 20px', cursor: 'pointer', border: 'none' }

  return (
    <div role="dialog" aria-modal="true" aria-label="Rate Smartious"
      style={{ position: 'fixed', inset: 0, zIndex: 4000, background: 'rgba(8,12,20,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 460, maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 24px 70px rgba(8,12,20,.35)', borderTop: '4px solid ' + GOLD }}>
        <div style={{ padding: '26px 26px 22px' }}>
          {!sent ? (
            <>
              <div style={{ fontFamily: SANS, fontSize: 11, letterSpacing: 2.5, fontWeight: 700, color: GOLD }}>YOUR VIEW MATTERS</div>
              <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, color: INK, margin: '8px 0 6px', lineHeight: 1.25 }}>How are we doing?</h2>
              <p style={{ fontFamily: SANS, fontSize: 14, color: '#4B5563', lineHeight: 1.6, margin: '0 0 16px' }}>
                {role === 'student'
                  ? 'Tell us how learning with Smartious is going. It takes less than a minute.'
                  : 'Tell us how Smartious is working for your family. It takes less than a minute.'}
              </p>

              <div style={{ display: 'flex', gap: 6, justifyContent: 'center', margin: '4px 0 14px' }} onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map(n => (
                  <button key={n} type="button" aria-label={n + (n === 1 ? ' star' : ' stars')} aria-pressed={stars === n}
                    onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(0)} onClick={() => { setStars(n); setError('') }}
                    style={{ background: 'none', border: 'none', padding: 4, cursor: 'pointer', lineHeight: 0 }}>
                    <Star on={n <= shown} />
                  </button>
                ))}
              </div>

              <textarea value={comment} onChange={e => setComment(e.target.value)} rows={3} maxLength={1500}
                placeholder="Anything you would like us to know (optional)"
                style={{ width: '100%', boxSizing: 'border-box', fontFamily: SANS, fontSize: 14, color: INK, border: '1px solid #DDD6C8', borderRadius: 8, padding: '10px 12px', resize: 'vertical', background: '#FDFAF4' }} />

              <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontFamily: SANS, fontSize: 13, color: '#374151', lineHeight: 1.5, margin: '12px 0 0', cursor: 'pointer' }}>
                <input type="checkbox" checked={allowPublish} onChange={e => setAllowPublish(e.target.checked)} style={{ marginTop: 3 }} />
                <span>Smartious may show my rating and comment on its website.</span>
              </label>
              {allowPublish && (
                <div style={{ fontFamily: SANS, fontSize: 13, color: '#374151', margin: '8px 0 0 24px', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  <label style={{ cursor: 'pointer' }}><input type="radio" name="sm-showas" checked={showAs === 'first_name'} onChange={() => setShowAs('first_name')} /> With my first name</label>
                  <label style={{ cursor: 'pointer' }}><input type="radio" name="sm-showas" checked={showAs === 'anonymous'} onChange={() => setShowAs('anonymous')} /> Without my name</label>
                </div>
              )}

              {error && <div style={{ fontFamily: SANS, fontSize: 13, color: '#991B1B', marginTop: 10 }}>{error}</div>}

              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18, flexWrap: 'wrap' }}>
                <button type="button" onClick={notNow} disabled={busy} style={{ ...btn, background: 'none', color: '#6B7280' }}>Not now</button>
                <button type="button" onClick={submit} disabled={busy} style={{ ...btn, background: CRIMSON, color: '#fff', opacity: busy ? .7 : 1 }}>{busy ? 'Sending...' : 'Send rating'}</button>
              </div>

              <div style={{ borderTop: '1px solid #EEE8DB', marginTop: 18, paddingTop: 14, fontFamily: SANS, fontSize: 13, color: '#4B5563', lineHeight: 1.6 }}>
                You can also review us on Google.{' '}
                <a href={PORTAL_REVIEW_URL} target="_blank" rel="noopener noreferrer" onClick={openGoogle} style={{ color: CRIMSON, fontWeight: 700 }}>Write a Google review</a>
              </div>
            </>
          ) : (
            <>
              <div style={{ fontFamily: SANS, fontSize: 11, letterSpacing: 2.5, fontWeight: 700, color: GOLD }}>THANK YOU</div>
              <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, color: INK, margin: '8px 0 6px', lineHeight: 1.25 }}>Your rating has been sent</h2>
              <p style={{ fontFamily: SANS, fontSize: 14, color: '#4B5563', lineHeight: 1.6, margin: '0 0 18px' }}>
                It goes straight to the school's leadership. If you have a moment, a Google review helps other families find us.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setOpen(false)} style={{ ...btn, background: 'none', color: '#6B7280' }}>Close</button>
                <a href={PORTAL_REVIEW_URL} target="_blank" rel="noopener noreferrer" onClick={() => { openGoogle(); setOpen(false) }}
                  style={{ ...btn, background: CRIMSON, color: '#fff', textDecoration: 'none', display: 'inline-block' }}>Write a Google review</a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
