/**
 * components/DownloadGate.jsx
 * The form a visitor fills in before a brochure downloads (student
 * handbook, fee guide, company portfolio). Two short steps:
 *
 *   1. name, email, optional phone, and an unticked marketing box
 *   2. the six digit code we emailed to that address
 *
 * then the file downloads. A browser that has verified once keeps a
 * pass in localStorage and skips straight to the download next time.
 * Server side: backend/src/routes/downloads.js.
 */
import React, { useEffect, useRef, useState } from 'react'
import { api } from '../context/ctx.jsx'

const TITLES = {
  'student-handbook': 'Student Handbook 2027',
  'fee-structure': 'Fee Structure 2027',
  'fee-guide': 'Fee Guide 2026 to 2027',
  'portfolio': 'Company Portfolio 2026',
}
const PASS_KEY = 'sm_dl_pass'
const readPass = () => { try { return localStorage.getItem(PASS_KEY) || '' } catch { return '' } }
const savePass = (v) => { try { v ? localStorage.setItem(PASS_KEY, v) : localStorage.removeItem(PASS_KEY) } catch { /* private window */ } }
const msg = (e, fallback) => e?.response?.data?.message || fallback

const C = { ink: '#0d1220', cr: '#7D1025', gold: '#C9973A', bone: '#F7F3ED', line: '#E6DFD2', mute: '#5d5a54' }
const serif = "'Source Serif 4',Georgia,serif"
const sans = "'DM Sans',system-ui,sans-serif"
const input = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', borderRadius: 8, border: `1.5px solid ${C.line}`, fontSize: 15, fontFamily: sans, color: C.ink, background: '#fff', outline: 'none' }
const label = { display: 'block', fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: C.mute, margin: '14px 0 6px' }
const primary = (busy) => ({ width: '100%', marginTop: 18, padding: '13px 18px', borderRadius: 8, border: 'none', background: C.cr, color: '#fff', fontWeight: 800, fontSize: 15, fontFamily: sans, cursor: busy ? 'default' : 'pointer', opacity: busy ? .65 : 1 })
const linkBtn = { background: 'none', border: 'none', padding: 0, color: C.cr, fontWeight: 700, fontSize: 13.5, fontFamily: sans, cursor: 'pointer', textDecoration: 'underline' }

