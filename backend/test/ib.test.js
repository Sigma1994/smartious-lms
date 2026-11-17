const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const C = require('../src/constants/ib')
const L = require('../src/lib/ib')

const tpl = (key) => C.DEFAULT_TEMPLATES.find(t => t.key === key)
const day = (s) => new Date(s + 'T00:00:00Z')

test('the website and the server agree on every list of keys', async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '../../frontend/src/data/ib.js')).href)
  const keys = (l) => l.map(x => x.key)
  assert.deepStrictEqual(keys(F.PROGRAMMES), C.PROGRAMMES)
  assert.deepStrictEqual(keys(F.KINDS), C.KINDS)
  assert.deepStrictEqual(keys(F.PROJECT_STATUSES), C.PROJECT_STATUSES)
  assert.deepStrictEqual(keys(F.MILESTONE_STATUSES), C.MILESTONE_STATUSES)
  assert.deepStrictEqual(keys(F.FILE_KINDS), C.FILE_KINDS)
  assert.deepStrictEqual(keys(F.CAS_STRANDS), C.CAS_STRANDS)
  assert.deepStrictEqual(keys(F.CAS_OUTCOMES), C.CAS_OUTCOMES)
  assert.deepStrictEqual(keys(F.CAS_STAGES), C.CAS_STAGES)
  assert.deepStrictEqual(keys(F.EXPERIENCE_STATUSES), C.EXPERIENCE_STATUSES)
  assert.deepStrictEqual(keys(F.MARKED_BY), C.MARKED_BY)
  assert.deepStrictEqual(keys(F.EE_PATHWAYS), C.EE_PATHWAYS)
  assert.deepStrictEqual(keys(F.EE_FRAMEWORKS), C.EE_FRAMEWORKS)
  for (const c of ['IBDP', 'IB Diploma (DP)', 'IBMYP', 'IB Middle Years (MYP)', 'CambridgeIGCSE', '', ['IBDP']]) assert.strictEqual(F.programmeOf(c), L.programmeOf(c))
})

test('a student is placed in the Diploma or Middle Years programme from the curriculum', () => {
  assert.strictEqual(L.programmeOf('IBDP'), 'DP')
  assert.strictEqual(L.programmeOf('IB Middle Years (MYP)'), 'MYP')
  assert.strictEqual(L.programmeOf('CambridgeALevel'), '')
  assert.strictEqual(L.programmeOf(undefined), '')
})

test('every starting template is valid and covers the Diploma core, Visual Arts and the MYP projects', () => {
  for (const t of C.DEFAULT_TEMPLATES) assert.deepStrictEqual(L.cleanTemplate(t).errors, [], t.key)
  assert.strictEqual(new Set(C.DEFAULT_TEMPLATES.map(t => t.key)).size, C.DEFAULT_TEMPLATES.length)
  for (const k of ['dp_ee', 'dp_tok_exhibition', 'dp_tok_essay', 'dp_cas', 'dp_ia', 'dp_va_portfolio', 'dp_va_connections', 'dp_va_artist_project', 'dp_va_artworks', 'myp_personal_project', 'myp_community_project']) assert.ok(tpl(k), k)
  assert.strictEqual(tpl('dp_ee').wordLimit, 4000)
  assert.strictEqual(tpl('dp_ee').criteria.reduce((n, c) => n + c.max, 0), 30)
  assert.strictEqual(tpl('dp_tok_exhibition').wordLimit, 950)
  assert.strictEqual(tpl('dp_tok_essay').wordLimit, 1600)
  assert.strictEqual(tpl('dp_va_artworks').features.selectCount, 5)
  assert.strictEqual(tpl('dp_ia_sciences').maxMark, 24)
  assert.strictEqual(tpl('myp_personal_project').maxMark, 24)
})

test('a template typed by the coordinator: criteria as "A | Planning | 8", milestones one per line', () => {
  const { update, errors } = L.cleanTemplate({ name: 'History IA', programme: 'DP', kind: 'ia', wordLimit: '2200',
    criteria: 'A | Identification and evaluation of sources | 6\nB | Investigation | 15\nC | Reflection | 4\nbroken line',
    milestones: '1. Question\n- Sources\n• Draft\n\nFinal', features: { researchQuestion: true, selectCount: 'x' } })
  assert.deepStrictEqual(errors, [])
  assert.strictEqual(update.maxMark, 25)
  assert.deepStrictEqual(update.milestones.map(m => m.label), ['Question', 'Sources', 'Draft', 'Final'])
  assert.deepStrictEqual(update.milestones.map(m => m.key), ['m1', 'm2', 'm3', 'm4'])
  assert.strictEqual(update.features.researchQuestion, true)
  assert.strictEqual(update.features.selectCount, 0)
  assert.ok(L.cleanTemplate({ name: '', milestones: '' }).errors.length >= 3)
})

