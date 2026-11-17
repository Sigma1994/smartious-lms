/**
 * IbModule — IB Projects for the IB coordinator (the Dean) and the Admin;
 * QA sees the Overview and Projects tabs read only (backend routes/ib.js).
 *
 *   Overview   one row per student, every project as a coloured chip
 *   Projects   every project, opened in the shared IbWorkspace
 *   Assign     give a template to students, with supervisor and deadlines
 *   Templates  the school's templates: weighting, word limit, criteria, milestones
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { api, useAuth } from '../../../../context/ctx.jsx'
import { TOKENS } from '../shared/tokens.js'
import { PSection } from '../shared/ui.jsx'
import IbWorkspace, { Pill } from '../../../../components/ib/IbWorkspace.jsx'
import { PROGRAMMES, KINDS, PROJECT_STATUSES, LEVELS, MARKED_BY, labelOf, fmtDate } from '../../../../data/ib.js'

const line = TOKENS.line || '#E8E2D6'
const inp = { padding: '9px 10px', borderRadius: 8, border: `1.5px solid ${line}`, fontSize: 13.5, fontFamily: 'inherit', background: '#fff', color: TOKENS.ink, width: '100%', boxSizing: 'border-box' }
const PS = Object.fromEntries(PROJECT_STATUSES.map(s => [s.key, s]))
const errOf = (e, fb) => e?.response?.data?.errors?.join(' ') || e?.response?.data?.message || fb
const chip = (on) => ({ padding: '8px 16px', borderRadius: 99, fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', border: `1.5px solid ${on ? TOKENS.crimson : line}`, background: on ? TOKENS.crimson : '#fff', color: on ? '#fff' : TOKENS.s700 })
function L({ label, hint, children, wide }) {
  return <label style={{ display: 'block', gridColumn: wide ? '1 / -1' : undefined }}><span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: TOKENS.s700, marginBottom: 4 }}>{label}</span>{children}{hint && <span style={{ display: 'block', fontSize: 11.5, color: TOKENS.s500, marginTop: 3, lineHeight: 1.45 }}>{hint}</span>}</label>
}

export default function IbModule({ toast }) {
  const { user } = useAuth()
  const coordinator = ['admin', 'dos', 'ops_manager'].includes(user?.role)
  const [view, setView] = useState('overview')
  const [programme, setProgramme] = useState('')
  const [focus, setFocus] = useState(null)           // filters handed to the Projects tab
  const tabs = [['overview', 'Overview'], ['projects', 'Projects'], ...(coordinator ? [['assign', 'Assign'], ['templates', 'Templates']] : [])]

  const exportCsv = async () => {
    try {
      const r = await api.get('/ib/export.csv', { params: programme ? { programme } : {}, responseType: 'blob' })
      const url = URL.createObjectURL(r.data)
      const a = document.createElement('a'); a.href = url; a.download = `ib-projects-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    } catch { toast?.error?.('Could not export.') }
  }

  return (
    <>
      <PSection tag="Academics" title="IB" em="Projects" sub="Internal assessments, Extended Essay, TOK, CAS, Visual Arts and the Middle Years projects: who owes what, by when, and where each one stands."
        action={coordinator ? <button className="btn btn-s btn-sm" onClick={exportCsv}>Export CSV</button> : null} />
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        {tabs.map(([k, l]) => <button key={k} onClick={() => { setView(k); if (k !== 'projects') setFocus(null) }} style={chip(view === k)}>{l}</button>)}
        {(view === 'overview' || view === 'projects') && (
          <select style={{ ...inp, width: 220, marginLeft: 'auto' }} value={programme} onChange={e => setProgramme(e.target.value)}>
            <option value="">Diploma and Middle Years</option>{PROGRAMMES.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        )}
      </div>
      {view === 'overview' && <Overview toast={toast} programme={programme} onOpen={(f) => { setFocus(f); setView('projects') }} />}
      {view === 'projects' && <IbWorkspace mode={coordinator ? 'coordinator' : 'staff'} toast={toast} filters={{ ...(programme ? { programme } : {}), ...(focus || {}) }} />}
      {view === 'assign' && coordinator && <Assign toast={toast} onDone={() => setView('overview')} />}
      {view === 'templates' && coordinator && <Templates toast={toast} />}
    </>
  )
}

// ── Overview: students down, their projects across ──
function Overview({ toast, programme, onOpen }) {
  const [data, setData] = useState(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    setData(null)
    api.get('/ib/overview', { params: programme ? { programme } : {} }).then(r => setData(r.data.data))
      .catch(e => { setData({ rows: [], totals: {} }); toast?.error?.(errOf(e, 'Could not load the overview.')) })
  }, [programme]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = (data?.rows || []).filter(r => !q || r.studentName.toLowerCase().includes(q.toLowerCase()))
  const t = data?.totals || {}
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10, marginBottom: 14 }}>
        {[[t.students, 'Students'], [t.projects, 'Projects'], [t.complete, 'Complete'], [t.overdue, 'With late steps', TOKENS.accentRose], [t.waiting, 'Steps waiting for review', TOKENS.accentAmber]].map(([n, l, col]) => (
          <div key={l} className="card" style={{ padding: '12px 14px' }}><div style={{ fontSize: 24, fontWeight: 800, color: n && col ? col : TOKENS.ink, lineHeight: 1 }}>{n ?? '…'}</div><div style={{ fontSize: 12, color: TOKENS.s500, marginTop: 4 }}>{l}</div></div>
        ))}
      </div>
      <input style={{ ...inp, maxWidth: 320, marginBottom: 12 }} placeholder="Find a student" value={q} onChange={e => setQ(e.target.value)} />
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {data && !rows.length && <div style={{ padding: 30, textAlign: 'center', color: TOKENS.s500, fontSize: 13.5 }}>No IB projects have been assigned yet. Use the Assign tab to give students their coursework.</div>}
        {!data && <div style={{ padding: 24, color: TOKENS.s500, fontSize: 13.5 }}>Loading…</div>}
        {rows.map(r => (
          <div key={r.student} style={{ display: 'flex', gap: 12, padding: '12px 14px', borderTop: `1px solid ${line}`, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <button onClick={() => onOpen({ student: r.student })} style={{ flex: '0 0 190px', textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
              <div style={{ fontWeight: 700, color: TOKENS.ink, fontSize: 14 }}>{r.studentName}</div>
              <div style={{ fontSize: 11.5, color: TOKENS.s500 }}>{labelOf(PROGRAMMES, r.programme)} · {r.projects.filter(p => p.status === 'complete').length} of {r.projects.length} complete</div>
            </button>
            <div style={{ flex: 1, minWidth: 240, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {r.projects.map(p => {
                const s = PS[p.status] || PS.not_started
                return (
                  <button key={p._id} onClick={() => onOpen({ student: r.student })} title={`${p.name}${p.subjectName ? ' · ' + p.subjectName : ''}: ${s.label}, ${p.progress.done} of ${p.progress.total} steps${p.flags.overdue ? ', late' : ''}`}
                    style={{ padding: '5px 10px', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', background: s.bg, color: s.color, border: `1.5px solid ${p.flags.overdue ? TOKENS.accentRose : 'transparent'}` }}>
                    {p.subjectName ? p.subjectName + ' ' : ''}{p.kind === 'ia' ? 'IA' : p.name.replace(/^Visual Arts( SL| HL)?: /, 'VA ').replace(/^MYP /, '').replace(/: .*/, '')} {p.progress.pct}%{p.flags.waiting ? ' •' : ''}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: TOKENS.s500, marginTop: 8, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {PROJECT_STATUSES.map(s => <span key={s.key}><Pill s={s.key} map={PS} /></span>)}<span>Red outline: a step is late. Dot: a step is waiting for review.</span>
      </div>
    </>
  )
}

