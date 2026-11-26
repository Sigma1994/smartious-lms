/**
 * IbWorkspace — the IB Projects screen shared by four portals
 * (backend routes/ib.js):
 *
 *   mode="student"      the student's own coursework: milestones, files,
 *                       artworks, reflections, CAS experiences
 *   mode="staff"        a teacher's supervised projects: review each step,
 *                       record meetings, comment, keep a predicted mark
 *   mode="coordinator"  every project (the Dean and the Admin); also sets
 *                       deadlines, changes the supervisor, marks complete
 *   mode="parent"       a child's projects, read only (childId)
 *
 * A list of projects, and one project opened in place. What a project shows
 * comes from its template's features: a gallery for artworks, a rationale,
 * reflections, CAS experiences against the seven outcomes.
 */
import { wordsForUpload } from '../../lib/errorWords.js'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { api, useToast } from '../../context/ctx.jsx'
import {
  KINDS, PROJECT_STATUSES, MILESTONE_STATUSES, FILE_KINDS, LEVELS, MARKED_BY,
  CAS_STRANDS, CAS_OUTCOMES, CAS_STAGES, EXPERIENCE_STATUSES, EE_PATHWAYS, EE_FRAMEWORKS, labelOf, countWords, fmtDate,
} from '../../data/ib.js'

const C = { cr: '#8B1A2E', gold: '#C9973A', ink: '#101623', sl: '#3A475C', mut: '#6B7280', bone: '#FDFAF4', bone2: '#F8F2E6', line: '#E8DFCC', green: '#15803D', red: '#B91C1C', amber: '#B45309' }
const card = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 }
const inp = { width: '100%', boxSizing: 'border-box', border: `1.5px solid ${C.line}`, borderRadius: 9, padding: '9px 11px', fontSize: 14, fontFamily: 'inherit', color: C.ink, background: '#fff' }
const btn = (primary, small) => ({ padding: small ? '7px 12px' : '10px 16px', borderRadius: 9, fontSize: small ? 12.5 : 14, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: primary ? `1.5px solid ${C.cr}` : `1.5px solid ${C.line}`, background: primary ? C.cr : '#fff', color: primary ? '#fff' : C.ink, whiteSpace: 'nowrap' })
const h3 = { fontFamily: "'Source Serif 4',Georgia,serif", fontSize: 19, fontWeight: 600, color: C.ink, margin: '0 0 10px' }
const small = { fontSize: 12.5, color: C.mut, lineHeight: 1.5 }
const byKey = (list) => Object.fromEntries(list.map(x => [x.key, x]))
const PS = byKey(PROJECT_STATUSES), MS = byKey(MILESTONE_STATUSES), XS = byKey(EXPERIENCE_STATUSES)
const dateIn = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
const errOf = (e, fb) => e?.response?.data?.errors?.join(' ') || e?.response?.data?.message || e?.message || fb
const isImage = (f) => /^image\//.test(f.mimeType || '')
const sizeOf = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((b || 0) / 1024)) + ' KB')

export function Pill({ s, map }) {
  const x = map[s] || { label: s, color: C.mut, bg: '#EEF0F3' }
  return <span style={{ padding: '3px 10px', borderRadius: 99, background: x.bg, color: x.color, fontSize: 11.5, fontWeight: 800, whiteSpace: 'nowrap' }}>{x.label}</span>
}
function Bar({ pct }) {
  return <div style={{ height: 7, borderRadius: 99, background: C.bone2, overflow: 'hidden' }}><div style={{ width: Math.max(0, Math.min(100, pct)) + '%', height: '100%', background: pct >= 100 ? C.green : C.gold, borderRadius: 99 }} /></div>
}
function Section({ title, right, children }) {
  return <section style={card}><div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}><h3 style={{ ...h3, flex: 1 }}>{title}</h3>{right}</div>{children}</section>
}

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