test('a project copies its template, with the level, subject and dates it was assigned with', () => {
  const s = L.snapshot(tpl('dp_ia_sciences'), { level: 'HL', subjectName: 'Chemistry', dueDate: '2027-02-15', milestoneDates: { m1: '2026-12-01' } })
  assert.strictEqual(s.name, 'Sciences IA: Scientific Investigation')
  assert.strictEqual(s.level, 'HL')
  assert.strictEqual(s.subjectName, 'Chemistry')
  assert.strictEqual(s.milestones.length, tpl('dp_ia_sciences').milestones.length)
  assert.ok(s.milestones.every(m => m.status === 'todo'))
  assert.strictEqual(s.milestones[0].dueDate.toISOString().slice(0, 10), '2026-12-01')
  assert.strictEqual(s.milestones[1].dueDate, null)
  // The Connections Study is Standard Level only, whatever was typed.
  assert.strictEqual(L.snapshot(tpl('dp_va_connections'), {}).level, 'SL')
})

test('progress, late steps and the next deadline', () => {
  const p = { status: 'in_progress', wordLimit: 4000, wordCount: 4100, dueDate: day('2027-03-01'), milestones: [
    { key: 'm1', label: 'Topic', status: 'approved', dueDate: day('2026-10-01') },
    { key: 'm2', label: 'Question', status: 'submitted', dueDate: day('2026-11-10') },
    { key: 'm3', label: 'Draft', status: 'todo', dueDate: day('2026-12-20') },
  ] }
  assert.deepStrictEqual(L.progress(p), { done: 1, total: 3, pct: 33 })
  const f = L.flags(p, new Date('2026-11-17T09:00:00Z'))
  assert.strictEqual(f.overdue, true)
  assert.strictEqual(f.late, 1)
  assert.strictEqual(f.waiting, 1)
  assert.strictEqual(f.overLimit, true)
  assert.strictEqual(f.nextDue.key, 'm2')
  // Work due today is not late until tomorrow; a complete project is never overdue.
  assert.strictEqual(L.flags({ milestones: [{ key: 'm1', status: 'todo', dueDate: day('2026-11-17') }] }, new Date('2026-11-17T22:00:00Z')).overdue, false)
  assert.strictEqual(L.flags({ ...p, status: 'complete' }, new Date('2027-06-01T00:00:00Z')).overdue, false)
})

test('a project\'s state follows its milestones; only staff make it complete', () => {
  const ms = (...s) => s.map((status, i) => ({ key: 'm' + i, status }))
  assert.strictEqual(L.deriveStatus({ milestones: ms('todo', 'todo') }), 'not_started')
  assert.strictEqual(L.deriveStatus({ title: 'My essay', milestones: ms('todo', 'todo') }), 'in_progress')
  assert.strictEqual(L.deriveStatus({ milestones: ms('approved', 'changes', 'todo') }), 'returned')
  assert.strictEqual(L.deriveStatus({ milestones: ms('approved', 'approved', 'submitted') }), 'submitted')
  assert.strictEqual(L.deriveStatus({ milestones: ms('approved', 'approved') }), 'in_progress')
  assert.strictEqual(L.deriveStatus({ status: 'complete', milestones: ms('todo') }), 'complete')
})

test('CAS: outcomes count only from experiences that are completed or approved', () => {
  const s = L.casSummary({ experiences: [
    { status: 'approved', strands: ['service'], outcomes: ['collaboration', 'global'], isProject: true },
    { status: 'completed', strands: ['activity'], outcomes: ['commitment', 'collaboration'] },
    { status: 'planned', strands: ['creativity'], outcomes: ['strengths', 'ethics'] },
  ] })
  assert.strictEqual(s.outcomesMet, 3)
  assert.strictEqual(s.outcomesTotal, 7)
  assert.strictEqual(s.outcomes.collaboration, 2)
  assert.strictEqual(s.outcomes.strengths, 0)
  assert.strictEqual(s.strandsCovered, 3)
  assert.strictEqual(s.hasProject, true)
  assert.ok(L.cleanExperience({ title: 'Beach clean', strands: [] }).errors.some(e => /strand/.test(e)))
  assert.ok(L.cleanExperience({ title: 'x', strands: ['service'], startDate: '2026-05-02', endDate: '2026-05-01' }).errors.some(e => /end date/.test(e)))
  assert.deepStrictEqual(L.cleanExperience({ title: 'Beach clean', strands: ['service', 'nonsense'], outcomes: ['global', 'x'] }).update.outcomes, ['global'])
})

