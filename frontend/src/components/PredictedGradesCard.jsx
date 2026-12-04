/**
 * PredictedGradesCard.jsx — a student's predicted grades and integrity
 * score (GET /api/predicted/…), with the printable Statement.
 *
 *   <PredictedGradesCard base="/predicted/mine" />               the student
 *   <PredictedGradesCard base={`/predicted/student/${id}`} />    staff and parents
 *
 * Cream, crimson and gold; Source Serif 4 for headings, DM Sans for the rest.
 */
import React, { useEffect, useState } from 'react'
import { api } from '../context/ctx.jsx'

const C = { cream: '#FBF7EF', paper: '#fff', ink: '#241A14', mute: '#7A6F5E', line: '#E6DAC2', track: '#F1EADB', crimson: '#7D1025', gold: '#C9A030', band: '#DDBF6E' }
const serif = "'Source Serif 4', Georgia, serif", sans = "'DM Sans', system-ui, sans-serif"
const caps = { fontFamily: sans, fontSize: 10.5, fontWeight: 800, letterSpacing: '.14em', textTransform: 'uppercase', color: C.gold }

export function IntegrityRing({ score, size = 112 }) {
  const r = size / 2 - size * 0.07, c = 2 * Math.PI * r, sw = size * 0.06
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }} role="img" aria-label={`Integrity score ${score} percent`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.track} strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.gold} strokeWidth={sw} strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontFamily: serif, fontWeight: 700, color: C.crimson, fontSize: size * 0.34, lineHeight: 1 }}>
        <span>{score}<span style={{ fontSize: '52%', verticalAlign: 'top', fontWeight: 600 }}>%</span></span>
      </div>
    </div>
  )
}

