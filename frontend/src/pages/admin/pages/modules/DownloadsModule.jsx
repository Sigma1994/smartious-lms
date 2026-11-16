/**
 * DownloadsModule.jsx — who downloaded which brochure from the website.
 * Backend: routes/downloads.js (GET /downloads, GET /downloads/export.csv).
 *
 * Every row is an address that typed the code we emailed to it, so the
 * address is known to be real. "Agreed to marketing" means the visitor
 * ticked the box on the download form: those families are also on the
 * Leads page and can be included in campaigns. The others downloaded
 * without agreeing and must not be sent marketing email.
 */
import React, { useCallback, useEffect, useState } from 'react'
import { api } from '../../../../context/ctx.jsx'
import { TOKENS } from '../shared/tokens.js'
import { DOSSpinner, PSection } from '../shared/ui.jsx'

const box = { background: '#fff', border: `1px solid ${TOKENS.line}`, borderRadius: 12, padding: '14px 16px' }
const inp = { border: `1px solid ${TOKENS.line}`, borderRadius: 8, padding: '8px 10px', fontSize: 13, fontFamily: 'inherit', background: '#fff' }
const btn = (small) => ({ border: `1px solid ${TOKENS.line}`, background: '#fff', color: TOKENS.s900, borderRadius: 8, padding: small ? '5px 10px' : '8px 14px', fontSize: small ? 12 : 13, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' })
const fmt = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }) : ''
const pill = (yes) => ({ display: 'inline-block', padding: '2px 9px', borderRadius: 999, fontSize: 11.5, fontWeight: 700, color: yes ? '#1C6B3A' : '#7A7A7A', background: yes ? '#E5F5EA' : '#F1F1F1' })

export default function DownloadsModule({ toast }) {
  const [f, setF] = useState({ consent: 'all', doc: 'all', q: '' })
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const set = (k, v) => { setF(p => ({ ...p, [k]: v })); setPage(1) }

  const load = useCallback(() => {
    api.get('/downloads', { params: { ...f, page } })
      .then(r => setData(r.data?.data || null))
      .catch(e => { toast?.error?.(e?.response?.data?.message || 'Could not load downloads.'); setData({ items: [], counts: {}, docs: [], pages: 1, total: 0 }) })
  }, [f, page, toast])
  useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t) }, [load, f.q])

  const exportCsv = async () => {
    try {
      const r = await api.get('/downloads/export.csv', { params: f, responseType: 'blob' })
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.data], { type: 'text/csv' })); a.download = 'smartious-document-downloads.csv'; a.click()
    } catch { toast?.error?.('Could not export.') }
  }

  const c = data?.counts || {}
  return (
    <div>
      <PSection tag="Marketing" title="Document" em="Downloads"
        sub="Everyone who downloaded a brochure from the website, with an email address they confirmed by code. Families who agreed to marketing are also on the Leads page and can be emailed in campaigns. The rest must not be sent marketing email." />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 12 }}>
        {[['all', 'All downloads', c.all, TOKENS.s900], ['yes', 'Agreed to marketing', c.consent, '#1C6B3A'], ['no', 'Did not agree', c.noConsent, '#7A7A7A']].map(([k, label, n, col]) => (
          <button key={k} type="button" onClick={() => set('consent', k)}
            style={{ ...box, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', borderColor: f.consent === k ? col : TOKENS.line, boxShadow: f.consent === k ? `inset 0 0 0 1px ${col}` : 'none' }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: col }}>{n ?? ''}</div>
            <div style={{ fontSize: 12.5, color: TOKENS.s500, marginTop: 2 }}>{label}</div>
          </button>
        ))}
      </div>

      <div style={{ ...box, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <select style={inp} value={f.doc} onChange={e => set('doc', e.target.value)} aria-label="Document">
          <option value="all">All documents</option>
          {(data?.docs || []).map(d => <option key={d.key} value={d.key}>{d.title}</option>)}
        </select>
        <input style={{ ...inp, flex: '1 1 200px' }} placeholder="Search name or email" value={f.q} onChange={e => set('q', e.target.value)} />
        <button type="button" onClick={exportCsv} style={btn(false)}>Export CSV</button>
      </div>

      <div style={box}>
        {!data ? <DOSSpinner /> : !data.items.length ? <p style={{ color: TOKENS.s500, fontSize: 13.5, margin: 0 }}>No downloads match these filters yet.</p> : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: TOKENS.s500, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '.06em' }}>
                    <th style={{ padding: 6 }}>Name</th><th style={{ padding: 6 }}>Email</th><th style={{ padding: 6 }}>Phone</th>
                    <th style={{ padding: 6 }}>Documents</th><th style={{ padding: 6 }}>Marketing</th><th style={{ padding: 6 }}>Last download</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map(r => (
                    <tr key={r.id} style={{ borderTop: `1px solid ${TOKENS.line}` }}>
                      <td style={{ padding: '8px 6px', fontWeight: 700 }}>{r.name}</td>
                      <td style={{ padding: '8px 6px' }}><a href={'mailto:' + r.email} style={{ color: TOKENS.crimson }}>{r.email}</a></td>
                      <td style={{ padding: '8px 6px' }}>{r.phone}</td>
                      <td style={{ padding: '8px 6px' }}>{r.docs.join(', ')}{r.count > r.docs.length ? ` (${r.count} downloads)` : ''}</td>
                      <td style={{ padding: '8px 6px' }}><span style={pill(r.consent)}>{r.consent ? 'Agreed' : 'Did not agree'}</span></td>
                      <td style={{ padding: '8px 6px', whiteSpace: 'nowrap' }}>{fmt(r.lastDownloadAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.pages > 1 && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end', marginTop: 12, fontSize: 12.5, color: TOKENS.s500 }}>
                <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)} style={btn(true)}>Previous</button>
                Page {data.page} of {data.pages}
                <button type="button" disabled={page >= data.pages} onClick={() => setPage(p => p + 1)} style={btn(true)}>Next</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