test('a predicted mark stays within each criterion', () => {
  const { scores, total } = L.cleanScores(tpl('dp_ee').criteria, { A: 5, B: 9, C: '4', D: -2, Z: 3 })
  assert.deepStrictEqual(scores, { A: 5, B: 6, C: 4, D: 0 })
  assert.strictEqual(total, 15)
  assert.strictEqual(L.cleanScores(tpl('dp_ee').criteria, {}).total, null)
})

test('words, uploads and file ownership', () => {
  assert.strictEqual(L.countWords('  To what extent   does light\nintensity matter?  '), 7)
  assert.strictEqual(L.countWords(''), 0)
  assert.strictEqual(L.checkUpload({ mimeType: 'application/pdf', fileSize: 5e6 }), '')
  assert.strictEqual(L.checkUpload({ mimeType: 'image/jpeg', fileSize: 8e6 }), '')
  assert.strictEqual(L.checkUpload({ mimeType: 'video/mp4', fileSize: 300e6 }), '')
  assert.match(L.checkUpload({ mimeType: 'application/zip', fileSize: 1e6 }), /not accepted/)
  assert.match(L.checkUpload({ mimeType: 'image/png', fileSize: 30e6 }), /too large/)
  const key = L.uploadKey('6a0000000000000000000001', 'Draft 2 (final).DOCX')
  assert.match(key, /^ib\/6a0000000000000000000001\/[0-9a-f-]{36}-draft-2-final-.docx$/)
  assert.strictEqual(L.ownsKey('6a0000000000000000000001', key), true)
  assert.strictEqual(L.ownsKey('6a0000000000000000000002', key), false)
})

test('the Extended Essay template follows the 2027 guide', () => {
  const ee = tpl('dp_ee')
  assert.strictEqual(ee.wordLimit, 4000)
  assert.strictEqual(ee.features.reflectionLimit, 500)
  assert.strictEqual(ee.features.meetings, 3)
  assert.strictEqual(ee.features.pathway, true)
  assert.deepStrictEqual(ee.criteria.map(c => c.key + ' ' + c.label), ['A Framework for the essay', 'B Knowledge and understanding', 'C Analysis and line of argument', 'D Discussion and evaluation', 'E Reflection'])
  assert.strictEqual(ee.milestones.filter(m => /reflection session/i.test(m.label)).length, 3)
  assert.match(ee.milestones[ee.milestones.length - 2].label, /viva voce/)
  assert.strictEqual(C.EE_FRAMEWORKS.length, 5)
  assert.deepStrictEqual(ee.criteria.map(c => c.max), [6, 6, 6, 8, 4])
  assert.strictEqual(ee.maxMark, 30)
  assert.ok(ee.guidance.length <= 3000, 'guidance fits the template field')
  assert.match(ee.guidance, /one full draft only/)
  assert.deepStrictEqual(L.cleanTemplate(ee).errors, [])
  assert.strictEqual(L.cleanFeatures(ee.features).pathway, true)
})

test('CAS follows the guide: seven outcomes, five stages, three interviews', () => {
  const cas = tpl('dp_cas')
  assert.strictEqual(C.CAS_OUTCOMES.length, 7)
  assert.deepStrictEqual(C.CAS_STAGES, ['investigation', 'preparation', 'action', 'reflection', 'demonstration'])
  assert.strictEqual(cas.milestones.filter(m => /interview/i.test(m.label)).length, 3)
  assert.ok(cas.guidance.length <= 3000)
  assert.match(cas.guidance, /at least 18 months/)
  assert.deepStrictEqual(L.cleanExperience({ title: 'Reading club', strands: ['service'], stages: ['action', 'nonsense', 'action'] }).update.stages, ['action'])
})