export default function PredictedGradesCard({ base, toast, compact = false }) {
  const [d, setD] = useState(undefined)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    setD(undefined)
    api.get(base).then(r => { if (live) setD(r.data?.data || null) }).catch(() => { if (live) setD(null) })
    return () => { live = false }
  }, [base])

  const openPdf = async (download) => {
    setBusy(true)
    try {
      const r = await api.get(base + '/pdf', { responseType: 'blob', params: download ? { download: 1 } : {} })
      const url = URL.createObjectURL(new Blob([r.data], { type: 'application/pdf' }))
      const a = document.createElement('a')
      a.href = url
      if (download) a.download = `Predicted-Grades-${(d?.student?.admissionNo || d?.student?.name || 'student').replace(/[^A-Za-z0-9-]/g, '-')}.pdf`
      else { a.target = '_blank'; a.rel = 'noreferrer' }
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch { (toast?.error || toast?.err || (() => {}))('Could not open the statement.') }
    finally { setBusy(false) }
  }

  if (d === undefined) return <div style={{ ...shell, color: C.mute, fontFamily: sans, fontSize: 14 }}>Working out predicted grades…</div>
  if (!d) return null
  const p = d.prediction || {}, rows = p.subjects || [], ready = rows.filter(r => r.ready)
  const btn = (primary) => ({ fontFamily: sans, fontWeight: 700, fontSize: 13, borderRadius: 99, padding: '9px 16px', cursor: 'pointer', border: `1px solid ${primary ? C.crimson : C.line}`, background: '#fff', color: primary ? C.crimson : C.ink })

  return (
    <section style={shell} aria-label="Predicted grades">
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={caps}>Statement of</div>
          <h2 style={{ fontFamily: serif, fontWeight: 700, fontSize: 28, color: C.crimson, margin: '2px 0 0', lineHeight: 1.1 }}>Predicted Grades</h2>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => openPdf(false)} disabled={busy} style={btn(false)}>View statement</button>
          <button type="button" onClick={() => openPdf(true)} disabled={busy} style={btn(true)}>{busy ? 'Preparing…' : 'Download PDF'}</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginBottom: 16 }}>
        <div style={card}>
          <div style={caps}>Overall prediction</div>
          {p.overallGrade ? (
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 6 }}>
              <div style={{ fontFamily: serif, fontWeight: 700, color: C.crimson, fontSize: String(p.overallGrade).length > 2 ? 30 : 60, lineHeight: 1 }}>{p.overallGrade}</div>
              <div style={{ borderLeft: `1px solid ${C.line}`, paddingLeft: 16 }}>
                <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 18, color: C.ink }}>{p.overall}% predicted average</div>
                <div style={{ fontFamily: sans, fontSize: 13, color: C.mute, marginTop: 3 }}>Across {ready.length} subject{ready.length === 1 ? '' : 's'}, on the {p.scale} scale.</div>
              </div>
            </div>
          ) : <p style={{ fontFamily: serif, fontStyle: 'italic', color: C.mute, margin: '10px 0 0' }}>There is not enough assessed work on record yet to predict a grade.</p>}
        </div>
        {d.integrity && (
          <div style={{ ...card, display: 'flex', gap: 16, alignItems: 'center' }}>
            <IntegrityRing score={d.integrity.score} />
            <div>
              <div style={caps}>Integrity score</div>
              <div style={{ fontFamily: sans, fontSize: 13, color: C.mute, marginTop: 5, lineHeight: 1.5 }}>How honestly and independently this student works in online assessments.</div>
            </div>
          </div>
        )}
      </div>

      {!compact && rows.length > 0 && (
        <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 560 }}>
            <thead>
              <tr>{['Subject', 'Predicted', 'Likely range', 'Predicted mark', 'Confidence', 'Trend'].map(h => <th key={h} style={{ ...caps, color: C.mute, fontSize: 9.5, textAlign: 'left', padding: '12px 14px', borderBottom: `1.5px solid ${C.gold}` }}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.subject} style={{ borderBottom: `1px solid ${C.line}` }}>
                  <td style={{ padding: '12px 14px', fontFamily: serif, fontWeight: 600, fontSize: 15.5, color: r.ready ? C.ink : C.mute }}>{r.subject}</td>
                  {r.ready ? <>
                    <td style={{ padding: '12px 14px' }}><span style={{ display: 'inline-block', minWidth: 30, textAlign: 'center', border: `1.5px solid ${C.gold}`, borderRadius: 99, padding: '3px 10px', fontFamily: serif, fontWeight: 700, fontSize: 16, color: C.crimson }}>{r.grade}</span></td>
                    <td style={{ padding: '12px 14px', fontFamily: sans, fontWeight: 500, fontSize: 13.5, color: C.ink, whiteSpace: 'nowrap' }}>{r.lowGrade === r.highGrade ? r.lowGrade : `${r.lowGrade} to ${r.highGrade}`}</td>
                    <td style={{ padding: '12px 14px', minWidth: 150 }}>
                      <div style={{ position: 'relative', height: 6, borderRadius: 3, background: C.track }} title={`${r.estimate}% (likely ${r.low}% to ${r.high}%)`}>
                        <div style={{ position: 'absolute', left: `${r.low}%`, width: `${Math.max(3, r.high - r.low)}%`, top: 0, bottom: 0, borderRadius: 3, background: C.band }} />
                        <div style={{ position: 'absolute', left: `calc(${r.estimate}% - 6px)`, top: -3, width: 8, height: 8, borderRadius: '50%', background: '#fff', border: `2px solid ${C.crimson}` }} />
                      </div>
                      <div style={{ fontFamily: sans, fontWeight: 700, fontSize: 11, color: C.crimson, marginTop: 5 }}>{r.estimate}%</div>
                    </td>
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      {[0, 1, 2].map(i => <span key={i} style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', marginRight: 4, background: i < (r.confidence === 'High' ? 3 : r.confidence === 'Medium' ? 2 : 1) ? C.gold : 'transparent', border: `1px solid ${C.gold}` }} />)}
                      <span style={{ fontFamily: sans, fontSize: 12, color: C.mute, marginLeft: 4 }}>{r.confidence}</span>
                    </td>
                    <td style={{ padding: '12px 14px', fontFamily: sans, fontSize: 12.5, color: C.mute, whiteSpace: 'nowrap' }}>{r.trend === 'rising' ? '▲ Rising' : r.trend === 'falling' ? '▼ Falling' : '— Steady'}</td>
                  </> : <td colSpan={5} style={{ padding: '12px 14px', fontFamily: serif, fontStyle: 'italic', fontSize: 13.5, color: C.mute }}>{r.reason || 'Awaiting assessed work'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ fontFamily: sans, fontSize: 12, color: C.mute, margin: '12px 0 0', lineHeight: 1.6 }}>
        Worked out from the marks on record: mock exams 40%, tests and term exams 20%, earlier reports 20%, the direction of recent marks 10%, homework and attendance 10%. A prediction is an estimate, not a result, and it changes as new work is marked.
      </p>
    </section>
  )
}

const shell = { background: C.cream, border: `1px solid ${C.gold}`, borderRadius: 16, padding: '22px 22px 18px', margin: '0 0 22px', boxShadow: `inset 0 0 0 4px ${C.cream}, inset 0 0 0 5px #E9D7A3` }
const card = { background: C.paper, border: `1px solid ${C.line}`, borderRadius: 12, padding: '16px 18px' }