// ── Assign a template to students ──
function Assign({ toast, onDone }) {
  const [templates, setTemplates] = useState([])
  const [people, setPeople] = useState({ students: [], teachers: [] })
  const [all, setAll] = useState(false)
  const [f, setF] = useState({ templateId: '', supervisorId: '', dueDate: '', level: '', subjectName: '', session: '', milestoneDates: {} })
  const [picked, setPicked] = useState([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { api.get('/ib/templates').then(r => setTemplates(r.data.data.items || [])).catch(e => toast?.error?.(errOf(e, 'Could not load the templates.'))) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.get('/ib/people', { params: all ? { all: 1 } : {} }).then(r => setPeople(r.data.data)).catch(() => {}) }, [all])
  const t = templates.find(x => x._id === f.templateId)
  const shown = useMemo(() => people.students.filter(s => (!t || all || !s.programme || s.programme === t.programme) && (!q || s.name.toLowerCase().includes(q.toLowerCase()))), [people, t, q, all])
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const submit = async () => {
    setBusy(true)
    try {
      const r = await api.post('/ib/assign', { ...f, studentIds: picked })
      const d = r.data.data
      toast?.ok?.(`${d.created} project${d.created === 1 ? '' : 's'} assigned${d.skipped ? `; ${d.skipped} student${d.skipped === 1 ? ' already had it' : 's already had it'}` : ''}.`)
      setPicked([]); onDone?.()
    } catch (e) { toast?.error?.(errOf(e, 'Could not assign.')) } finally { setBusy(false) }
  }
  return (
    <div className="card" style={{ padding: 18, display: 'grid', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }}>
        <L label="Template" wide>
          <select style={inp} value={f.templateId} onChange={e => { set('templateId', e.target.value); set('milestoneDates', {}) }}>
            <option value="">Choose the coursework to assign</option>
            {PROGRAMMES.map(p => <optgroup key={p.key} label={p.label}>{templates.filter(x => x.programme === p.key).map(x => <option key={x._id} value={x._id}>{x.name}{x.weighting ? ` (${x.weighting})` : ''}</option>)}</optgroup>)}
          </select>
        </L>
        {t?.kind === 'ia' && <L label="Subject" hint="A student can have one internal assessment per subject."><input style={inp} value={f.subjectName} onChange={e => set('subjectName', e.target.value)} placeholder="e.g. Chemistry" /></L>}
        {t && t.programme === 'DP' && !t.level && <L label="Level"><select style={inp} value={f.level} onChange={e => set('level', e.target.value)}>{LEVELS.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}</select></L>}
        <L label="Supervisor"><select style={inp} value={f.supervisorId} onChange={e => set('supervisorId', e.target.value)}><option value="">Decide later</option>{people.teachers.map(x => <option key={x._id} value={x._id}>{x.name}</option>)}</select></L>
        <L label="Final deadline"><input type="date" style={inp} value={f.dueDate} onChange={e => set('dueDate', e.target.value)} /></L>
        <L label="Exam session" hint="For example May 2027."><input style={inp} value={f.session} onChange={e => set('session', e.target.value)} /></L>
      </div>
      {t && (
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: TOKENS.s700, marginBottom: 6 }}>Deadline for each milestone (optional; the supervisor can set them later)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 8 }}>
            {t.milestones.map((m, i) => <label key={m.key} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><span style={{ flex: 1 }}>{i + 1}. {m.label}</span><input type="date" style={{ ...inp, width: 150, padding: '6px 8px' }} value={f.milestoneDates[m.key] || ''} onChange={e => set('milestoneDates', { ...f.milestoneDates, [m.key]: e.target.value })} /></label>)}
          </div>
        </div>
      )}
      <div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: TOKENS.s700 }}>Students ({picked.length} chosen)</div>
          <input style={{ ...inp, width: 220 }} placeholder="Find a student" value={q} onChange={e => setQ(e.target.value)} />
          <button className="btn btn-s btn-sm" onClick={() => setPicked([...new Set([...picked, ...shown.map(s => s._id)])])}>Choose all shown</button>
          <button className="btn btn-s btn-sm" onClick={() => setPicked([])}>Clear</button>
          <label style={{ fontSize: 12.5, display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Show students who are not on an IB curriculum</label>
        </div>
        <div style={{ maxHeight: 300, overflowY: 'auto', border: `1px solid ${line}`, borderRadius: 10, padding: 8, display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))', gap: 4 }}>
          {!shown.length && <div style={{ fontSize: 13, color: TOKENS.s500, padding: 10 }}>No students found. IB students are those whose curriculum is IB Diploma or IB Middle Years.</div>}
          {shown.map(s => (
            <label key={s._id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, padding: '5px 6px', borderRadius: 7, background: picked.includes(s._id) ? '#FBF0F2' : 'transparent' }}>
              <input type="checkbox" checked={picked.includes(s._id)} onChange={() => setPicked(p => p.includes(s._id) ? p.filter(x => x !== s._id) : [...p, s._id])} />
              <span><b>{s.name}</b><span style={{ color: TOKENS.s500 }}> {[s.programme, s.grade].filter(Boolean).join(' · ')}</span></span>
            </label>
          ))}
        </div>
      </div>
      <div><button className="btn btn-p btn-sm" disabled={busy || !f.templateId || !picked.length} onClick={submit}>{busy ? 'Assigning…' : `Assign to ${picked.length} student${picked.length === 1 ? '' : 's'}`}</button></div>
    </div>
  )
}