test('art and design are covered: DP Visual Arts and Design Technology, MYP Arts and Design', () => {
  for (const k of ['dp_va_portfolio', 'dp_va_connections', 'dp_va_artist_project', 'dp_va_artworks', 'dp_va_artworks_hl', 'dp_ia_design_technology', 'myp_arts_eportfolio', 'myp_design_eportfolio']) {
    assert.ok(tpl(k), k)
    assert.strictEqual(L.cleanFeatures(tpl(k).features).gallery, true, k + ' has a gallery')
    assert.ok(tpl(k).guidance.length <= 3000, k)
  }
  assert.strictEqual(tpl('dp_ia_design_technology').wordLimit, 3500)
  assert.strictEqual(L.cleanTemplate(tpl('dp_ia_design_technology')).update.maxMark, 33)
  assert.deepStrictEqual(tpl('dp_ia_design_technology').criteria.map(c => c.max), [9, 6, 6, 6, 6])
  assert.match(tpl('dp_ia_design_technology').guidance, /35 A4 pages/)
  assert.deepStrictEqual(tpl('myp_design_eportfolio').criteria.map(c => c.label), ['Inquiring and analysing', 'Developing ideas', 'Creating the solution', 'Evaluating'])
  assert.strictEqual(tpl('myp_arts_eportfolio').maxMark, 32)
})

test('Visual Arts follows the 2027 subject brief at each level', () => {
  const row = (k) => { const t = L.cleanTemplate(tpl(k)).update; return [t.level, t.maxMark, t.wordLimit] }
  assert.deepStrictEqual(row('dp_va_portfolio'), ['', 32, 3000])
  assert.deepStrictEqual(row('dp_va_connections'), ['SL', 24, 2500])
  assert.deepStrictEqual(row('dp_va_artist_project'), ['HL', 40, 2500])
  assert.deepStrictEqual(row('dp_va_artworks'), ['SL', 32, null])
  assert.deepStrictEqual(row('dp_va_artworks_hl'), ['HL', 40, null])
  const sl = L.cleanFeatures(tpl('dp_va_artworks').features), hl = L.cleanFeatures(tpl('dp_va_artworks_hl').features)
  assert.deepStrictEqual([sl.selectCount, sl.selectFrom, sl.rationaleLimit, sl.artworkTexts], [5, 0, 700, false])
  assert.deepStrictEqual([hl.selectCount, hl.selectFrom, hl.rationaleLimit, hl.artworkTexts, hl.artworkTextLimit], [5, 8, 700, true, 1000])
  // The marks at each level: SL 32 + 24 + 32, HL 32 + 40 + 40.
  assert.match(tpl('dp_va_portfolio').guidance, /up to 15 screens/)
  assert.match(tpl('dp_va_artist_project').guidance, /100 words maximum/)
})

test('the sciences investigation follows the 2025 syllabus', () => {
  const t = tpl('dp_ia_sciences')
  assert.strictEqual(t.wordLimit, 3000)
  assert.deepStrictEqual(t.criteria.map(c => [c.label, c.max]), [['Research design', 6], ['Data analysis', 6], ['Conclusion', 6], ['Evaluation', 6]])
  assert.match(t.guidance, /group of up to three/)
  assert.ok(t.guidance.length <= 3000)
})

test('the mathematics exploration follows the teacher support material', () => {
  const t = tpl('dp_ia_maths')
  assert.deepStrictEqual(t.criteria.map(c => c.max), [4, 4, 3, 3, 6])
  assert.strictEqual(t.maxMark, 20)
  assert.match(t.guidance, /12 to 20 pages/)
  assert.match(t.guidance, /one draft only/)
  assert.ok(t.guidance.length <= 3000)
})

test('the Personal Project follows the current guide', () => {
  const t = tpl('myp_personal_project')
  assert.deepStrictEqual(t.criteria.map(c => [c.label, c.max]), [['Planning', 8], ['Applying skills', 8], ['Reflecting', 8]])
  assert.match(t.guidance, /about 25 hours/)
  assert.match(t.guidance, /learning goal/)
  assert.strictEqual(t.milestones.filter(m => /meeting with the supervisor/.test(m.label)).length, 3)
  assert.ok(t.guidance.length <= 3000)
})

test('the Community Project follows the projects guide', () => {
  const t = tpl('myp_community_project')
  assert.deepStrictEqual(t.criteria.map(c => c.label), ['Investigating', 'Planning', 'Taking action', 'Reflecting'])
  assert.match(t.guidance, /group of up to three/)
  assert.match(t.guidance, /6 to 10 minutes/)
  assert.match(t.guidance, /no more than 10/)
  assert.ok(t.guidance.length <= 3000)
  assert.deepStrictEqual(L.cleanTemplate(t).errors, [])
})
