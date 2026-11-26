/**
 * components/StoryVideos.jsx — "Share your story" in the parent and student
 * portals: how to film a short video about the Smartious journey, a form to
 * send it, and the videos already sent. A parent also sees their children's
 * videos that wait for consent. Server: backend/src/routes/story-videos.js.
 */
import { wordsForUpload } from '../lib/errorWords.js'
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { api } from '../context/ctx.jsx'

const SERIF = '"Source Serif 4",Georgia,serif'
const SANS = '"DM Sans",system-ui,sans-serif'
const INK = '#080C14', CRIMSON = '#7D1025', GOLD = '#C9A030', LINE = '#E5DFD3', MUTE = '#6B7280'
const ACCEPT = 'video/mp4,video/quicktime,video/webm'

const STEPS = [
  ['Set up', [
    'Hold the phone upright (portrait), at eye level. Rest it on a shelf or a stack of books so it stays still.',
    'Face a window or a lamp. The light should fall on your face, not come from behind you.',
    'Choose a quiet room. Switch off the television, music and fans.',
    'Stand or sit about an arm\'s length from the phone, with your head and shoulders in the picture.',
  ]],
  ['What to say', [
    'Start with your first name, where you live and what you study with Smartious.',
    'Say what school or learning was like before you joined.',
    'Describe what changed: a subject, a grade, your confidence or your daily routine.',
    'Share one moment or one teacher that stands out.',
    'Finish with what you would tell a family thinking about joining.',
  ]],
  ['Keep in mind', [
    'Aim for 60 to 90 seconds. Three minutes is the most we can take.',
    'Speak in your own words. Do not read from a script.',
    'Film only yourself. Do not show other children or people who have not agreed.',
    'Do not add music, filters or text. We will do any editing.',
    'Watch it once before sending. If you cannot hear yourself clearly, record again.',
  ]],
]

const fmtDate = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB'
const pill = (bg, fg, bd) => ({ display: 'inline-block', padding: '3px 10px', background: bg, color: fg, border: '1px solid ' + bd, borderRadius: 99, fontSize: 11.5, fontWeight: 700, fontFamily: SANS, whiteSpace: 'nowrap' })
const errOf = (e, fallback) => e?.response?.data?.message || e?.message || fallback

function put(url, file, onPct) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url); xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    xhr.upload.onprogress = e => { if (e.total) onPct(Math.round(100 * e.loaded / e.total)) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(wordsForUpload(xhr.status))))
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'))
    xhr.send(file)
  })
}

function StatusPills({ v }) {
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      {v.status === 'approved' && <span style={pill('#ECFDF5', '#065F46', '#A7F3D0')}>Approved to share</span>}
      {v.status === 'declined' && <span style={pill('#F3F4F6', '#6B7280', '#E5E7EB')}>Not being used</span>}
      {v.status === 'new' && <span style={pill('#FEF3C7', '#92400E', '#FDE68A')}>With the school</span>}
      {v.parentConsent === 'pending' && <span style={pill('#FEF2F2', '#991B1B', '#FECACA')}>Waiting for a parent's consent</span>}
      {v.parentConsent === 'given' && <span style={pill('#ECFDF5', '#065F46', '#A7F3D0')}>Parent consented</span>}
    </span>
  )
}