export default function IbWorkspace({ mode = 'student', childId, toast: toastProp, filters, onChanged }) {
  const ctxToast = useToast()
  const toast = toastProp || ctxToast
  const [items, setItems] = useState(null)
  const [open, setOpen] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const staffView = mode === 'staff' || mode === 'coordinator'

  const load = useCallback(() => {
    const url = mode === 'parent' ? `/ib/children/${childId}/projects` : '/ib/projects'
    if (mode === 'parent' && !childId) { setItems([]); return }
    api.get(url, { params: filters || {} }).then(r => setItems(r.data.data.items || []))
      .catch(e => { setItems([]); toast?.error?.(errOf(e, 'Could not load the IB projects.')) })
  }, [mode, childId, JSON.stringify(filters || {})]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])

  const shown = useMemo(() => (items || []).filter(p => (!status || (status === 'overdue' ? p.flags.overdue : status === 'waiting' ? p.flags.waiting > 0 : p.status === status))
    && (!q || [p.studentName, p.name, p.subjectName, p.title].join(' ').toLowerCase().includes(q.toLowerCase()))), [items, q, status])

  if (open) return <ProjectView id={open} mode={mode} toast={toast} onBack={() => { setOpen(null); load(); onChanged?.() }} />

  const overdue = (items || []).filter(p => p.flags.overdue).length
  const waiting = (items || []).reduce((n, p) => n + p.flags.waiting, 0)
  const next = (items || []).map(p => p.flags.nextDue && { ...p.flags.nextDue, project: p.name }).filter(Boolean).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0]

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {items && items.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 10 }}>
          {[[items.length, items.length === 1 ? 'Project' : 'Projects', C.ink], [items.filter(p => p.status === 'complete').length, 'Complete', C.green],
            [overdue, 'With late steps', overdue ? C.red : C.mut], [waiting, staffView ? 'Steps to review' : 'Waiting for review', waiting && staffView ? C.amber : C.mut]].map(([n, l, col]) => (
            <div key={l} style={{ ...card, padding: '12px 14px' }}><div style={{ fontFamily: "'Source Serif 4',Georgia,serif", fontSize: 26, color: col, lineHeight: 1 }}>{n}</div><div style={{ ...small, marginTop: 4 }}>{l}</div></div>
          ))}
          {next && <div style={{ ...card, padding: '12px 14px', gridColumn: 'span 2', minWidth: 0 }}><div style={{ ...small, fontWeight: 700 }}>Next deadline</div><div style={{ fontWeight: 700, color: C.ink, fontSize: 14.5 }}>{next.label}</div><div style={small}>{next.project} · {fmtDate(next.dueDate)}</div></div>}
        </div>
      )}
      {(staffView || (items || []).length > 6) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input style={{ ...inp, flex: '1 1 220px' }} placeholder={staffView ? 'Search student, project or subject' : 'Search your projects'} value={q} onChange={e => setQ(e.target.value)} />
          <select style={{ ...inp, flex: '0 1 200px' }} value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">Every state</option><option value="overdue">With late steps</option><option value="waiting">Waiting for review</option>
            {PROJECT_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
      )}
      {items === null && <div style={{ ...card, color: C.mut }}>Loading…</div>}
      {items && !items.length && (
        <div style={{ ...card, textAlign: 'center', padding: 34 }}>
          <div style={{ ...h3, marginBottom: 6 }}>No IB projects yet</div>
          <div style={{ ...small, fontSize: 14 }}>{mode === 'student' ? 'Your IB coordinator assigns your internal assessments, Extended Essay, TOK, CAS and other coursework here. Each one will appear with its milestones and deadlines.'
            : mode === 'staff' ? 'Projects you supervise appear here once the IB coordinator assigns them to you.'
            : mode === 'parent' ? 'Your child has no IB coursework assigned yet.' : 'Assign a template to students to start.'}</div>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(320px,100%),1fr))', gap: 12 }}>
        {shown.map(p => (
          <button key={p._id} onClick={() => setOpen(p._id)} style={{ ...card, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', display: 'grid', gap: 9, borderLeft: `4px solid ${p.flags.overdue ? C.red : p.status === 'complete' ? C.green : C.gold}` }}>
            {staffView && <div style={{ fontSize: 12.5, fontWeight: 800, color: C.cr }}>{p.studentName}</div>}
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: "'Source Serif 4',Georgia,serif", fontSize: 18, color: C.ink, lineHeight: 1.25 }}>{p.name}</div>
                <div style={small}>{[p.subjectName, p.level, p.weighting].filter(Boolean).join(' · ')}</div>
              </div>
              <Pill s={p.status} map={PS} />
            </div>
            {p.title && <div style={{ fontSize: 13.5, color: C.sl, lineHeight: 1.45 }}>{p.title}</div>}
            <div><Bar pct={p.progress.pct} /><div style={{ ...small, marginTop: 4 }}>{p.progress.done} of {p.progress.total} steps approved{p.kind === 'cas' && p.cas ? ` · ${p.cas.outcomesMet} of ${p.cas.outcomesTotal} outcomes` : ''}{p.selectCount ? ` · ${p.selected} of ${p.selectCount} selected` : ''}</div></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
              {p.flags.nextDue && <span style={{ color: p.flags.overdue ? C.red : C.sl, fontWeight: 700 }}>{p.flags.overdue ? 'Late: ' : 'Next: '}{p.flags.nextDue.label}, {fmtDate(p.flags.nextDue.dueDate)}</span>}
              {!p.flags.nextDue && p.dueDate && <span style={{ color: C.sl }}>Due {fmtDate(p.dueDate)}</span>}
              {p.flags.waiting > 0 && <span style={{ color: C.amber, fontWeight: 700 }}>{p.flags.waiting} waiting for review</span>}
              {p.flags.overLimit && <span style={{ color: C.red, fontWeight: 700 }}>Over the word limit</span>}
              {p.similarity != null && <span style={{ color: p.similarity >= 15 ? C.red : C.mut, fontWeight: p.similarity >= 15 ? 700 : 400 }}>Shared text {p.similarity}%</span>}
              {staffView && p.supervisorName && <span style={{ color: C.mut }}>Supervisor: {p.supervisorName}</span>}
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ═══ One project ═══════════════════════════════════════════
function ProjectView({ id, mode, toast, onBack }) {
  const [p, setP] = useState(null)
  const [access, setAccess] = useState('')
  const [canUpload, setCanUpload] = useState(true)
  const [draft, setDraft] = useState({})
  const [busy, setBusy] = useState(false)
  const [pct, setPct] = useState(null)
  const [up, setUp] = useState({ kind: 'draft', milestoneKey: '', caption: '' })
  const [notes, setNotes] = useState({})            // milestone key → text being typed
  const [text, setText] = useState({ reflection: '', stage: '', meeting: '', heldAt: '', comment: '', paste: '' })
  const [teachers, setTeachers] = useState([])

  const load = useCallback(() => api.get('/ib/projects/' + id).then(r => {
    const x = r.data.data.project
    setP(x); setAccess(r.data.data.access); setCanUpload(r.data.data.canUpload !== false)
    setDraft({ pathway: x.pathway || '', secondSubject: x.secondSubject || '', framework: x.framework || '', title: x.title || '', researchQuestion: x.researchQuestion || '', rationale: x.rationale || '', wordCount: x.wordCount || '' })
  }).catch(e => { toast?.error?.(errOf(e, 'Could not open the project.')); onBack() }), [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  useEffect(() => { if (mode === 'coordinator') api.get('/ib/people').then(r => setTeachers(r.data.data.teachers || [])).catch(() => {}) }, [mode])

  if (!p) return <div style={{ ...card, color: C.mut }}>Loading…</div>
  const student = access === 'student', staff = access === 'coordinator' || access === 'supervisor', locked = p.status === 'complete'
  const f = p.features || {}
  const act = async (fn, okMsg) => { setBusy(true); try { await fn(); if (okMsg) toast?.ok?.(okMsg); await load() } catch (e) { toast?.error?.(errOf(e, 'That did not work.')) } finally { setBusy(false) } }
  const patch = (body, okMsg) => act(() => api.patch('/ib/projects/' + id, body), okMsg)
  const artworks = (p.files || []).filter(x => x.kind === 'artwork')
  const otherFiles = (p.files || []).filter(x => x.kind !== 'artwork')
  const selected = artworks.filter(x => x.selected).length
  const artTextWords = artworks.filter(x => x.selected).reduce((n, x) => n + countWords(x.text), 0)
  const reflWords = (p.reflections || []).reduce((n, r) => n + countWords(r.text), 0)

  const upload = async (file, extra = {}) => {
    if (!file) return
    setPct(0)
    try {
      const r = await api.post(`/ib/projects/${id}/presign`, { fileName: file.name, mimeType: file.type, fileSize: file.size })
      await put(r.data.data.uploadUrl, file, setPct)
      await api.post(`/ib/projects/${id}/files`, { key: r.data.data.key, filename: file.name, mimeType: file.type, sizeBytes: file.size, ...up, ...extra })
      setUp(u => ({ ...u, caption: '' })); toast?.ok?.('File added.'); await load()
    } catch (e) { toast?.error?.(errOf(e, 'Upload failed.')) } finally { setPct(null) }
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div><button style={btn(false, true)} onClick={onBack}>← All projects</button></div>

      {/* Header */}
      <section style={{ ...card, background: C.bone }}>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: C.cr }}>{labelOf(KINDS, p.kind)} · {p.programme === 'MYP' ? 'Middle Years' : 'Diploma'}</div>
            <div style={{ fontFamily: "'Source Serif 4',Georgia,serif", fontSize: 'clamp(1.5rem,3vw,2rem)', color: C.ink, lineHeight: 1.15, margin: '4px 0 6px' }}>{p.name}</div>
            <div style={{ fontSize: 14, color: C.sl }}>{[!student && p.studentName, p.subjectName, labelOf(LEVELS, p.level) !== 'No level' && labelOf(LEVELS, p.level), p.weighting, p.session].filter(Boolean).join(' · ')}</div>
            <div style={{ ...small, marginTop: 4 }}>{labelOf(MARKED_BY, p.markedBy)}{p.supervisorName ? ` · Supervisor: ${p.supervisorName}` : ''}{p.dueDate ? ` · Final deadline ${fmtDate(p.dueDate)}` : ''}</div>
          </div>
          <div style={{ flex: '0 1 220px', minWidth: 180 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}><Pill s={p.status} map={PS} /><span style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{p.progress.pct}%</span></div>
            <Bar pct={p.progress.pct} />
            <div style={{ ...small, marginTop: 5 }}>{p.progress.done} of {p.progress.total} steps approved</div>
          </div>
        </div>
        {p.guidance && <details style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 700, color: C.cr }}>What this project asks for</summary><p style={{ fontSize: 14, color: C.sl, lineHeight: 1.65, margin: '8px 0 0' }}>{p.guidance}</p>
          {p.criteria?.length > 0 && <div style={{ ...small, marginTop: 6 }}>Criteria: {p.criteria.map(c => `${c.key} ${c.label} (${c.max})`).join(' · ')}{p.maxMark ? ` · ${p.maxMark} marks` : ''}</div>}</details>}
        {locked && <div style={{ marginTop: 10, fontSize: 13.5, color: C.green, fontWeight: 700 }}>This project is complete.</div>}
      </section>

      {/* Title, question, words */}
      <Section title={student ? 'Your work' : 'The student’s work'} right={student && !locked && <button style={btn(true, true)} disabled={busy} onClick={() => patch(draft, 'Saved.')}>Save</button>}>
        <div style={{ display: 'grid', gap: 10 }}>
          {f.pathway && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(230px,100%),1fr))', gap: 10 }}>
              <label><div style={{ ...small, fontWeight: 700 }}>Pathway</div><select style={inp} disabled={!student || locked} value={draft.pathway} onChange={e => setDraft(d => ({ ...d, pathway: e.target.value }))}><option value="">Not chosen yet</option>{EE_PATHWAYS.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>
              {draft.pathway === 'interdisciplinary' && <label><div style={{ ...small, fontWeight: 700 }}>Second DP subject</div><input style={inp} disabled={!student || locked} value={draft.secondSubject} onChange={e => setDraft(d => ({ ...d, secondSubject: e.target.value }))} /></label>}
              {draft.pathway === 'interdisciplinary' && <label><div style={{ ...small, fontWeight: 700 }}>Framework</div><select style={inp} disabled={!student || locked} value={draft.framework} onChange={e => setDraft(d => ({ ...d, framework: e.target.value }))}><option value="">Not chosen yet</option>{EE_FRAMEWORKS.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</select></label>}
            </div>
          )}
          <label><div style={{ ...small, fontWeight: 700 }}>Working title</div><input style={inp} disabled={!student || locked} value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))} /></label>
          {f.researchQuestion && <label><div style={{ ...small, fontWeight: 700 }}>{p.kind === 'va_portfolio' ? 'Inquiry questions or generative statements' : p.kind === 'va_external' ? 'Artistic intentions' : p.kind === 'tok_exhibition' ? 'Prompt' : p.kind === 'tok_essay' ? 'Prescribed title' : p.kind === 'personal_project' ? 'Learning goal and product goal' : 'Research question'}</div><textarea style={{ ...inp, minHeight: 60 }} disabled={!student || locked} value={draft.researchQuestion} onChange={e => setDraft(d => ({ ...d, researchQuestion: e.target.value }))} /></label>}
          {p.wordLimit > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ flex: '0 0 150px' }}><div style={{ ...small, fontWeight: 700 }}>Words so far</div><input style={inp} type="number" min="0" disabled={!student || locked} value={draft.wordCount} onChange={e => setDraft(d => ({ ...d, wordCount: e.target.value }))} /></label>
                <div style={{ flex: 1, minWidth: 200 }}><Bar pct={100 * (Number(draft.wordCount) || 0) / p.wordLimit} /><div style={{ ...small, marginTop: 4, color: Number(draft.wordCount) > p.wordLimit ? C.red : C.mut, fontWeight: Number(draft.wordCount) > p.wordLimit ? 800 : 400 }}>{Number(draft.wordCount) || 0} of {p.wordLimit} words{Number(draft.wordCount) > p.wordLimit ? `: ${Number(draft.wordCount) - p.wordLimit} over the limit` : ''}</div></div>
              </div>
              {student && !locked && <details><summary style={{ cursor: 'pointer', fontSize: 13, color: C.cr, fontWeight: 700 }}>Count the words in my text</summary>
                <textarea style={{ ...inp, minHeight: 90, marginTop: 6 }} placeholder="Paste your text here. It is only counted, not saved." value={text.paste} onChange={e => setText(t => ({ ...t, paste: e.target.value }))} />
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 }}><span style={small}>{countWords(text.paste)} words</span><button style={btn(false, true)} onClick={() => setDraft(d => ({ ...d, wordCount: countWords(text.paste) }))}>Use this count</button></div></details>}
            </div>
          )}
        </div>
      </Section>

      {/* Milestones */}
      <Section title="Milestones">
        <div style={{ display: 'grid', gap: 10 }}>
          {p.milestones.map((m, i) => (
            <div key={m.key} style={{ border: `1px solid ${C.line}`, borderRadius: 11, padding: 12, background: m.status === 'approved' ? '#F6FBF7' : '#fff' }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ width: 26, height: 26, borderRadius: '50%', border: `2px solid ${m.status === 'approved' ? C.green : C.gold}`, color: m.status === 'approved' ? C.green : C.ink, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12.5, fontWeight: 800, flexShrink: 0 }}>{m.status === 'approved' ? '✓' : i + 1}</span>
                <div style={{ flex: 1, minWidth: 160 }}><div style={{ fontWeight: 700, color: C.ink, fontSize: 14.5 }}>{m.label}</div>
                  <div style={small}>{m.dueDate ? 'Due ' + fmtDate(m.dueDate) : 'No date set'}{m.submittedAt ? ` · handed in ${fmtDate(m.submittedAt)}` : ''}{m.reviewedByName ? ` · reviewed by ${m.reviewedByName}` : ''}</div></div>
                <Pill s={m.status} map={MS} />
                {staff && <input type="date" title="Deadline for this step" style={{ ...inp, width: 150, padding: '6px 8px', fontSize: 12.5 }} value={dateIn(m.dueDate)} onChange={e => patch({ milestoneDates: { [m.key]: e.target.value || null } })} />}
              </div>
              {m.studentNote && <div style={{ fontSize: 13.5, color: C.sl, marginTop: 8 }}><b>Student:</b> {m.studentNote}</div>}
              {m.feedback && <div style={{ fontSize: 13.5, color: C.sl, marginTop: 6, borderLeft: `3px solid ${C.gold}`, paddingLeft: 10 }}><b>Feedback:</b> {m.feedback}</div>}
              {student && !locked && m.status !== 'approved' && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                  <input style={{ ...inp, flex: '1 1 220px' }} placeholder="A note for your supervisor (optional)" value={notes[m.key] || ''} onChange={e => setNotes(n => ({ ...n, [m.key]: e.target.value }))} />
                  <button style={btn(true, true)} disabled={busy} onClick={() => act(() => api.post(`/ib/projects/${id}/milestones/${m.key}/submit`, { note: notes[m.key] || '' }).then(() => setNotes(n => ({ ...n, [m.key]: '' }))), 'Handed in. Your supervisor has been told.')}>{m.status === 'submitted' ? 'Hand in again' : 'Hand in this step'}</button>
                </div>
              )}
              {staff && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                  <input style={{ ...inp, flex: '1 1 220px' }} placeholder="Feedback for the student" value={notes[m.key] || ''} onChange={e => setNotes(n => ({ ...n, [m.key]: e.target.value }))} />
                  {m.status !== 'approved' && <button style={btn(true, true)} disabled={busy} onClick={() => act(() => api.post(`/ib/projects/${id}/milestones/${m.key}/review`, { decision: 'approved', feedback: notes[m.key] || '' }).then(() => setNotes(n => ({ ...n, [m.key]: '' }))), 'Approved.')}>Approve</button>}
                  <button style={btn(false, true)} disabled={busy} onClick={() => act(() => api.post(`/ib/projects/${id}/milestones/${m.key}/review`, { decision: 'changes', feedback: notes[m.key] || '' }).then(() => setNotes(n => ({ ...n, [m.key]: '' }))), 'Sent back with your feedback.')}>Ask for changes</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Section>

      {/* Artworks */}
      {f.gallery && (
        <Section title={p.kind === 'tok_exhibition' ? 'Objects' : 'Artworks and images'} right={f.selectCount > 0 && <span style={{ fontSize: 13, fontWeight: 800, color: selected === f.selectCount ? C.green : C.amber }}>{selected} of {f.selectCount} selected</span>}>
          {f.selectCount > 0 && <div style={{ ...small, marginBottom: 10 }}>Add every piece you make, then mark the {f.selectCount} you are submitting. Unselected pieces stay here as the record of how you chose.{f.selectFrom > 0 ? <span style={{ color: artworks.length >= f.selectFrom ? C.green : C.amber, fontWeight: 700 }}> {artworks.length} of at least {f.selectFrom} works added.</span> : ''}{f.artworkTexts ? <span style={{ color: f.artworkTextLimit && artTextWords > f.artworkTextLimit ? C.red : C.mut, fontWeight: 700 }}> Artwork texts: {artTextWords}{f.artworkTextLimit ? ` of ${f.artworkTextLimit}` : ''} words in total.</span> : ''}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(min(210px,100%),1fr))', gap: 12 }}>
            {artworks.map(a => (
              <div key={a._id} style={{ border: `2px solid ${a.selected ? C.gold : C.line}`, borderRadius: 12, overflow: 'hidden', background: '#fff' }}>
                <a href={a.url || '#'} target="_blank" rel="noopener noreferrer" style={{ display: 'block', background: C.bone2, aspectRatio: '4 / 3' }}>
                  {isImage(a) && a.url ? <img src={a.url} alt={a.title || a.filename} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
                    : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', ...small }}>{a.filename}</div>}
                </a>
                <div style={{ padding: 10, display: 'grid', gap: 6 }}>
                  {(student || staff) && !locked ? (<>
                    <input style={{ ...inp, padding: '6px 8px', fontSize: 13 }} placeholder="Title" defaultValue={a.title} onBlur={e => e.target.value !== a.title && act(() => api.patch(`/ib/projects/${id}/files/${a._id}`, { title: e.target.value }))} />
                    <input style={{ ...inp, padding: '6px 8px', fontSize: 13 }} placeholder="Medium" defaultValue={a.medium} onBlur={e => e.target.value !== a.medium && act(() => api.patch(`/ib/projects/${id}/files/${a._id}`, { medium: e.target.value }))} />
                    <input style={{ ...inp, padding: '6px 8px', fontSize: 13 }} placeholder="Size, e.g. 60 x 80 cm" defaultValue={a.size} onBlur={e => e.target.value !== a.size && act(() => api.patch(`/ib/projects/${id}/files/${a._id}`, { size: e.target.value }))} />
                    {f.artworkTexts && a.selected && <textarea style={{ ...inp, padding: '6px 8px', fontSize: 13, minHeight: 90 }} placeholder="Artwork text: situate this piece in a wider artistic context and in your practice" defaultValue={a.text} onBlur={e => e.target.value !== (a.text || '') && act(() => api.patch(`/ib/projects/${id}/files/${a._id}`, { text: e.target.value }))} />}
                    {f.artworkTexts && a.selected && <div style={small}>{countWords(a.text)} words</div>}
                    <div style={{ display: 'flex', gap: 6 }}>
                      {f.selectCount > 0 && <button style={{ ...btn(a.selected, true), flex: 1 }} disabled={busy} onClick={() => act(() => api.patch(`/ib/projects/${id}/files/${a._id}`, { selected: !a.selected }))}>{a.selected ? 'Selected' : 'Select'}</button>}
                      <button style={btn(false, true)} disabled={busy} onClick={() => window.confirm('Remove this piece?') && act(() => api.delete(`/ib/projects/${id}/files/${a._id}`), 'Removed.')}>Remove</button>
                    </div>
                  </>) : (<div style={{ fontSize: 13.5 }}><b>{a.title || a.filename}</b><div style={small}>{[a.medium, a.size].filter(Boolean).join(' · ')}{a.selected ? ' · selected' : ''}</div></div>)}
                </div>
              </div>
            ))}
            {student && !locked && (
              <label style={{ border: `2px dashed ${C.line}`, borderRadius: 12, minHeight: 170, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: canUpload ? 'pointer' : 'not-allowed', color: C.cr, fontWeight: 700, fontSize: 14, padding: 12, textAlign: 'center' }}>
                {pct != null ? `Uploading… ${pct}%` : 'Add a piece'}<span style={small}>Photo, scan or video</span>
                <input type="file" accept="image/*,video/mp4,video/quicktime,application/pdf" hidden disabled={!canUpload || pct != null} onChange={e => { upload(e.target.files?.[0], { kind: 'artwork', milestoneKey: '', caption: '' }); e.target.value = '' }} />
              </label>
            )}
          </div>
          {!artworks.length && !student && <div style={small}>Nothing added yet.</div>}
        </Section>
      )}

      {/* Rationale */}
      {f.rationale && (
        <Section title="Rationale" right={<span style={{ ...small, color: f.rationaleLimit && countWords(draft.rationale) > f.rationaleLimit ? C.red : C.mut, fontWeight: 700 }}>{countWords(draft.rationale)}{f.rationaleLimit ? ` of ${f.rationaleLimit}` : ''} words{f.rationaleLimit && countWords(draft.rationale) > f.rationaleLimit ? `: ${countWords(draft.rationale) - f.rationaleLimit} over the limit` : ''}</span>}>
          <textarea style={{ ...inp, minHeight: 140 }} disabled={!student || locked} placeholder="Explain your intentions and how the selected pieces work together." value={draft.rationale} onChange={e => setDraft(d => ({ ...d, rationale: e.target.value }))} />
          {student && !locked && <button style={{ ...btn(true, true), marginTop: 8 }} disabled={busy} onClick={() => patch({ rationale: draft.rationale }, 'Rationale saved.')}>Save rationale</button>}
        </Section>
      )}

      {/* CAS */}
      {f.experiences && <CasPanel p={p} id={id} student={student} staff={staff} locked={locked} busy={busy} act={act} />}

      {/* Files */}
      <Section title="Files">
        {!canUpload && <div style={{ ...small, color: C.amber, marginBottom: 8 }}>File uploads are not switched on for the school yet. Tell the IB coordinator.</div>}
        {(student || staff) && !locked && canUpload && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 8, marginBottom: 12, alignItems: 'end' }}>
            <label><div style={{ ...small, fontWeight: 700 }}>What is it?</div><select style={inp} value={up.kind} onChange={e => setUp(u => ({ ...u, kind: e.target.value }))}>{FILE_KINDS.filter(k => k.key !== 'artwork').map(k => <option key={k.key} value={k.key}>{k.label}</option>)}</select></label>
            <label><div style={{ ...small, fontWeight: 700 }}>For which step?</div><select style={inp} value={up.milestoneKey} onChange={e => setUp(u => ({ ...u, milestoneKey: e.target.value }))}><option value="">No particular step</option>{p.milestones.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}</select></label>
            <label><div style={{ ...small, fontWeight: 700 }}>Note (optional)</div><input style={inp} value={up.caption} onChange={e => setUp(u => ({ ...u, caption: e.target.value }))} /></label>
            <label style={{ ...btn(true), textAlign: 'center', opacity: pct != null ? .6 : 1 }}>{pct != null ? `Uploading… ${pct}%` : 'Choose a file'}<input type="file" hidden disabled={pct != null} onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} /></label>
          </div>
        )}
        {!otherFiles.length && <div style={small}>No files yet.</div>}
        {otherFiles.map(x => (
          <div key={x._id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 0', borderTop: `1px solid ${C.line}`, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 180 }}><div style={{ fontWeight: 700, fontSize: 14, color: C.ink, wordBreak: 'break-word' }}>{x.filename}</div>
              <div style={small}>{labelOf(FILE_KINDS, x.kind)}{x.milestoneKey ? ' · ' + (p.milestones.find(m => m.key === x.milestoneKey)?.label || '') : ''} · {sizeOf(x.sizeBytes)} · {fmtDate(x.uploadedAt)}{x.uploadedByName ? ' · ' + x.uploadedByName : ''}{x.caption ? ' · ' + x.caption : ''}</div></div>
            {x.url && <a style={{ ...btn(false, true), textDecoration: 'none' }} href={x.url} target="_blank" rel="noopener noreferrer">Open</a>}
            {(student || staff) && !locked && <button style={btn(false, true)} disabled={busy} onClick={() => window.confirm('Remove this file?') && act(() => api.delete(`/ib/projects/${id}/files/${x._id}`), 'Removed.')}>Remove</button>}
          </div>
        ))}
        <div style={{ ...small, marginTop: 8 }}>Files are private. Links expire after an hour; reopen the project for fresh ones.</div>
      </Section>

      {/* Originality check */}
      {mode !== 'parent' && (student || staff) && <IntegrityPanel p={p} id={id} student={student} locked={locked} files={otherFiles} toast={toast} onDone={load} />}

      {/* Reflections */}
      {f.reflections && (
        <Section title="Reflections" right={<span style={{ ...small, fontWeight: 700 }}>{f.reflectionLimit ? `Each statement: no more than ${f.reflectionLimit} words` : `${reflWords} words`}</span>}>
          {(p.reflections || []).map(r => (
            <div key={r._id} style={{ borderTop: `1px solid ${C.line}`, padding: '9px 0' }}>
              <div style={{ ...small, color: f.reflectionLimit && countWords(r.text) > f.reflectionLimit ? C.red : C.mut, fontWeight: f.reflectionLimit && countWords(r.text) > f.reflectionLimit ? 800 : 400 }}>{[r.stage, fmtDate(r.at), countWords(r.text) + ' words' + (f.reflectionLimit && countWords(r.text) > f.reflectionLimit ? `: ${countWords(r.text) - f.reflectionLimit} over the limit` : '')].filter(Boolean).join(' · ')}{student && !locked && <button style={{ ...btn(false, true), marginLeft: 8, padding: '2px 8px' }} onClick={() => window.confirm('Remove this reflection?') && act(() => api.delete(`/ib/projects/${id}/reflections/${r._id}`))}>Remove</button>}</div>
              <div style={{ fontSize: 14, color: C.sl, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{r.text}</div>
            </div>
          ))}
          {!p.reflections?.length && <div style={small}>No reflections yet.</div>}
          {student && !locked && (
            <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
              <input style={inp} placeholder="Stage, e.g. First reflection session" value={text.stage} onChange={e => setText(t => ({ ...t, stage: e.target.value }))} />
              <textarea style={{ ...inp, minHeight: 90 }} placeholder="What did you do, what did you learn, what will you change?" value={text.reflection} onChange={e => setText(t => ({ ...t, reflection: e.target.value }))} />
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><button style={btn(true, true)} disabled={busy || !text.reflection.trim()} onClick={() => act(() => api.post(`/ib/projects/${id}/reflections`, { stage: text.stage, text: text.reflection }).then(() => setText(t => ({ ...t, reflection: '', stage: '' }))), 'Reflection added.')}>Add reflection</button><span style={{ ...small, color: f.reflectionLimit && countWords(text.reflection) > f.reflectionLimit ? C.red : C.mut }}>{countWords(text.reflection)}{f.reflectionLimit ? ` of ${f.reflectionLimit}` : ''} words</span></div>
            </div>
          )}
        </Section>
      )}

      {/* Meetings */}
      {mode !== 'parent' && (
        <Section title="Meetings with the supervisor" right={f.meetings > 0 && <span style={{ ...small, fontWeight: 700 }}>{(p.meetings || []).length} of {f.meetings} recorded</span>}>
          {(p.meetings || []).map(m => <div key={m._id} style={{ borderTop: `1px solid ${C.line}`, padding: '9px 0' }}><div style={small}>{fmtDate(m.heldAt)} · recorded by {m.name}</div><div style={{ fontSize: 14, color: C.sl, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{m.summary}</div></div>)}
          {!p.meetings?.length && <div style={small}>No meetings recorded yet.</div>}
          {(student || staff) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <input type="date" style={{ ...inp, width: 160 }} value={text.heldAt} onChange={e => setText(t => ({ ...t, heldAt: e.target.value }))} />
              <input style={{ ...inp, flex: '1 1 240px' }} placeholder="What was discussed and agreed" value={text.meeting} onChange={e => setText(t => ({ ...t, meeting: e.target.value }))} />
              <button style={btn(true, true)} disabled={busy || !text.meeting.trim()} onClick={() => act(() => api.post(`/ib/projects/${id}/meetings`, { heldAt: text.heldAt, summary: text.meeting }).then(() => setText(t => ({ ...t, meeting: '', heldAt: '' }))), 'Meeting recorded.')}>Record meeting</button>
            </div>
          )}
        </Section>
      )}

      {/* Comments */}
      {mode !== 'parent' && (
        <Section title="Comments">
          {(p.comments || []).map(c => <div key={c._id} style={{ borderTop: `1px solid ${C.line}`, padding: '9px 0' }}><div style={small}><b style={{ color: C.ink }}>{c.name}</b> · {fmtDate(c.at)}</div><div style={{ fontSize: 14, color: C.sl, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{c.text}</div></div>)}
          {!p.comments?.length && <div style={small}>No comments yet.</div>}
          {(student || staff) && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <input style={{ ...inp, flex: '1 1 240px' }} placeholder={student ? 'Ask your supervisor a question' : 'Write to the student'} value={text.comment} onChange={e => setText(t => ({ ...t, comment: e.target.value }))} />
              <button style={btn(true, true)} disabled={busy || !text.comment.trim()} onClick={() => act(() => api.post(`/ib/projects/${id}/comments`, { text: text.comment }).then(() => setText(t => ({ ...t, comment: '' }))))}>Send</button>
            </div>
          )}
        </Section>
      )}

      {/* Staff */}
      {staff && <StaffPanel p={p} id={id} access={access} busy={busy} act={act} patch={patch} teachers={teachers} onDeleted={onBack} toast={toast} />}
    </div>
  )
}

// ── Originality check: this text against other texts checked at the school ──
function IntegrityPanel({ p, id, student, locked, files, toast, onDone }) {
  const [text, setText] = useState('')
  const [fileId, setFileId] = useState('')
  const [busy, setBusy] = useState(false)
  const g = p.integrity
  const docs = files.filter(f => /\.docx$/i.test(f.filename || ''))
  const run = async (body) => {
    setBusy(true)
    try { await api.post(`/ib/projects/${id}/integrity`, body); setText(''); toast?.ok?.('Check complete.'); await onDone() }
    catch (e) { toast?.error?.(errOf(e, 'The check could not be run.')) } finally { setBusy(false) }
  }
  const level = !g ? null : g.score >= 15 ? [C.red, 'A large share of this text also appears elsewhere. Review every passage below.'] : g.score > 0 ? [C.amber, 'Some passages also appear elsewhere. Check that each is quoted and cited.'] : [C.green, 'No passages shared with other texts checked at the school.']
  return (
    <Section title="Originality check" right={g && <span style={{ fontSize: 13, fontWeight: 800, color: level[0] }}>{g.score}% shared text</span>}>
      <div style={{ ...small, marginBottom: 10 }}>This compares the text with other work checked at Smartious, and with {student ? 'your' : 'the student’s'} other IB projects, because the same work may not be submitted for two components. It does not search the internet or published sources.</div>
      {g && (
        <div style={{ border: `1px solid ${C.line}`, borderRadius: 11, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: level[0] }}>{level[1]}</div>
          <div style={{ ...small, marginTop: 3 }}>{g.words} words checked on {fmtDate(g.checkedAt)}{g.checkedByName ? ' by ' + g.checkedByName : ''} · {g.source === 'pasted' ? 'pasted text' : g.source}</div>
          {(g.matches || []).map((m, i) => (
            <details key={i} style={{ marginTop: 10 }} open={i === 0}>
              <summary style={{ cursor: 'pointer', fontSize: 13.5, fontWeight: 700, color: C.ink }}>{m.label} · {m.pct}% ({m.words} words)</summary>
              {(m.passages || []).map((x, j) => <div key={j} style={{ fontSize: 13.5, color: C.sl, lineHeight: 1.6, margin: '6px 0 0', borderLeft: `3px solid ${C.gold}`, paddingLeft: 10, background: C.bone, borderRadius: '0 8px 8px 0', padding: '6px 10px' }}>“{x.text}” <span style={small}>({x.words} words)</span></div>)}
            </details>
          ))}
        </div>
      )}
      {!locked && (
        <div style={{ display: 'grid', gap: 8 }}>
          <textarea style={{ ...inp, minHeight: 100 }} placeholder="Paste the full text of the essay or report here" value={text} onChange={e => setText(e.target.value)} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button style={btn(true, true)} disabled={busy || countWords(text) < 50} onClick={() => run({ text })}>{busy ? 'Checking…' : 'Check this text'}</button>
            <span style={small}>{countWords(text)} words{text && countWords(text) < 50 ? ' (at least 50 needed)' : ''}</span>
            {docs.length > 0 && (<>
              <span style={small}>or</span>
              <select style={{ ...inp, width: 'auto', maxWidth: 260 }} value={fileId} onChange={e => setFileId(e.target.value)}><option value="">Choose an uploaded Word file</option>{docs.map(f => <option key={f._id} value={f._id}>{f.filename}</option>)}</select>
              <button style={btn(false, true)} disabled={busy || !fileId} onClick={() => run({ fileId })}>Check the file</button>
            </>)}
            {g && <button style={{ ...btn(false, true), marginLeft: 'auto' }} disabled={busy} onClick={() => run({})} title="Compare the stored text again with everything checked since">Check again</button>}
          </div>
        </div>
      )}
    </Section>
  )
}

// ── CAS: experiences against the three strands and seven outcomes ──
const BLANK_X = { title: '', description: '', strands: [], outcomes: [], stages: [], startDate: '', endDate: '', hours: '', supervisorName: '', supervisorContact: '', isProject: false, reflection: '', status: 'planned' }
function CasPanel({ p, id, student, staff, locked, busy, act }) {
  const [form, setForm] = useState(null)
  const cas = p.cas || { outcomes: {}, strands: {}, outcomesMet: 0, outcomesTotal: 7 }
  const toggle = (k, v) => setForm(x => ({ ...x, [k]: x[k].includes(v) ? x[k].filter(y => y !== v) : [...x[k], v] }))
  const save = () => act(() => (form._id ? api.patch(`/ib/projects/${id}/experiences/${form._id}`, form) : api.post(`/ib/projects/${id}/experiences`, form)).then(() => setForm(null)), 'Experience saved.')
  const chip = (on) => ({ padding: '6px 11px', borderRadius: 99, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', border: `1.5px solid ${on ? C.cr : C.line}`, background: on ? '#FBF0F2' : '#fff', color: on ? C.cr : C.sl })
  return (
    <Section title="CAS experiences" right={<span style={{ fontSize: 13, fontWeight: 800, color: cas.outcomesMet === cas.outcomesTotal ? C.green : C.amber }}>{cas.outcomesMet} of {cas.outcomesTotal} outcomes evidenced</span>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(260px,100%),1fr))', gap: 8, marginBottom: 12 }}>
        {CAS_OUTCOMES.map((o, i) => (
          <div key={o.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, color: C.sl, padding: '7px 9px', borderRadius: 9, background: cas.outcomes[o.key] ? '#F6FBF7' : C.bone }}>
            <span style={{ color: cas.outcomes[o.key] ? C.green : C.mut, fontWeight: 900 }}>{cas.outcomes[o.key] ? '✓' : i + 1}</span><span>{o.label}{cas.outcomes[o.key] ? ` (${cas.outcomes[o.key]})` : ''}</span>
          </div>
        ))}
      </div>
      <div style={{ ...small, marginBottom: 10 }}>{CAS_STRANDS.map(s => `${s.label}: ${cas.strands[s.key] || 0}`).join(' · ')} · CAS project: {cas.hasProject ? 'recorded' : 'not yet'}. An outcome counts once an experience that claims it is completed.</div>
      {(p.experiences || []).map(x => (
        <div key={x._id} style={{ borderTop: `1px solid ${C.line}`, padding: '10px 0' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 180 }}><div style={{ fontWeight: 700, color: C.ink, fontSize: 14.5 }}>{x.title}{x.isProject ? ' · CAS project' : ''}</div>
              <div style={small}>{(x.strands || []).map(s => labelOf(CAS_STRANDS, s)).join(', ')}{x.startDate ? ` · ${fmtDate(x.startDate)}${x.endDate ? ' to ' + fmtDate(x.endDate) : ''}` : ''}{x.hours ? ` · ${x.hours} hours` : ''}{x.supervisorName ? ` · ${x.supervisorName}` : ''}</div></div>
            <Pill s={x.status} map={XS} />
            {student && !locked && x.status !== 'approved' && <button style={btn(false, true)} onClick={() => setForm({ ...BLANK_X, ...x, startDate: dateIn(x.startDate), endDate: dateIn(x.endDate), hours: x.hours ?? '' })}>Edit</button>}
            {staff && x.status !== 'approved' && <button style={btn(true, true)} disabled={busy} onClick={() => act(() => api.post(`/ib/projects/${id}/experiences/${x._id}/review`, { status: 'approved' }), 'Experience approved.')}>Approve</button>}
            {staff && x.status === 'approved' && <button style={btn(false, true)} disabled={busy} onClick={() => act(() => api.post(`/ib/projects/${id}/experiences/${x._id}/review`, { status: 'completed' }), 'Reopened.')}>Reopen</button>}
          </div>
          {x.description && <div style={{ fontSize: 13.5, color: C.sl, lineHeight: 1.55, marginTop: 4 }}>{x.description}</div>}
          {(x.outcomes || []).length > 0 && <div style={{ ...small, marginTop: 4 }}>Outcomes: {x.outcomes.map(o => CAS_OUTCOMES.findIndex(y => y.key === o) + 1).sort().join(', ')}{(x.stages || []).length > 0 ? ` · Stages: ${CAS_STAGES.filter(s => x.stages.includes(s.key)).map(s => s.label).join(', ')}` : ''}</div>}
          {x.reflection && <div style={{ fontSize: 13.5, color: C.sl, lineHeight: 1.55, marginTop: 4, borderLeft: `3px solid ${C.gold}`, paddingLeft: 10, whiteSpace: 'pre-wrap' }}>{x.reflection}</div>}
        </div>
      ))}
      {!p.experiences?.length && <div style={small}>No experiences recorded yet.</div>}
      {student && !locked && !form && <button style={{ ...btn(true, true), marginTop: 10 }} onClick={() => setForm({ ...BLANK_X })}>Add an experience</button>}
      {form && (
        <div style={{ border: `1.5px solid ${C.gold}`, borderRadius: 12, padding: 14, marginTop: 12, display: 'grid', gap: 10 }}>
          <input style={inp} placeholder="Title, e.g. Weekly swimming coaching for juniors" value={form.title} onChange={e => setForm(x => ({ ...x, title: e.target.value }))} />
          <textarea style={{ ...inp, minHeight: 60 }} placeholder="What will you do, and why?" value={form.description} onChange={e => setForm(x => ({ ...x, description: e.target.value }))} />
          <div><div style={{ ...small, fontWeight: 700, marginBottom: 5 }}>Strands</div><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{CAS_STRANDS.map(s => <button key={s.key} type="button" style={chip(form.strands.includes(s.key))} onClick={() => toggle('strands', s.key)}>{s.label}</button>)}</div></div>
          <div><div style={{ ...small, fontWeight: 700, marginBottom: 5 }}>Learning outcomes this experience shows</div><div style={{ display: 'grid', gap: 5 }}>{CAS_OUTCOMES.map((o, i) => <label key={o.key} style={{ fontSize: 13.5, color: C.sl, display: 'flex', gap: 8 }}><input type="checkbox" checked={form.outcomes.includes(o.key)} onChange={() => toggle('outcomes', o.key)} />{i + 1}. {o.label}</label>)}</div></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 8 }}>
            <label><div style={small}>Start</div><input type="date" style={inp} value={form.startDate} onChange={e => setForm(x => ({ ...x, startDate: e.target.value }))} /></label>
            <label><div style={small}>End</div><input type="date" style={inp} value={form.endDate} onChange={e => setForm(x => ({ ...x, endDate: e.target.value }))} /></label>
            <label><div style={small}>Hours (optional)</div><input type="number" min="0" style={inp} value={form.hours} onChange={e => setForm(x => ({ ...x, hours: e.target.value }))} /></label>
            <label><div style={small}>State</div><select style={inp} value={form.status} onChange={e => setForm(x => ({ ...x, status: e.target.value }))}>{EXPERIENCE_STATUSES.filter(s => s.key !== 'approved').map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
            <label><div style={small}>Adult supervisor (not a parent)</div><input style={inp} value={form.supervisorName} onChange={e => setForm(x => ({ ...x, supervisorName: e.target.value }))} /></label>
            <label><div style={small}>Their phone or email</div><input style={inp} value={form.supervisorContact} onChange={e => setForm(x => ({ ...x, supervisorContact: e.target.value }))} /></label>
          </div>
          <div><div style={{ ...small, fontWeight: 700, marginBottom: 5 }}>CAS stages completed so far (for a series of experiences or the CAS project)</div><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{CAS_STAGES.map(s => <button key={s.key} type="button" style={chip((form.stages || []).includes(s.key))} onClick={() => setForm(x => ({ ...x, stages: (x.stages || []).includes(s.key) ? x.stages.filter(y => y !== s.key) : [...(x.stages || []), s.key] }))}>{s.label}</button>)}</div></div>
          <label style={{ fontSize: 13.5, color: C.sl, display: 'flex', gap: 8 }}><input type="checkbox" checked={form.isProject} onChange={e => setForm(x => ({ ...x, isProject: e.target.checked }))} />This is my CAS project (collaborative, a month or more)</label>
          <textarea style={{ ...inp, minHeight: 80 }} placeholder="Reflection: what happened, what you learned, what was hard" value={form.reflection} onChange={e => setForm(x => ({ ...x, reflection: e.target.value }))} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button style={btn(true, true)} disabled={busy} onClick={save}>Save experience</button><button style={btn(false, true)} onClick={() => setForm(null)}>Cancel</button>
            {form._id && <button style={{ ...btn(false, true), marginLeft: 'auto' }} onClick={() => window.confirm('Delete this experience?') && act(() => api.delete(`/ib/projects/${id}/experiences/${form._id}`).then(() => setForm(null)), 'Deleted.')}>Delete</button>}
          </div>
        </div>
      )}
    </Section>
  )
}

// ── Supervisor and coordinator controls ──
function StaffPanel({ p, id, access, busy, act, patch, teachers, onDeleted, toast }) {
  const [scores, setScores] = useState(p.predicted?.scores || {})
  const [total, setTotal] = useState(p.predicted?.total ?? '')
  const [note, setNote] = useState(p.predicted?.note || '')
  const sum = (p.criteria || []).reduce((n, c) => n + (Number(scores[c.key]) || 0), 0)
  return (<>
    <Section title="Predicted mark" right={<span style={small}>Seen by staff only</span>}>
      {(p.criteria || []).length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(220px,100%),1fr))', gap: 8 }}>
          {p.criteria.map(c => <label key={c.key}><div style={small}>{c.key}. {c.label} (out of {c.max})</div><input type="number" min="0" max={c.max} style={inp} value={scores[c.key] ?? ''} onChange={e => setScores(s => ({ ...s, [c.key]: e.target.value }))} /></label>)}
        </div>
      ) : <label><div style={small}>Mark{p.maxMark ? ` (out of ${p.maxMark})` : ''}</div><input type="number" min="0" style={{ ...inp, maxWidth: 160 }} value={total} onChange={e => setTotal(e.target.value)} /></label>}
      <textarea style={{ ...inp, minHeight: 60, marginTop: 8 }} placeholder="Why this mark, and what would raise it" value={note} onChange={e => setNote(e.target.value)} />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <button style={btn(true, true)} disabled={busy} onClick={() => act(() => api.put(`/ib/projects/${id}/predicted`, { scores, total, note }), 'Predicted mark saved.')}>Save predicted mark</button>
        {(p.criteria || []).length > 0 && <span style={{ fontSize: 13.5, fontWeight: 800, color: C.ink }}>{sum} of {p.maxMark}</span>}
        {p.predicted?.at && <span style={small}>Last saved {fmtDate(p.predicted.at)} by {p.predicted.byName}</span>}
      </div>
    </Section>
    <Section title="Deadline and state">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 8, alignItems: 'end' }}>
        <label><div style={small}>Final deadline</div><input type="date" style={inp} value={dateIn(p.dueDate)} onChange={e => patch({ dueDate: e.target.value || null }, 'Deadline saved.')} /></label>
        <label><div style={small}>Level</div><select style={inp} value={p.level || ''} onChange={e => patch({ level: e.target.value }, 'Level saved.')}>{LEVELS.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}</select></label>
        <label><div style={small}>Exam session</div><input style={inp} defaultValue={p.session} placeholder="e.g. May 2027" onBlur={e => e.target.value !== (p.session || '') && patch({ session: e.target.value }, 'Session saved.')} /></label>
        {access === 'coordinator' && <label><div style={small}>Supervisor</div><select style={inp} value={p.supervisor || ''} onChange={e => patch({ supervisorId: e.target.value || null }, 'Supervisor changed.')}><option value="">No supervisor</option>{teachers.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</select></label>}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        {p.status !== 'complete' ? <button style={btn(true, true)} disabled={busy} onClick={() => window.confirm('Mark this project complete? The student will no longer be able to change it.') && patch({ status: 'complete' }, 'Marked complete.')}>Mark complete</button>
          : <button style={btn(false, true)} disabled={busy} onClick={() => patch({ status: 'in_progress' }, 'Reopened.')}>Reopen the project</button>}
        {access === 'coordinator' && <button style={{ ...btn(false, true), marginLeft: 'auto', color: C.red }} disabled={busy} onClick={() => window.confirm(`Delete ${p.studentName}'s ${p.name} and all its files? This cannot be undone.`) && api.delete('/ib/projects/' + id).then(() => { toast?.ok?.('Project deleted.'); onDeleted() }).catch(e => toast?.error?.(errOf(e, 'Could not delete.')))}>Delete project</button>}
      </div>
    </Section>
  </>)
}
