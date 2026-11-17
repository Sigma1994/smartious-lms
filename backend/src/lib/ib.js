/**
 * lib/ib.js — the rules of the IB Projects module, kept free of the
 * database so they can be tested (test/ib.test.js).
 *
 *   programmeOf(curriculum)            → 'DP' | 'MYP' | ''   from a student's curriculum
 *   countWords(text)                   → words, as an examiner would count them
 *   checkUpload({ mimeType, fileSize }) → error message or ''
 *   uploadKey(projectId, fileName)     → ib/<projectId>/<uuid>-<name>
 *   cleanTemplate(body)                → { update, errors }
 *   snapshot(template, opts)           → the fields a new project copies from its template
 *   progress(project)                  → { done, total, pct }   milestones approved
 *   flags(project, now)                → { overdue, nextDue, waiting, overLimit, late }
 *   deriveStatus(project)              → not_started | in_progress | submitted | returned | complete
 *   casSummary(project)                → outcomes met, strands covered, CAS project present
 *   cleanScores(criteria, scores)      → { scores, total }   each mark within its criterion
 */
const crypto = require('crypto')
const {
  PROGRAMMES, KINDS, LEVELS, MARKED_BY, CAS_OUTCOMES, CAS_STRANDS, CAS_STAGES,
  DOC_MIME, IMAGE_MIME, MEDIA_MIME, MAX_BYTES,
} = require('../constants/ib')

const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n)
const num = (v, lo, hi) => { const x = Number(v); return v === '' || v == null || !Number.isFinite(x) ? null : Math.min(hi, Math.max(lo, x)) }
const date = (v) => (v && !isNaN(new Date(v)) ? new Date(v) : null)

function programmeOf(curriculum) {
  const c = [].concat(curriculum || []).join(' ')
  if (/IB\s*DP|IBDP|Diploma \(DP\)|IB Diploma/i.test(c)) return 'DP'
  if (/IB\s*MYP|IBMYP|Middle Years/i.test(c)) return 'MYP'
  return ''
}

const countWords = (text) => (String(text || '').trim().match(/[^\s]+/g) || []).length

function checkUpload({ mimeType, fileSize }) {
  const size = Number(fileSize) || 0
  const group = DOC_MIME.includes(mimeType) ? 'doc' : IMAGE_MIME.includes(mimeType) ? 'image' : MEDIA_MIME.includes(mimeType) ? 'media' : ''
  if (!group) return 'This file type is not accepted. Use PDF, Word, PowerPoint, Excel, an image, or an MP4, MOV or MP3 recording.'
  if (size <= 0 || size > MAX_BYTES[group]) return `This file is too large. The limit is ${Math.round(MAX_BYTES[group] / 1048576)} MB for this kind of file.`
  return ''
}
const safeName = (f) => String(f || 'file').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'file'
const uploadKey = (projectId, fileName) => `ib/${projectId}/${crypto.randomUUID()}-${safeName(fileName)}`
const ownsKey = (projectId, key) => String(key || '').startsWith(`ib/${projectId}/`)

const FEATURES = ['reflections', 'experiences', 'outcomes', 'gallery', 'rationale', 'researchQuestion', 'pathway', 'artworkTexts']
function cleanFeatures(f = {}) {
  const out = {}
  for (const k of FEATURES) out[k] = !!f[k]
  out.reflectionLimit = num(f.reflectionLimit, 0, 5000)
  out.meetings = num(f.meetings, 0, 20) || 0
  out.selectCount = num(f.selectCount, 0, 50) || 0
  out.selectFrom = num(f.selectFrom, 0, 100) || 0            // the selection must be made from at least this many pieces
  out.rationaleLimit = num(f.rationaleLimit, 0, 10000)
  out.artworkTextLimit = num(f.artworkTextLimit, 0, 10000)   // across the texts of the selected pieces
  return out
}

/** What the coordinator typed for a template, cleaned, with every error that stops it being saved. */
function cleanTemplate(body = {}) {
  const errors = []
  const lines = (v) => (Array.isArray(v) ? v.map(x => (x && typeof x === 'object' ? x.label : x)) : String(v || '').split('\n'))
    .map(x => str(String(x || '').replace(/^[\s•*\d.)-]+/, ''), 160)).filter(Boolean).slice(0, 30)
  const criteria = (Array.isArray(body.criteria) ? body.criteria : String(body.criteria || '').split('\n').map(l => {
    // "A | Planning | 8", one per line
    const [key, label, max] = l.split('|').map(x => x.trim())
    return { key, label, max }
  })).map(c => ({ key: str(c && c.key, 12), label: str(c && c.label, 120), max: num(c && c.max, 1, 100) }))
    .filter(c => c.key && c.label && c.max).filter((c, i, a) => a.findIndex(x => x.key === c.key) === i).slice(0, 12)
  const update = {
    name: str(body.name, 120),
    programme: PROGRAMMES.includes(body.programme) ? body.programme : undefined,
    kind: KINDS.includes(body.kind) ? body.kind : undefined,
    level: LEVELS.includes(body.level) ? body.level : '',
    weighting: str(body.weighting, 80),
    wordLimit: num(body.wordLimit, 1, 100000),
    markedBy: MARKED_BY.includes(body.markedBy) ? body.markedBy : 'teacher',
    criteria,
    maxMark: criteria.length ? criteria.reduce((n, c) => n + c.max, 0) : num(body.maxMark, 1, 1000),
    milestones: lines(body.milestones).map((label, i) => ({ key: 'm' + (i + 1), label })),
    features: cleanFeatures(body.features),
    guidance: str(body.guidance, 3000),
    active: body.active !== false,
  }
  if (!update.name) errors.push('Give the template a name.')
  if (!update.programme) errors.push('Choose the programme: Diploma or Middle Years.')
  if (!update.kind) errors.push('Choose what kind of work this is.')
  if (!update.milestones.length) errors.push('List at least one milestone, one per line.')
  return { update, errors }
}