// ── Templates ──
const BLANK_T = { name: '', programme: 'DP', kind: 'ia', level: '', weighting: '', wordLimit: '', markedBy: 'teacher', maxMark: '', criteria: '', milestones: '', guidance: '', active: true,
  features: { researchQuestion: true, pathway: false, reflections: false, gallery: false, rationale: false, experiences: false, outcomes: false, reflectionLimit: '', meetings: 0, selectCount: 0 } }
const toForm = (t) => ({ ...BLANK_T, ...t, wordLimit: t.wordLimit ?? '', maxMark: t.maxMark ?? '',
  criteria: (t.criteria || []).map(c => `${c.key} | ${c.label} | ${c.max}`).join('\n'), milestones: (t.milestones || []).map(m => m.label).join('\n'),
  features: { ...BLANK_T.features, ...(t.features || {}), reflectionLimit: t.features?.reflectionLimit ?? '' } })

function Templates({ toast }) {
  const [items, setItems] = useState(null)
  const [edit, setEdit] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.get('/ib/templates', { params: { all: 1 } }).then(r => setItems(r.data.data.items || [])).catch(e => { setItems([]); toast?.error?.(errOf(e, 'Could not load the templates.')) }), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  const set = (k, v) => setEdit(p => ({ ...p, [k]: v }))
  const feat = (k, v) => setEdit(p => ({ ...p, features: { ...p.features, [k]: v } }))
  const save = async () => {
    setBusy(true)
    try {
      if (edit._id) await api.patch('/ib/templates/' + edit._id, edit); else await api.post('/ib/templates', edit)
      toast?.ok?.('Template saved. Projects already assigned keep the version they were given.'); setEdit(null); load()
    } catch (e) { toast?.error?.(errOf(e, 'Could not save.')) } finally { setBusy(false) }
  }

  if (edit) {
    const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 12 }
    return (
      <div className="card" style={{ padding: 18, display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><div style={{ fontSize: 18, fontWeight: 800, flex: 1 }}>{edit._id ? 'Edit template' : 'New template'}</div><button className="btn btn-s btn-sm" onClick={() => setEdit(null)}>Cancel</button></div>
        <div style={grid}>
          <L label="Name" wide><input style={inp} value={edit.name} onChange={e => set('name', e.target.value)} placeholder="e.g. History IA: Historical Investigation" /></L>
          <L label="Programme"><select style={inp} value={edit.programme} onChange={e => set('programme', e.target.value)}>{PROGRAMMES.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></L>
          <L label="Kind of work"><select style={inp} value={edit.kind} onChange={e => set('kind', e.target.value)}>{KINDS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></L>
          <L label="Level" hint="Leave empty if it applies to both."><select style={inp} value={edit.level} onChange={e => set('level', e.target.value)}>{LEVELS.map(l => <option key={l.key} value={l.key}>{l.key ? l.label : 'Both levels'}</option>)}</select></L>
          <L label="Weighting" hint="As it should read to the student."><input style={inp} value={edit.weighting} onChange={e => set('weighting', e.target.value)} placeholder="e.g. 25% of the subject" /></L>
          <L label="Word limit" hint="Leave empty if there is none."><input type="number" min="0" style={inp} value={edit.wordLimit} onChange={e => set('wordLimit', e.target.value)} /></L>
          <L label="Who marks it"><select style={inp} value={edit.markedBy} onChange={e => set('markedBy', e.target.value)}>{MARKED_BY.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}</select></L>
        </div>
        <div style={grid}>
          <L label="Criteria" hint="One per line: letter | name | maximum mark. For example: A | Planning | 8"><textarea style={{ ...inp, minHeight: 130 }} value={edit.criteria} onChange={e => set('criteria', e.target.value)} /></L>
          <L label="Milestones" hint="One per line, in order. The student hands in each one; the supervisor approves it."><textarea style={{ ...inp, minHeight: 130 }} value={edit.milestones} onChange={e => set('milestones', e.target.value)} /></L>
        </div>
        <L label="Guidance for the student" hint="Shown at the top of the project."><textarea style={{ ...inp, minHeight: 80 }} value={edit.guidance} onChange={e => set('guidance', e.target.value)} /></L>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: TOKENS.s700, marginBottom: 6 }}>What the project page shows</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 6 }}>
            {[['researchQuestion', 'A research question, prompt or goal'], ['pathway', 'Extended Essay pathway and framework'], ['reflections', 'A reflection log'], ['gallery', 'A gallery of artworks or images'], ['rationale', 'A written rationale'], ['artworkTexts', 'A text for each selected artwork'], ['experiences', 'CAS experiences and the seven outcomes']].map(([k, l]) => (
              <label key={k} style={{ fontSize: 13, display: 'flex', gap: 8 }}><input type="checkbox" checked={!!edit.features[k]} onChange={e => { feat(k, e.target.checked); if (k === 'experiences') feat('outcomes', e.target.checked) }} />{l}</label>
            ))}
          </div>
          <div style={{ ...grid, marginTop: 10 }}>
            <L label="Pieces to select from the gallery" hint="For example 5 resolved artworks. 0 for no selection."><input type="number" min="0" style={inp} value={edit.features.selectCount} onChange={e => feat('selectCount', e.target.value)} /></L>
            <L label="Selected from at least" hint="For example 8 works at Higher Level. 0 for no minimum."><input type="number" min="0" style={inp} value={edit.features.selectFrom ?? 0} onChange={e => feat('selectFrom', e.target.value)} /></L>
            <L label="Word limit for the rationale"><input type="number" min="0" style={inp} value={edit.features.rationaleLimit ?? ''} onChange={e => feat('rationaleLimit', e.target.value)} /></L>
            <L label="Word limit for the artwork texts, in total"><input type="number" min="0" style={inp} value={edit.features.artworkTextLimit ?? ''} onChange={e => feat('artworkTextLimit', e.target.value)} /></L>
            <L label="Supervisor meetings expected"><input type="number" min="0" style={inp} value={edit.features.meetings} onChange={e => feat('meetings', e.target.value)} /></L>
            <L label="Word limit for reflections"><input type="number" min="0" style={inp} value={edit.features.reflectionLimit} onChange={e => feat('reflectionLimit', e.target.value)} /></L>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderTop: `1px solid ${line}`, paddingTop: 12 }}>
          <button className="btn btn-p btn-sm" disabled={busy} onClick={save}>Save template</button>
          {edit._id && <label style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}><input type="checkbox" checked={edit.active !== false} onChange={e => set('active', e.target.checked)} />In use (untick to retire it from the Assign list)</label>}
        </div>
      </div>
    )
  }
  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13, color: TOKENS.s600, flex: 1, minWidth: 240 }}>Each template is one piece of IB coursework. The starting figures come from published summaries of the guides: check the weighting, word limit and criteria of each against your own copy of the IB guide before you assign it.</div>
        <button className="btn btn-p btn-sm" onClick={() => setEdit({ ...BLANK_T, features: { ...BLANK_T.features } })}>New template</button>
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="tbl" style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
          <thead><tr>{['Template', 'Programme', 'Weighting', 'Words', 'Marks', 'Milestones', ''].map(h => <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontSize: 11 }}>{h}</th>)}</tr></thead>
          <tbody>
            {!items && <tr><td colSpan={7} style={{ padding: 20, color: TOKENS.s500 }}>Loading…</td></tr>}
            {(items || []).map(t => (
              <tr key={t._id} style={{ borderTop: `1px solid ${line}`, opacity: t.active === false ? .5 : 1 }}>
                <td style={td}><div style={{ fontWeight: 700, color: TOKENS.ink }}>{t.name}{t.active === false ? ' (retired)' : ''}</div><div style={{ fontSize: 11.5, color: TOKENS.s500 }}>{labelOf(KINDS, t.kind)}{t.level ? ' · ' + t.level : ''}{t.updatedAt ? ' · edited ' + fmtDate(t.updatedAt) : ''}</div></td>
                <td style={td}>{t.programme}</td><td style={td}>{t.weighting || '—'}</td><td style={td}>{t.wordLimit || '—'}</td><td style={td}>{t.maxMark || '—'}</td><td style={td}>{(t.milestones || []).length}</td>
                <td style={td}><button className="btn btn-s btn-sm" onClick={() => setEdit(toForm(t))}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
const td = { padding: '10px 12px', fontSize: 12.5, color: TOKENS.s700, verticalAlign: 'middle' }
