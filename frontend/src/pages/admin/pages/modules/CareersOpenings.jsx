/**
 * CareersOpenings — the "Job openings" tab of the Careers module: the
 * positions advertised on /careers (backend models/JobOpening.js).
 *
 * A list with each opening's state and how many people applied, and an
 * editor: title, which application form it uses, where and how the work is
 * done, the description in plain lists (one line each), a picture and a
 * closing date. Publishing puts it on /careers with its own page; closing
 * takes it down and keeps its applications.
 */
import { wordsForUpload } from '../../../../lib/errorWords.js'
import React, { useCallback, useEffect, useState } from 'react'
import { api, useAuth } from '../../../../context/ctx.jsx'
import { TOKENS } from '../shared/tokens.js'
import { POSITIONS, OPENING_STATUSES, OPENING_EMPLOYMENT, WORKPLACES, openingLocation, employmentLabel } from '../../../../data/careers.js'

const line = TOKENS.line || '#E8E2D6'
const inp = { padding: '9px 10px', borderRadius: 8, border: `1.5px solid ${line}`, fontSize: 13.5, fontFamily: 'inherit', background: '#fff', color: TOKENS.ink, width: '100%', boxSizing: 'border-box' }
const STATUS = Object.fromEntries(OPENING_STATUSES.map(s => [s.key, s]))
const fmtD = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const BLANK = { title: '', position: 'online_teacher', department: '', employment: 'full_time', workplace: 'remote', city: '', country: '', applicantCountries: '', pay: '',
  summary: '', description: '', responsibilities: '', requirements: '', niceToHave: '', offer: '', image: { key: '', alt: '' }, imageUrl: '', closingDate: '', status: 'draft' }
const toForm = (o) => ({ ...BLANK, ...o,
  applicantCountries: (o.applicantCountries || []).join(', '), closingDate: o.closingDate ? String(o.closingDate).slice(0, 10) : '',
  ...Object.fromEntries(['responsibilities', 'requirements', 'niceToHave', 'offer'].map(k => [k, (o[k] || []).join('\n')])),
  image: { key: o.image?.key || '', alt: o.image?.alt || '' } })

function L({ label, hint, children, wide }) {
  return <label style={{ display: 'block', gridColumn: wide ? '1 / -1' : undefined }}><span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: TOKENS.s700, marginBottom: 4 }}>{label}</span>{children}{hint && <span style={{ display: 'block', fontSize: 11.5, color: TOKENS.s500, marginTop: 3, lineHeight: 1.45 }}>{hint}</span>}</label>
}

