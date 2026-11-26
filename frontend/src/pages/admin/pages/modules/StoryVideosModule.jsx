/**
 * StoryVideosModule — story videos sent by parents and students. A video
 * can be approved for sharing only when the sender agreed and, for a
 * student, a parent or guardian has consented.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { api } from '../../../../context/ctx.jsx'
import { TOKENS } from '../shared/tokens.js'
import { PSection } from '../shared/ui.jsx'

const fmt = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const mb = n => ((n || 0) / 1048576).toFixed(0) + ' MB'
const pill = (bg, fg, bd) => ({ display: 'inline-block', padding: '3px 10px', background: bg, color: fg, border: '1px solid ' + bd, borderRadius: 99, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' })
const errOf = (e, f) => e?.response?.data?.message || f

export default function StoryVideosModule({ toast }) {
  const [data, setData] = useState(null)
  const [filter, setFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => {
    api.get('/story-videos').then(r => setData(r.data)).catch(() => { setData({ videos: [], summary: {} }); toast?.error?.('Could not load the videos.') })
  }, [toast])
  useEffect(() => { load() }, [load])

  const patch = async (v, body, done) => {
    setBusyId(v._id)
    try { await api.patch('/story-videos/' + v._id, body); toast?.ok?.(done); load() }
    catch (e) { toast?.error?.(errOf(e, 'Could not update the video.')) } finally { setBusyId(null) }
  }
  const watch = async v => {
    try { const r = await api.get('/story-videos/' + v._id + '/watch'); window.open(r.data.url, '_blank', 'noopener') }
    catch (e) { toast?.error?.(errOf(e, 'Could not open the video.')) }
  }
  const recordConsent = v => {
    const how = window.prompt('How did the parent or guardian of ' + v.name + ' give consent? For example: phone call with the mother on 26 November, or signed form on file.')
    if (how && how.trim()) patch(v, { parentConsentHow: how.trim() }, 'Parent consent recorded.')
  }

  const s = data?.summary || {}
  const rows = (data?.videos || []).filter(v => filter === 'all' ? true : filter === 'awaiting' ? v.parentConsent === 'pending' : v.status === filter)
  const card = { background: '#fff', border: '1px solid ' + TOKENS.s200, borderRadius: 12, padding: '16px 18px' }
  const stat = (label, n) => (
    <div style={card}><div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: TOKENS.s500 }}>{label}</div><div style={{ fontSize: 28, fontWeight: 700, color: TOKENS.s900 }}>{n || 0}</div></div>
  )

  return (
    <>
      <PSection tag="Feedback" title="Story" em="Videos"
        sub="Videos parents and students sent from Share your story in their portals" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 16 }}>
        {stat('VIDEOS', s.total)}{stat('NEW', s.new)}{stat('APPROVED TO SHARE', s.approved)}{stat('AWAITING PARENT CONSENT', s.awaitingParent)}
      </div>

      <div style={{ ...card, marginBottom: 12, fontSize: 13, color: TOKENS.s600, lineHeight: 1.6 }}>
        Download a video only once it is approved. A student's video cannot be approved until a parent or guardian has consented, in their portal or recorded here. If a family withdraws a video it is deleted, so remove any copy already posted.
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {[['all', 'All'], ['new', 'New'], ['awaiting', 'Awaiting parent consent'], ['approved', 'Approved'], ['declined', 'Not used']].map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)} className={'btn btn-sm ' + (filter === k ? 'btn-p' : 'btn-g')}>{label}</button>
        ))}
      </div>

      {data === null ? <div style={{ ...card, color: TOKENS.s500 }}>Loading videos...</div>
        : rows.length === 0 ? <div style={{ ...card, color: TOKENS.s500 }}>No videos here yet.</div>
        : rows.map(v => (
          <div key={v._id} style={{ ...card, marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <div>
                <span style={{ fontWeight: 700, color: TOKENS.s900, fontSize: 15 }}>{v.name || 'Unnamed'}</span>
                <span style={{ marginLeft: 6, fontSize: 12.5, color: TOKENS.s500, textTransform: 'capitalize' }}>{v.role} · {fmt(v.createdAt)} · {mb(v.sizeBytes)}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {v.status === 'new' && <span style={pill('#FEF3C7', '#92400E', '#FDE68A')}>New</span>}
                {v.status === 'approved' && <span style={pill('#ECFDF5', '#065F46', '#A7F3D0')}>Approved to share</span>}
                {v.status === 'declined' && <span style={pill('#F3F4F6', '#6B7280', '#E5E7EB')}>Not used</span>}
                {v.parentConsent === 'pending' && <span style={pill('#FEF2F2', '#991B1B', '#FECACA')}>Awaiting parent consent</span>}
                {v.parentConsent === 'given' && <span style={pill('#ECFDF5', '#065F46', '#A7F3D0')} title={(v.parentConsentByName || '') + ' · ' + (v.parentConsentHow || '') + ' · ' + fmt(v.parentConsentAt)}>Parent consented</span>}
              </div>
            </div>
            {v.title && <div style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: TOKENS.s800 }}>{v.title}</div>}
            {v.note && <p style={{ margin: '6px 0 0', fontSize: 13.5, color: TOKENS.s700, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{v.note}</p>}
            {v.parentConsent === 'given' && <div style={{ fontSize: 12, color: TOKENS.s500, marginTop: 6 }}>Parent consent: {v.parentConsentByName}{v.parentConsentHow && v.parentConsentHow !== 'portal' ? ' · ' + v.parentConsentHow : ' · in the parent portal'} · {fmt(v.parentConsentAt)}</div>}
            <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-sm btn-g" onClick={() => watch(v)}>Watch or download</button>
              {v.parentConsent === 'pending' && <button className="btn btn-sm btn-g" disabled={busyId === v._id} onClick={() => recordConsent(v)}>Record parent consent</button>}
              {v.status !== 'approved' && <button className="btn btn-sm btn-p" disabled={busyId === v._id || v.parentConsent === 'pending'} title={v.parentConsent === 'pending' ? 'A parent or guardian must consent first' : ''} onClick={() => patch(v, { status: 'approved' }, 'Approved to share.')}>Approve to share</button>}
              {v.status !== 'declined' && <button className="btn btn-sm btn-g" disabled={busyId === v._id} onClick={() => patch(v, { status: 'declined' }, 'Marked as not used.')}>Do not use</button>}
              {v.status !== 'new' && <button className="btn btn-sm btn-g" disabled={busyId === v._id} onClick={() => patch(v, { status: 'new' }, 'Moved back to new.')}>Back to new</button>}
            </div>
          </div>
        ))}
    </>
  )
}