/** The fields a project copies from its template, so a later edit to the template does not rewrite work in progress. */
function snapshot(t, { level = '', subjectName = '', dueDate = null, milestoneDates = {} } = {}) {
  return {
    templateKey: t.key || '', name: t.name, programme: t.programme, kind: t.kind,
    level: LEVELS.includes(level) && level ? level : (t.level || ''), subjectName: str(subjectName, 120),
    weighting: t.weighting || '', wordLimit: t.wordLimit || null, markedBy: t.markedBy || 'teacher', maxMark: t.maxMark || null,
    criteria: (t.criteria || []).map(c => ({ key: c.key, label: c.label, max: c.max })),
    features: cleanFeatures(t.features), guidance: t.guidance || '',
    dueDate: date(dueDate),
    milestones: (t.milestones || []).map(m => ({ key: m.key, label: m.label, dueDate: date(milestoneDates[m.key]), status: 'todo' })),
  }
}

function progress(p) {
  const all = p.milestones || []
  const done = all.filter(m => m.status === 'approved').length
  return { done, total: all.length, pct: all.length ? Math.round(100 * done / all.length) : 0 }
}

/** The whole closing day counts: work due on the 20th is late from the 21st. */
const isPast = (d, now) => !!d && new Date(d).getTime() + 86400000 <= now.getTime()

function flags(p, now = new Date()) {
  const open = (p.milestones || []).filter(m => m.status !== 'approved')
  const lateSteps = open.filter(m => isPast(m.dueDate, now))
  const next = open.filter(m => m.dueDate).sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0] || null
  const finished = p.status === 'complete'
  return {
    overdue: !finished && (lateSteps.length > 0 || (isPast(p.dueDate, now) && p.status !== 'submitted')),
    late: lateSteps.length,
    nextDue: next ? { key: next.key, label: next.label, dueDate: next.dueDate } : null,
    waiting: (p.milestones || []).filter(m => m.status === 'submitted').length,   // steps waiting for the supervisor
    overLimit: !!p.wordLimit && (p.wordCount || 0) > p.wordLimit,
  }
}

/** The project's state follows its milestones; "complete" is only ever set by staff. */
function deriveStatus(p) {
  if (p.status === 'complete') return 'complete'
  const all = p.milestones || []
  const touched = all.some(m => m.status !== 'todo') || (p.files || []).length > 0 || (p.reflections || []).length > 0 || (p.experiences || []).length > 0 || !!p.title
  if (!touched) return 'not_started'
  const last = all[all.length - 1]
  if (last && last.status === 'submitted') return 'submitted'
  if (all.some(m => m.status === 'changes')) return 'returned'
  return 'in_progress'
}

function casSummary(p) {
  const xs = (p.experiences || []).filter(x => x.status === 'completed' || x.status === 'approved')
  const outcomes = Object.fromEntries(CAS_OUTCOMES.map(k => [k, xs.filter(x => (x.outcomes || []).includes(k)).length]))
  const strands = Object.fromEntries(CAS_STRANDS.map(k => [k, (p.experiences || []).filter(x => (x.strands || []).includes(k)).length]))
  return {
    outcomes, strands,
    outcomesMet: CAS_OUTCOMES.filter(k => outcomes[k] > 0).length, outcomesTotal: CAS_OUTCOMES.length,
    strandsCovered: CAS_STRANDS.filter(k => strands[k] > 0).length,
    hasProject: (p.experiences || []).some(x => x.isProject),
    experiences: (p.experiences || []).length,
  }
}

function cleanScores(criteria = [], scores = {}) {
  const out = {}
  for (const c of criteria) {
    const v = num(scores && scores[c.key], 0, c.max)
    if (v != null) out[c.key] = Math.round(v)
  }
  const total = Object.values(out).reduce((a, b) => a + b, 0)
  return { scores: out, total: Object.keys(out).length ? total : null }
}

function cleanExperience(body = {}) {
  const errors = []
  const pick = (v, allowed) => (Array.isArray(v) ? v : []).filter(x => allowed.includes(x)).filter((x, i, a) => a.indexOf(x) === i)
  const update = {
    title: str(body.title, 160), description: str(body.description, 3000),
    strands: pick(body.strands, CAS_STRANDS), outcomes: pick(body.outcomes, CAS_OUTCOMES), stages: pick(body.stages, CAS_STAGES),
    startDate: date(body.startDate), endDate: date(body.endDate),
    hours: num(body.hours, 0, 2000), supervisorName: str(body.supervisorName, 120), supervisorContact: str(body.supervisorContact, 160),
    isProject: !!body.isProject, reflection: str(body.reflection, 6000),
  }
  if (!update.title) errors.push('Give the experience a title.')
  if (!update.strands.length) errors.push('Choose at least one strand: creativity, activity or service.')
  if (update.startDate && update.endDate && update.endDate < update.startDate) errors.push('The end date is before the start date.')
  return { update, errors }
}

module.exports = { programmeOf, countWords, checkUpload, uploadKey, ownsKey, cleanTemplate, cleanFeatures, snapshot, progress, flags, deriveStatus, casSummary, cleanScores, cleanExperience, str, num, date }
