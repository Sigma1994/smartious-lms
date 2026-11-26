/**
 * components/ReviewPrompt.jsx
 * The occasional pop-up in the parent and student portals. The server says
 * which one is due (backend/src/lib/reviewPrompt.js):
 *
 *   'google' — an invitation to review the school on Google
 *   'video'  — an invitation to send a short story video
 *
 * Each stops for good once answered, comes back 45 days after "Not now",
 * and no more than one shows in any 14 days.
 */
import React, { useEffect, useState } from 'react'
import { api } from '../context/ctx.jsx'
import { PORTAL_REVIEW_URL } from '../data/googleReviews.js'

const WAIT_MS = 25000   // let the person settle into the portal first
const SERIF = '"Source Serif 4",Georgia,serif'
const SANS = '"DM Sans",system-ui,sans-serif'
const INK = '#080C14', CRIMSON = '#7D1025', GOLD = '#C9A030'

function Star() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill={GOLD} aria-hidden="true">
      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
    </svg>
  )
}
function Camera() {
  return (
    <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14" /><rect x="3" y="6" width="12" height="12" rx="2" />
    </svg>
  )
}

export default function ReviewPrompt({ role = 'parent', onShareStory }) {
  const [kind, setKind] = useState(null)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      api.get('/school-reviews/prompt')
        .then(r => { if (alive && (r.data?.due === 'google' || r.data?.due === 'video')) setKind(r.data.due) })
        .catch(() => {})
    }, WAIT_MS)
    return () => { alive = false; clearTimeout(timer) }
  }, [])

  if (!kind) return null

  const record = action => { api.post('/school-reviews/prompt', { action }).catch(() => {}) }
  const close = action => { record(action); setKind(null) }
  const btn = { fontFamily: SANS, fontSize: 14, fontWeight: 700, borderRadius: 8, padding: '11px 20px', cursor: 'pointer', border: 'none' }
  const google = kind === 'google'

  return (
    <div role="dialog" aria-modal="true" aria-label={google ? 'Review Smartious on Google' : 'Share your Smartious story'}
      style={{ position: 'fixed', inset: 0, zIndex: 4000, background: 'rgba(8,12,20,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 16, width: '100%', maxWidth: 440, boxShadow: '0 24px 70px rgba(8,12,20,.35)', borderTop: '4px solid ' + GOLD }}>
        <div style={{ padding: '26px 26px 22px', textAlign: 'center' }}>
          <div style={{ fontFamily: SANS, fontSize: 11, letterSpacing: 2.5, fontWeight: 700, color: GOLD }}>{google ? 'YOUR VIEW MATTERS' : 'YOUR STORY MATTERS'}</div>
          <div style={{ display: 'flex', gap: 4, justifyContent: 'center', margin: '14px 0 10px' }}>
            {google ? [1, 2, 3, 4, 5].map(n => <Star key={n} />) : <Camera />}
          </div>
          <h2 style={{ fontFamily: SERIF, fontSize: 24, fontWeight: 600, color: INK, margin: '0 0 8px', lineHeight: 1.25 }}>
            {google ? 'Would you review us on Google?' : 'Would you tell your Smartious story?'}
          </h2>
          <p style={{ fontFamily: SANS, fontSize: 14, color: '#4B5563', lineHeight: 1.6, margin: '0 0 20px' }}>
            {google
              ? (role === 'student'
                ? 'Your honest review of learning with Smartious helps other students and families find us. It takes about a minute.'
                : 'Your honest review of Smartious helps other families find us. It takes about a minute.')
              : (role === 'student'
                ? 'Record a short video on your phone about your journey with Smartious. We show you how, step by step.'
                : 'Record a short video on your phone about your family\'s journey with Smartious. We show you how, step by step.')}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => close(google ? 'dismiss' : 'video_dismiss')} style={{ ...btn, background: 'none', color: '#6B7280' }}>Not now</button>
            {google
              ? <a href={PORTAL_REVIEW_URL} target="_blank" rel="noopener noreferrer" onClick={() => close('google')}
                  style={{ ...btn, background: CRIMSON, color: '#fff', textDecoration: 'none', display: 'inline-block' }}>Write a Google review</a>
              : <button type="button" onClick={() => { close('video_open'); onShareStory && onShareStory() }} style={{ ...btn, background: CRIMSON, color: '#fff' }}>Share my story</button>}
          </div>
        </div>
      </div>
    </div>
  )
}
