/**
 * SchoolReviewsModule — ratings parents and students give from the portal's
 * "How are we doing?" box. A rating can be approved for the website only
 * when the person allowed it.
 */
import React, { useState, useEffect, useCallback } from 'react'
import { api } from '../../../../context/ctx.jsx'
import { TOKENS } from '../shared/tokens.js'
import { PSection } from '../shared/ui.jsx'

const fmt = d => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n)
const pill = (bg, fg, bd) => ({ display: 'inline-block', padding: '3px 10px', background: bg, color: fg, border: '1px solid ' + bd, borderRadius: 99, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' })

export default function SchoolReviewsModule({ toast }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    api.get('/school-reviews')
      .then(r => setData(r.data))
      .catch(() => toast?.error?.('Could not load the ratings.'))
      .finally(() => setLoading(false))
  }, [toast])
  useEffect(() => { load() }, [load])

  const decide = async (r, status) => {
    setBusyId(r._id)
    try {
      await api.patch('/school-reviews/' + r._id, { status })
      toast?.ok?.(status === 'approved' ? 'Approved for the website.' : status === 'hidden' ? 'Hidden.' : 'Moved back to new.')
      load()
    } catch (e) {
      toast?.error?.(e?.response?.data?.message || 'Could not update the rating.')
    } finally { setBusyId(null) }
  }

  const s = data?.summary || { count: 0, average: 0, byStars: [], googleOpened: 0 }
  const rows = (data?.reviews || []).filter(r =>
    filter === 'all' ? true : filter === 'publishable' ? r.allowPublish : filter === 'low' ? r.stars <= 3 : r.status === filter)
  const card = { background: '#fff', border: '1px solid ' + TOKENS.s200, borderRadius: 12, padding: '16px 18px' }

  return (
    <>
      <PSection tag="Feedback" title="School" em="Ratings"
        sub="Ratings from the How are we doing box in the parent and student portals" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 16 }}>
        <div style={card}><div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: TOKENS.s500 }}>AVERAGE</div><div style={{ fontSize: 28, fontWeight: 700, color: TOKENS.s900 }}>{s.count ? s.average.toFixed(1) : '0.0'}<span style={{ fontSize: 14, color: TOKENS.s500 }}> / 5</span></div></div>
        <div style={card}><div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: TOKENS.s500 }}>RATINGS</div><div style={{ fontSize: 28, fontWeight: 700, color: TOKENS.s900 }}>{s.count}</div></div>
        <div style={card}><div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: TOKENS.s500 }}>OPENED GOOGLE REVIEW</div><div style={{ fontSize: 28, fontWeight: 700, color: TOKENS.s900 }}>{s.googleOpened}</div><div style={{ fontSize: 11.5, color: TOKENS.s500 }}>people who clicked through</div></div>
        <div style={card}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: TOKENS.s500, marginBottom: 4 }}>BY STARS</div>
          {[5, 4, 3, 2, 1].map(n => {
            const c = (s.byStars.find(b => b.stars === n) || {}).count || 0
            return (
              <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: TOKENS.s600 }}>
                <span style={{ width: 10 }}>{n}</span>
                <div style={{ flex: 1, height: 6, background: TOKENS.s100, borderRadius: 99 }}><div style={{ width: (s.count ? (c / s.count) * 100 : 0) + '%', height: 6, background: TOKENS.gold, borderRadius: 99 }} /></div>
                <span style={{ width: 22, textAlign: 'right' }}>{c}</span>
              </div>
            )
          })}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        {[['all', 'All'], ['new', 'New'], ['low', '3 stars or fewer'], ['publishable', 'May be published'], ['approved', 'Approved for website'], ['hidden', 'Hidden']].map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)} className={'btn btn-sm ' + (filter === k ? 'btn-p' : 'btn-g')}>{label}</button>
        ))}
      </div>

      {loading ? <div style={{ ...card, color: TOKENS.s500 }}>Loading ratings...</div>
        : rows.length === 0 ? <div style={{ ...card, color: TOKENS.s500 }}>No ratings here yet. Parents and students are asked from time to time once their account is a month old.</div>
        : rows.map(r => (
          <div key={r._id} style={{ ...card, marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <div>
                <span style={{ color: TOKENS.gold, fontSize: 17, letterSpacing: 1 }} aria-label={r.stars + ' out of 5'}>{stars(r.stars)}</span>
                <span style={{ marginLeft: 10, fontWeight: 700, color: TOKENS.s900 }}>{r.name || 'Unnamed'}</span>
                <span style={{ marginLeft: 6, fontSize: 12.5, color: TOKENS.s500, textTransform: 'capitalize' }}>{r.role} · {fmt(r.createdAt)}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {r.allowPublish
                  ? <span style={pill('#ECFDF5', '#065F46', '#A7F3D0')} title={'Would appear as: ' + r.publicName}>May be published</span>
                  : <span style={pill('#F3F4F6', '#6B7280', '#E5E7EB')}>Private</span>}
                {r.status === 'approved' && <span style={pill('#FEF3C7', '#92400E', '#FDE68A')}>Approved for website</span>}
                {r.status === 'hidden' && <span style={pill('#F3F4F6', '#6B7280', '#E5E7EB')}>Hidden</span>}
              </div>
            </div>
            {r.comment && <p style={{ margin: '10px 0 0', fontSize: 14, color: TOKENS.s700, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{r.comment}</p>}
            {r.allowPublish && <div style={{ fontSize: 12, color: TOKENS.s500, marginTop: 8 }}>Would appear as: {r.publicName}</div>}
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              {r.allowPublish && r.status !== 'approved' && <button className="btn btn-sm btn-p" disabled={busyId === r._id} onClick={() => decide(r, 'approved')}>Approve for website</button>}
              {r.status !== 'hidden' && <button className="btn btn-sm btn-g" disabled={busyId === r._id} onClick={() => decide(r, 'hidden')}>Hide</button>}
              {r.status !== 'new' && <button className="btn btn-sm btn-g" disabled={busyId === r._id} onClick={() => decide(r, 'new')}>Back to new</button>}
            </div>
          </div>
        ))}
    </>
  )
}