export default function DownloadGate({ doc, onClose }) {
  const title = TITLES[doc] || 'Document'
  const [step, setStep] = useState('checking')   // checking | form | code | done
  const [f, setF] = useState({ name: '', email: '', phone: '', consent: false })
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [url, setUrl] = useState('')
  const codeRef = useRef(null)

  const start = (u) => { setUrl(u); setStep('done'); window.location.assign(u) }

  // Already verified in this browser: skip the form.
  useEffect(() => {
    let live = true
    const pass = readPass()
    if (!pass) { setStep('form'); return }
    api.post('/downloads/again', { doc, pass })
      .then(r => { if (live) start(r.data.data.url) })
      .catch(() => { savePass(''); if (live) setStep('form') })
    return () => { live = false }
  }, [doc])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => { if (step === 'code') codeRef.current?.focus() }, [step])

  const request = async (e) => {
    e?.preventDefault()
    if (busy) return
    setErr('')
    if (f.name.trim().length < 2) return setErr('Please enter your name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return setErr('Please enter a valid email address.')
    setBusy(true)
    try {
      await api.post('/downloads/request', { doc, name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), consent: f.consent })
      setCode(''); setStep('code')
    } catch (x) { setErr(msg(x, 'We could not send the code. Please try again.')) }
    setBusy(false)
  }

  const verify = async (e) => {
    e?.preventDefault()
    if (busy) return
    setErr('')
    if (code.length !== 6) return setErr('Enter the six digit code from the email.')
    setBusy(true)
    try {
      const r = await api.post('/downloads/verify', { doc, email: f.email.trim(), code })
      savePass(r.data.data.pass)
      start(r.data.data.url)
    } catch (x) { setErr(msg(x, 'We could not check the code. Please try again.')) }
    setBusy(false)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={'Download the ' + title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 20000, background: 'rgba(8,12,20,.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, overflowY: 'auto' }}>
      <div style={{ width: '100%', maxWidth: 440, background: C.bone, borderRadius: 14, boxShadow: '0 24px 70px rgba(0,0,0,.45)', overflow: 'hidden', fontFamily: sans }}>
        <div style={{ background: C.ink, padding: '20px 24px', display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: C.gold }}>Free download</div>
            <div style={{ fontFamily: serif, fontSize: 22, color: '#fff', lineHeight: 1.2, marginTop: 4 }}>{title}</div>
          </div>
          <button onClick={onClose} aria-label="Close"
            style={{ background: 'rgba(255,255,255,.08)', border: 'none', color: '#fff', width: 32, height: 32, borderRadius: 8, fontSize: 18, lineHeight: 1, cursor: 'pointer' }}>×</button>
        </div>

        <div style={{ padding: '20px 24px 24px', color: C.ink }}>
          {step === 'checking' && <p style={{ margin: 0, fontSize: 14.5, color: C.mute }}>One moment...</p>}

          {step === 'form' && (
            <form onSubmit={request} noValidate>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: C.mute }}>Tell us where to send your download code. It takes less than a minute.</p>
              <label style={label} htmlFor="dg-name">Your name</label>
              <input id="dg-name" style={input} value={f.name} autoComplete="name" autoFocus maxLength={120}
                onChange={e => setF({ ...f, name: e.target.value })} />
              <label style={label} htmlFor="dg-email">Email address</label>
              <input id="dg-email" style={input} type="email" value={f.email} autoComplete="email" inputMode="email" maxLength={160}
                onChange={e => setF({ ...f, email: e.target.value })} />
              <label style={label} htmlFor="dg-phone">Phone or WhatsApp (optional)</label>
              <input id="dg-phone" style={input} type="tel" value={f.phone} autoComplete="tel" maxLength={40}
                onChange={e => setF({ ...f, phone: e.target.value })} />
              <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 16, fontSize: 13.5, lineHeight: 1.5, color: C.ink, cursor: 'pointer' }}>
                <input type="checkbox" checked={f.consent} onChange={e => setF({ ...f, consent: e.target.checked })}
                  style={{ marginTop: 3, width: 16, height: 16, accentColor: C.cr, flex: 'none' }} />
                <span>Email me Smartious news, guides and offers. You can unsubscribe at any time.</span>
              </label>
              {err && <p role="alert" style={{ margin: '14px 0 0', fontSize: 13.5, color: '#a3122c', fontWeight: 600 }}>{err}</p>}
              <button type="submit" disabled={busy} style={primary(busy)}>{busy ? 'Sending...' : 'Email me the code'}</button>
              <p style={{ margin: '12px 0 0', fontSize: 12, lineHeight: 1.5, color: C.mute }}>
                We use your details to send this document and to keep a record of the download. See our <a href="/privacy" style={{ color: C.cr }}>Privacy Policy</a>.
              </p>
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={verify} noValidate>
              <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: C.mute }}>
                We sent a six digit code to <strong style={{ color: C.ink }}>{f.email.trim()}</strong>. Enter it here to start your download.
              </p>
              <label style={label} htmlFor="dg-code">Six digit code</label>
              <input id="dg-code" ref={codeRef} value={code} inputMode="numeric" autoComplete="one-time-code"
                onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                style={{ ...input, fontSize: 26, fontWeight: 700, letterSpacing: '.35em', textAlign: 'center', fontFamily: serif }} />
              {err && <p role="alert" style={{ margin: '14px 0 0', fontSize: 13.5, color: '#a3122c', fontWeight: 600 }}>{err}</p>}
              <button type="submit" disabled={busy} style={primary(busy)}>{busy ? 'Checking...' : 'Download'}</button>
              <p style={{ margin: '14px 0 0', fontSize: 13, color: C.mute }}>
                Nothing arrived? Check your spam folder, or{' '}
                <button type="button" style={linkBtn} onClick={() => { setErr(''); setStep('form') }}>change the address or send again</button>.
              </p>
            </form>
          )}

          {step === 'done' && (
            <div>
              <p style={{ margin: 0, fontFamily: serif, fontSize: 19, color: C.ink }}>Your download has started.</p>
              <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.6, color: C.mute }}>
                If nothing happens, <a href={url} style={{ color: C.cr, fontWeight: 700 }}>download the {title}</a>.
              </p>
              <button type="button" onClick={onClose} style={primary(false)}>Close</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