export default function StoryVideos({ role = 'parent', toast }) {
  const [mine, setMine] = useState(null)
  const [limit, setLimit] = useState(5)
  const [maxBytes, setMaxBytes] = useState(300 * 1048576)
  const [kids, setKids] = useState([])
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [consent, setConsent] = useState(false)
  const [pct, setPct] = useState(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const input = useRef(null)
  const student = role === 'student'

  const load = useCallback(() => {
    api.get('/story-videos/mine')
      .then(r => { setMine(r.data?.videos || []); if (r.data?.limit) setLimit(r.data.limit); if (r.data?.maxBytes) setMaxBytes(r.data.maxBytes) })
      .catch(() => setMine([]))
    if (!student) api.get('/story-videos/children').then(r => setKids(r.data?.videos || [])).catch(() => setKids([]))
  }, [student])
  useEffect(() => { load() }, [load])

  const pick = f => {
    setError('')
    if (!f) { setFile(null); return }
    if (!ACCEPT.split(',').includes(f.type)) { setFile(null); setError('Send the video as an MP4, MOV or WebM file.'); return }
    if (f.size > maxBytes) { setFile(null); setError('This video is too large. The limit is ' + mb(maxBytes) + ', which is about three minutes from a phone.'); return }
    setFile(f)
  }

  const send = async () => {
    if (!file) { setError('Choose your video first.'); return }
    if (!consent) { setError('Tick the box to say Smartious may share your video.'); return }
    setError(''); setPct(0)
    try {
      const pre = await api.post('/story-videos/presign', { fileName: file.name, mimeType: file.type, fileSize: file.size })
      await put(pre.data.uploadUrl, file, setPct)
      const r = await api.post('/story-videos', { key: pre.data.key, filename: file.name, mimeType: file.type, sizeBytes: file.size, title, note, consent: true })
      toast?.ok?.(r.data?.message || 'Your video has been sent.')
      setFile(null); setTitle(''); setNote(''); setConsent(false)
      if (input.current) input.current.value = ''
      load()
    } catch (e) { setError(errOf(e, 'Could not send your video.')) } finally { setPct(null) }
  }

  const watch = async v => {
    try { const r = await api.get('/story-videos/' + v._id + '/watch'); window.open(r.data.url, '_blank', 'noopener') }
    catch (e) { toast?.error?.(errOf(e, 'Could not open the video.')) }
  }
  const withdraw = async v => {
    if (!window.confirm('Withdraw this video? It is deleted and the school can no longer use it.')) return
    setBusyId(v._id)
    try { const r = await api.delete('/story-videos/' + v._id); toast?.ok?.(r.data?.message || 'Withdrawn.'); load() }
    catch (e) { toast?.error?.(errOf(e, 'Could not withdraw the video.')) } finally { setBusyId(null) }
  }
  const giveConsent = async v => {
    if (!window.confirm('Consent to Smartious sharing this video of your child on its website and social media? You can ask the school to remove it at any time.')) return
    setBusyId(v._id)
    try { const r = await api.post('/story-videos/' + v._id + '/consent'); toast?.ok?.(r.data?.message || 'Consent recorded.'); load() }
    catch (e) { toast?.error?.(errOf(e, 'Could not record your consent.')) } finally { setBusyId(null) }
  }

  const card = { background: '#fff', border: '1px solid ' + LINE, borderRadius: 14, padding: '20px 22px' }
  const h2 = { fontFamily: SERIF, fontSize: 20, fontWeight: 600, color: INK, margin: '0 0 6px' }
  const label = { display: 'block', fontFamily: SANS, fontSize: 12.5, fontWeight: 700, color: '#374151', margin: '12px 0 4px' }
  const field = { width: '100%', boxSizing: 'border-box', fontFamily: SANS, fontSize: 14, color: INK, border: '1px solid #DDD6C8', borderRadius: 8, padding: '10px 12px', background: '#FDFAF4' }
  const btn = (primary, disabled) => ({ fontFamily: SANS, fontSize: 13.5, fontWeight: 700, borderRadius: 8, padding: '9px 16px', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? .6 : 1,
    border: primary ? 'none' : '1px solid ' + LINE, background: primary ? CRIMSON : '#fff', color: primary ? '#fff' : INK })
  const waiting = kids.filter(v => v.parentConsent === 'pending')
  const full = (mine || []).length >= limit
  const sending = pct !== null

  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 860, fontFamily: SANS }}>
      <div style={card}>
        <div style={{ fontSize: 11, letterSpacing: 2.5, fontWeight: 700, color: GOLD }}>SHARE YOUR STORY</div>
        <h1 style={{ fontFamily: SERIF, fontSize: 26, fontWeight: 600, color: INK, margin: '8px 0 8px', lineHeight: 1.25 }}>
          {student ? 'Tell us about your Smartious journey' : 'Tell us about your family\'s Smartious journey'}
        </h1>
        <p style={{ fontSize: 14.5, color: '#4B5563', lineHeight: 1.65, margin: 0 }}>
          A short video in your own words helps other families decide whether Smartious is right for them. You need only a phone and five minutes. Follow the steps below, then send the video from this page.
        </p>
      </div>

      {waiting.length > 0 && (
        <div style={{ ...card, borderLeft: '4px solid ' + GOLD }}>
          <h2 style={h2}>Your consent is needed</h2>
          <p style={{ fontSize: 14, color: '#4B5563', lineHeight: 1.6, margin: '0 0 10px' }}>Your child has sent a story video. We will not share it unless you agree. Please watch it first.</p>
          {waiting.map(v => (
            <div key={v._id} style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '10px 0', borderTop: '1px solid ' + LINE }}>
              <div style={{ fontSize: 14, color: INK }}><strong>{v.name}</strong>{v.title ? ' · ' + v.title : ''}<span style={{ color: MUTE }}> · sent {fmtDate(v.createdAt)}</span></div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={btn(false)} onClick={() => watch(v)}>Watch</button>
                <button style={btn(true, busyId === v._id)} disabled={busyId === v._id} onClick={() => giveConsent(v)}>I consent</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={card}>
        <h2 style={h2}>How to film your video</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 18, marginTop: 10 }}>
          {STEPS.map(([head, items], i) => (
            <div key={head}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <span style={{ width: 26, height: 26, borderRadius: 99, border: '1.5px solid ' + GOLD, color: '#8A6B12', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
                <span style={{ fontWeight: 700, fontSize: 14.5, color: INK }}>{head}</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: '#374151', lineHeight: 1.6 }}>
                {items.map(t => <li key={t} style={{ marginBottom: 6 }}>{t}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div style={card}>
        <h2 style={h2}>Send your video</h2>
        {full ? (
          <p style={{ fontSize: 14, color: '#4B5563', lineHeight: 1.6, margin: 0 }}>You have sent {limit} videos, which is the most we keep per person. Withdraw one below to send another.</p>
        ) : (
          <>
            <label style={label} htmlFor="sm-story-file">Your video (MP4 or MOV, up to {mb(maxBytes)})</label>
            <input id="sm-story-file" ref={input} type="file" accept={ACCEPT} disabled={sending} onChange={e => pick(e.target.files && e.target.files[0])} style={{ ...field, padding: 8 }} />
            {file && <div style={{ fontSize: 12.5, color: MUTE, marginTop: 4 }}>{file.name} · {mb(file.size)}</div>}

            <label style={label} htmlFor="sm-story-title">A title for your story (optional)</label>
            <input id="sm-story-title" value={title} maxLength={120} disabled={sending} onChange={e => setTitle(e.target.value)} placeholder="For example: From struggling with maths to an A" style={field} />

            <label style={label} htmlFor="sm-story-note">Anything we should know (optional)</label>
            <textarea id="sm-story-note" value={note} rows={2} maxLength={600} disabled={sending} onChange={e => setNote(e.target.value)} style={{ ...field, resize: 'vertical' }} />

            <label style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 13.5, color: '#374151', lineHeight: 1.55, margin: '14px 0 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={consent} disabled={sending} onChange={e => setConsent(e.target.checked)} style={{ marginTop: 3 }} />
              <span>
                I agree that Smartious may share this video on its website and social media. I can withdraw it from this page at any time.
                {student && ' I understand a parent or guardian must also consent before it is shared.'}
              </span>
            </label>

            {error && <div role="alert" style={{ fontSize: 13.5, color: '#991B1B', marginTop: 10 }}>{error}</div>}
            {sending && (
              <div style={{ marginTop: 12 }}>
                <div style={{ height: 8, background: '#F1ECE1', borderRadius: 99 }}><div style={{ width: pct + '%', height: 8, background: GOLD, borderRadius: 99, transition: 'width .2s' }} /></div>
                <div style={{ fontSize: 12.5, color: MUTE, marginTop: 4 }}>Sending {pct}%. Keep this page open.</div>
              </div>
            )}
            <div style={{ marginTop: 14 }}>
              <button style={btn(true, sending)} disabled={sending} onClick={send}>{sending ? 'Sending...' : 'Send my video'}</button>
            </div>
          </>
        )}
      </div>

      <div style={card}>
        <h2 style={h2}>Videos you have sent</h2>
        {mine === null ? <div style={{ fontSize: 14, color: MUTE }}>Loading...</div>
          : mine.length === 0 ? <div style={{ fontSize: 14, color: MUTE }}>You have not sent a video yet.</div>
          : mine.map(v => (
            <div key={v._id} style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', padding: '12px 0', borderTop: '1px solid ' + LINE }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{v.title || v.filename || 'Story video'}</div>
                <div style={{ fontSize: 12.5, color: MUTE, margin: '2px 0 6px' }}>Sent {fmtDate(v.createdAt)} · {mb(v.sizeBytes || 0)}</div>
                <StatusPills v={v} />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={btn(false)} onClick={() => watch(v)}>Watch</button>
                <button style={btn(false, busyId === v._id)} disabled={busyId === v._id} onClick={() => withdraw(v)}>Withdraw</button>
              </div>
            </div>
          ))}
      </div>
    </div>
  )
}