export default function CareersOpenings({ toast, onShowApplications }) {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [edit, setEdit] = useState(null)        // the form, or null
  const [busy, setBusy] = useState(false)
  const [pct, setPct] = useState(null)

  const load = useCallback(() => {
    api.get('/careers/openings/all').then(r => setData(r.data.data)).catch(e => { setData({ items: [] }); toast?.error?.(e?.response?.data?.message || 'Could not load the openings.') })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load])

  const set = (k, v) => setEdit(p => ({ ...p, [k]: v }))
  const save = async (status) => {
    setBusy(true)
    try {
      const body = { ...edit, status: status || edit.status }
      const r = edit._id ? await api.patch('/careers/openings/' + edit._id, body) : await api.post('/careers/openings', body)
      const o = r.data.data.opening
      toast?.ok?.(o.status === 'open' ? 'Published. It is on the Careers page now.' : o.status === 'closed' ? 'Closed. It is no longer advertised.' : 'Draft saved.')
      setEdit(null); load()
    } catch (e) { toast?.error?.(e?.response?.data?.errors?.join(' ') || e?.response?.data?.message || 'Could not save.') }
    finally { setBusy(false) }
  }
  const remove = async (o) => {
    if (!window.confirm(`Delete "${o.title}"? This cannot be undone.`)) return
    try { await api.delete('/careers/openings/' + o._id); toast?.ok?.('Opening deleted.'); load() }
    catch (e) { toast?.error?.(e?.response?.data?.message || 'Could not delete.') }
  }
  const upload = async (file) => {
    if (!file) return
    setPct(0)
    try {
      const r = await api.post('/careers/openings/image', { fileName: file.name, mimeType: file.type, fileSize: file.size })
      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', r.data.data.uploadUrl); xhr.setRequestHeader('Content-Type', file.type)
        xhr.upload.onprogress = e => { if (e.total) setPct(Math.round(100 * e.loaded / e.total)) }
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(wordsForUpload(xhr.status))))
        xhr.onerror = () => reject(new Error('Upload failed. Check your connection.'))
        xhr.send(file)
      })
      setEdit(p => ({ ...p, image: { ...p.image, key: r.data.data.key }, imageUrl: r.data.data.url }))
    } catch (e) { toast?.error?.(e?.response?.data?.message || e.message || 'Upload failed.') }
    finally { setPct(null) }
  }

  if (edit) {
    const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }
    const area = (k, rows = 5) => <textarea style={{ ...inp, minHeight: rows * 22, resize: 'vertical' }} value={edit[k]} onChange={e => set(k, e.target.value)} />
    return (
      <div className="card" style={{ padding: 18, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ fontSize: 18, fontWeight: 800, flex: 1 }}>{edit._id ? 'Edit opening' : 'New opening'}</div>
          <button className="btn btn-s btn-sm" onClick={() => setEdit(null)}>Cancel</button>
        </div>
        <div style={grid}>
          <L label="Job title" wide><input style={inp} value={edit.title} onChange={e => set('title', e.target.value)} placeholder="e.g. IGCSE Chemistry Teacher (Online)" /></L>
          <L label="Application form" hint="Teaching forms ask for subjects and a demo lesson; the non-teaching form does not.">
            <select style={inp} value={edit.position} onChange={e => set('position', e.target.value)}>{POSITIONS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></L>
          <L label="Team or department"><input style={inp} value={edit.department} onChange={e => set('department', e.target.value)} placeholder="e.g. Sciences, Admissions, Marketing" /></L>
          <L label="Type"><select style={inp} value={edit.employment} onChange={e => set('employment', e.target.value)}>{OPENING_EMPLOYMENT.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></L>
          <L label="Where the work is done"><select style={inp} value={edit.workplace} onChange={e => set('workplace', e.target.value)}>{WORKPLACES.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></L>
          {edit.workplace !== 'remote' && <L label="City"><input style={inp} value={edit.city} onChange={e => set('city', e.target.value)} placeholder="e.g. Nairobi" /></L>}
          {edit.workplace !== 'remote' && <L label="Country"><input style={inp} value={edit.country} onChange={e => set('country', e.target.value)} placeholder="e.g. Kenya" /></L>}
          {edit.workplace !== 'onsite' && <L label="Countries applicants can work from" hint="Separate with commas. Search engines need at least one country to list a remote job."><input style={inp} value={edit.applicantCountries} onChange={e => set('applicantCountries', e.target.value)} placeholder="e.g. Kenya, South Africa, United Kingdom" /></L>}
          <L label="Pay (optional)" hint="Shown on the page only if you fill it in."><input style={inp} value={edit.pay} onChange={e => set('pay', e.target.value)} /></L>
          <L label="Closing date (optional)" hint="The opening comes off the website after this day. Empty: open until you close it."><input style={inp} type="date" value={edit.closingDate} onChange={e => set('closingDate', e.target.value)} /></L>
        </div>
        <L label="Summary" hint={`One or two sentences, shown on the listing and in search results. ${edit.summary.length} / 320`}><textarea style={{ ...inp, minHeight: 56 }} maxLength={320} value={edit.summary} onChange={e => set('summary', e.target.value)} /></L>
        <L label="About the role" hint="The job description. Leave an empty line between paragraphs.">{area('description', 7)}</L>
        <div style={grid}>
          <L label="What the person will do" hint="One per line.">{area('responsibilities')}</L>
          <L label="What we require" hint="One per line.">{area('requirements')}</L>
          <L label="Good to have (optional)" hint="One per line.">{area('niceToHave', 4)}</L>
          <L label="What we offer (optional)" hint="One per line.">{area('offer', 4)}</L>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {edit.imageUrl
            ? <img src={edit.imageUrl} alt="" style={{ width: 220, maxHeight: 220, objectFit: 'contain', background: '#0B0F18', borderRadius: 10 }} />
            : <div style={{ width: 220, height: 138, borderRadius: 10, background: '#F3EFE6', border: `1.5px dashed ${line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12.5, color: TOKENS.s500 }}>No picture yet</div>}
          <div style={{ flex: 1, minWidth: 240, display: 'grid', gap: 10 }}>
            <L label="Picture" hint="A clear picture or poster for this position: PNG, JPG or WebP, under 5 MB, at least 1200 pixels wide. The position's page shows it whole; the listing shows the top part, so keep the headline near the top.">
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={pct != null || data?.canUpload === false} onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} /></L>
            {pct != null && <div style={{ fontSize: 12.5, color: TOKENS.s600 }}>Uploading… {pct}%</div>}
            {data?.canUpload === false && <div style={{ fontSize: 12.5, color: TOKENS.accentAmber }}>Picture uploads need the R2 storage settings on the server (R2_PUBLIC_URL).</div>}
            <L label="Describe the picture" hint="For people who cannot see it, and for search engines."><input style={inp} value={edit.image.alt} onChange={e => set('image', { ...edit.image, alt: e.target.value })} /></L>
            {edit.image.key && <button className="btn btn-s btn-sm" style={{ justifySelf: 'start' }} onClick={() => setEdit(p => ({ ...p, image: { key: '', alt: '' }, imageUrl: '' }))}>Remove picture</button>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: `1px solid ${line}`, paddingTop: 14 }}>
          {edit.status !== 'open' && <button className="btn btn-s btn-sm" disabled={busy} onClick={() => save(edit.status === 'closed' ? 'closed' : 'draft')}>{edit.status === 'closed' ? 'Save (stay closed)' : 'Save draft'}</button>}
          <button className="btn btn-p btn-sm" disabled={busy} onClick={() => save('open')}>{edit.status === 'open' ? 'Save changes' : 'Publish on the Careers page'}</button>
          {edit.status === 'open' && <button className="btn btn-s btn-sm" disabled={busy} onClick={() => save('closed')}>Close this opening</button>}
        </div>
      </div>
    )
  }

  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13, color: TOKENS.s600, flex: 1, minWidth: 240 }}>
          Positions advertised on the Careers page. Each open position has its own page that search engines can list.
          {data && !data.canRebuild && <span> New pages reach search engines after the next website deploy.</span>}
        </div>
        <button className="btn btn-p btn-sm" onClick={() => setEdit({ ...BLANK })}>New opening</button>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="tbl" style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead><tr>{['Position', 'Where and type', 'State', 'Closes', 'Applications', ''].map(h => <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontSize: 11 }}>{h}</th>)}</tr></thead>
          <tbody>
            {data && !data.items.length && <tr><td colSpan={6} style={{ padding: 30, textAlign: 'center', color: TOKENS.s500, fontSize: 13 }}>No openings yet. Add the first one with "New opening".</td></tr>}
            {(data?.items || []).map(o => (
              <tr key={o._id} style={{ borderTop: `1px solid ${line}` }}>
                <td style={td}><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {o.imageUrl ? <img src={o.imageUrl} alt="" style={{ width: 54, height: 38, objectFit: 'cover', borderRadius: 6 }} /> : <div style={{ width: 54, height: 38, borderRadius: 6, background: '#F3EFE6' }} />}
                  <div><div style={{ fontWeight: 700, color: TOKENS.ink }}>{o.title}</div>
                    {o.live && <a href={'/careers/' + o.slug} target="_blank" rel="noopener noreferrer" style={{ fontSize: 11.5 }}>/careers/{o.slug}</a>}</div>
                </div></td>
                <td style={td}>{openingLocation(o)}<div style={{ fontSize: 11.5, color: TOKENS.s500 }}>{employmentLabel(o.employment)}</div></td>
                <td style={td}><span style={{ padding: '3px 10px', borderRadius: 99, background: STATUS[o.status]?.bg, color: STATUS[o.status]?.color, fontSize: 11, fontWeight: 800 }}>{o.status === 'open' && !o.live ? 'Closing date passed' : STATUS[o.status]?.label}</span></td>
                <td style={td}>{fmtD(o.closingDate) || 'Until closed'}</td>
                <td style={td}><button className="btn btn-s btn-sm" onClick={() => onShowApplications?.(o._id)}>{o.applications} application{o.applications === 1 ? '' : 's'}</button></td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>
                  <button className="btn btn-s btn-sm" onClick={() => setEdit(toForm(o))}>Edit</button>{' '}
                  {user?.role === 'admin' && !o.applications && <button className="btn btn-s btn-sm" onClick={() => remove(o)}>Delete</button>}
                </td>
              </tr>
            ))}
            {data && (
              <tr style={{ borderTop: `1px solid ${line}`, background: '#FBFAF5' }}>
                <td style={td} colSpan={4}><b>Future consideration</b><div style={{ fontSize: 11.5, color: TOKENS.s500 }}>Applications that are not for an advertised position.</div></td>
                <td style={td} colSpan={2}><button className="btn btn-s btn-sm" onClick={() => onShowApplications?.('none')}>{data.futureConsideration || 0} application{data.futureConsideration === 1 ? '' : 's'}</button></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
const td = { padding: '10px 12px', fontSize: 12.5, color: TOKENS.s700, verticalAlign: 'middle' }
