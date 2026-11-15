const test = require('node:test')
const assert = require('node:assert')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const C = require('../src/constants/careers')
const { checkUpload, uploadKey, cleanApplication, flags, avgScore, cleanDetails, ref } = require('../src/lib/careers')

const ID = '6a0000000000000000000001'
const doc = (category) => ({ category, file: { key: `careers/${ID}/documents/x-${category}.pdf`, filename: category + '.pdf', mimeType: 'application/pdf', sizeBytes: 1000 } })
const full = (over = {}) => ({
  firstName: 'Amina', lastName: 'Otieno', email: 'amina@example.com', phone: '+254700000000', country: 'Kenya',
  position: 'online_teacher', subjects: ['Chemistry'], curricula: ['Cambridge IGCSE'], yearsExperience: 6,
  documents: C.REQUIRED_DOCS.map(doc),
  demoLesson: { url: 'https://youtu.be/abc', topic: 'Moles' },
  consents: { accurate: true, safeguarding: true, data: true },
  ...over,
})

test('a complete teaching application passes', () => {
  const { errors, update } = cleanApplication(full(), ID)
  assert.deepStrictEqual(errors, [])
  assert.strictEqual(update.documents.length, C.REQUIRED_DOCS.length)
  assert.deepStrictEqual(flags(update), { docsComplete: true, hasDemo: true, missingDocs: [], pendingDocs: [] })
})

test('teaching applications need subjects, documents and a demo lesson', () => {
  const { errors } = cleanApplication(full({ subjects: [], documents: [], demoLesson: {} }), ID)
  assert.ok(errors.some(e => /subject/i.test(e)))
  assert.ok(errors.some(e => /Upload these documents/.test(e)))
  assert.ok(errors.some(e => /demo lesson/i.test(e)))
})

test('licence, police clearance and safeguarding may be "in progress"; the CV may not', () => {
  const docs = C.REQUIRED_DOCS.filter(k => !C.PENDING_OK.includes(k)).map(doc)
    .concat(C.PENDING_OK.map(category => ({ category, pending: true })))
  const ok = cleanApplication(full({ documents: docs }), ID)
  assert.deepStrictEqual(ok.errors, [])
  assert.strictEqual(flags(ok.update).docsComplete, false)
  assert.deepStrictEqual(flags(ok.update).pendingDocs.sort(), [...C.PENDING_OK].sort())
  const bad = cleanApplication(full({ documents: C.REQUIRED_DOCS.filter(k => k !== 'cv').map(doc).concat([{ category: 'cv', pending: true }]) }), ID)
  assert.ok(bad.errors.some(e => /CV/.test(e)))
})

test('files must belong to this application', () => {
  const stolen = { category: 'cv', file: { key: 'careers/someoneelse/documents/cv.pdf' } }
  const { update } = cleanApplication(full({ documents: [stolen] }), ID)
  assert.strictEqual(update.documents.length, 0)
})

test('non-teaching roles need no demo lesson, subjects or teaching documents', () => {
  const { errors } = cleanApplication(full({ position: 'non_teaching', roleTitle: 'Admissions officer', subjects: [], curricula: [], demoLesson: {}, yearsExperience: '', documents: C.REQUIRED_DOCS_STAFF.map(doc) }), ID)
  assert.deepStrictEqual(errors, [])
  assert.ok(!C.REQUIRED_DOCS_STAFF.includes('professional_certificate') && !C.REQUIRED_DOCS_STAFF.includes('contract'))
})

test('upload rules', () => {
  assert.strictEqual(checkUpload({ kind: 'document', mimeType: 'application/pdf', fileSize: 2e6 }), '')
  assert.match(checkUpload({ kind: 'document', mimeType: 'application/zip', fileSize: 2e6 }), /PDF/)
  assert.match(checkUpload({ kind: 'document', mimeType: 'application/pdf', fileSize: 30e6 }), /15 MB/)
  assert.strictEqual(checkUpload({ kind: 'demo', mimeType: 'video/mp4', fileSize: 500e6 }), '')
  assert.match(checkUpload({ kind: 'demo', mimeType: 'video/mp4', fileSize: 2e9 }), /1 GB/)
  assert.match(uploadKey(ID, 'demo', 'My Lesson (final).MP4'), new RegExp(`^careers/${ID}/demo/[0-9a-f-]{36}-my-lesson-final-.mp4$`))
})

test('review scores average per review, then across reviews', () => {
  assert.strictEqual(avgScore([]), null)
  assert.strictEqual(avgScore([{ scores: { subject_knowledge: 5, pedagogy: 3 } }, { scores: { pedagogy: 2 } }]), 3)
})

test('partnership details are flat and bounded', () => {
  const d = cleanDetails({ boards: ['Cambridge International', 'IB'], capacity: 40, '$where': 'x', nested: { a: 1 }, privateCandidates: 'Yes' })
  assert.deepStrictEqual(d, { boards: ['Cambridge International', 'IB'], capacity: 40, where: 'x', privateCandidates: 'Yes' })
  assert.strictEqual(ref('SMA', 42, new Date('2026-10-28')), 'SMA-2026-0042')
})

test('website and server lists use the same keys', async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '../../frontend/src/data/careers.js')).href)
  const keys = (a) => a.map(x => x.key)
  assert.deepStrictEqual(keys(F.POSITIONS), C.POSITIONS)
  assert.deepStrictEqual(F.TEACHING_POSITIONS, C.TEACHING_POSITIONS)
  assert.deepStrictEqual(keys(F.APPLICATION_STATUSES), C.APPLICATION_STATUSES)
  assert.deepStrictEqual(keys(F.APPLICANT_DOCS), C.APPLICANT_DOCS.map(d => d.key))
  assert.deepStrictEqual(F.APPLICANT_DOCS.filter(d => d.required).map(d => d.key), C.REQUIRED_DOCS)
  assert.deepStrictEqual(F.APPLICANT_DOCS.filter(d => d.staffRequired).map(d => d.key), C.REQUIRED_DOCS_STAFF)
  assert.deepStrictEqual(F.APPLICANT_DOCS.filter(d => d.mayBePending).map(d => d.key), C.PENDING_OK)
  assert.deepStrictEqual(keys(F.REVIEW_CRITERIA), C.REVIEW_CRITERIA)
  assert.deepStrictEqual(keys(F.PARTNERSHIP_TYPES), C.PARTNERSHIP_TYPES)
  assert.deepStrictEqual(keys(F.PARTNERSHIP_STATUSES), C.PARTNERSHIP_STATUSES)
})

test('partner documents: registration, licence and proof of operations are required, and keys must be ours', () => {
  const { partnerUploadKey, signKey, cleanPartnerDocs } = require('../src/lib/careers')
  const up = (category) => { const key = partnerUploadKey(category, 'My Cert.pdf'); return { category, key, sig: signKey(key), filename: 'My Cert.pdf', mimeType: 'application/pdf', sizeBytes: 1000 } }
  const all = C.REQUIRED_PARTNER_DOCS.map(up)
  assert.deepStrictEqual(cleanPartnerDocs(all).missing, [])
  assert.strictEqual(cleanPartnerDocs(all).docs.length, 3)
  assert.deepStrictEqual(cleanPartnerDocs(all.slice(1)).missing, ['registration'])
  const forged = { ...all[0], key: 'partnerships/uploads/x/registration-a.pdf' }
  assert.deepStrictEqual(cleanPartnerDocs([forged, ...all.slice(1)]).missing, ['registration'])
  const relabelled = { ...all[1], category: 'registration' }   // a licence file claimed as the registration
  assert.deepStrictEqual(cleanPartnerDocs([relabelled, all[1], all[2]]).missing, ['registration'])
  assert.match(all[0].key, /^partnerships\/uploads\/[0-9a-f-]{36}\/registration-my-cert.pdf$/)
})

test('partner document lists match on website and server', async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '../../frontend/src/data/careers.js')).href)
  assert.deepStrictEqual(F.PARTNER_DOCS.map(d => d.key), C.PARTNER_DOCS)
  assert.deepStrictEqual(F.PARTNER_DOCS.filter(d => d.required).map(d => d.key), C.REQUIRED_PARTNER_DOCS)
})

// ── Job openings ─────────────────────────────────────────────
const { cleanOpening, isOpenNow, slugify, checkImage, openingImageKey } = require('../src/lib/careers')
const opening = (over = {}) => ({
  title: 'IGCSE Chemistry Teacher (Online)', position: 'online_teacher', employment: 'full_time', workplace: 'remote',
  applicantCountries: 'Kenya, South Africa', summary: 'Teach IGCSE Chemistry live to small classes.',
  description: 'You will teach Cambridge IGCSE Chemistry live online to small classes, mark work and report on progress each term.',
  responsibilities: '- Teach live lessons\n• Mark homework and mocks', requirements: 'A degree in Chemistry\nThree years of IGCSE teaching',
  status: 'open', ...over,
})

test('an opening is cleaned: lists one per line, countries split, bullets removed', () => {
  const { update, errors } = cleanOpening(opening())
  assert.deepStrictEqual(errors, [])
  assert.deepStrictEqual(update.responsibilities, ['Teach live lessons', 'Mark homework and mocks'])
  assert.deepStrictEqual(update.applicantCountries, ['Kenya', 'South Africa'])
  assert.strictEqual(update.status, 'open')
})

test('an opening cannot be published without a description, duties and requirements', () => {
  const { errors } = cleanOpening(opening({ description: 'Short.', responsibilities: '', requirements: '', summary: '' }))
  assert.strictEqual(errors.length, 4)
  assert.deepStrictEqual(cleanOpening(opening({ description: '', responsibilities: '', requirements: '', summary: '', status: 'draft' })).errors, [])
})

test('an on-site opening needs a country; a picture must be one uploaded for openings', () => {
  assert.ok(cleanOpening(opening({ workplace: 'onsite' })).errors.some(e => /country/i.test(e)))
  assert.strictEqual(cleanOpening(opening({ image: { key: 'careers/abc/documents/passport.pdf' } })).update.image.key, '')
  const key = openingImageKey('Poster Final.PNG')
  assert.match(key, /^site-media\/careers\/[0-9a-f-]{36}-poster-final\.png$/)
  assert.strictEqual(cleanOpening(opening({ image: { key, alt: 'A teacher at a laptop' } })).update.image.key, key)
})

test('an opening is listed while published and until the end of its closing day', () => {
  const now = new Date('2026-11-15T12:00:00Z')
  assert.strictEqual(isOpenNow({ status: 'open', closingDate: null }, now), true)
  assert.strictEqual(isOpenNow({ status: 'open', closingDate: new Date('2026-11-15T00:00:00Z') }, now), true)
  assert.strictEqual(isOpenNow({ status: 'open', closingDate: new Date('2026-11-14T00:00:00Z') }, now), false)
  assert.strictEqual(isOpenNow({ status: 'draft' }, now), false)
  assert.strictEqual(isOpenNow({ status: 'closed' }, now), false)
})

test('slugs and picture rules', () => {
  assert.strictEqual(slugify('Maths & Physics Teacher (IGCSE) — Online!'), 'maths-and-physics-teacher-igcse-online')
  assert.strictEqual(checkImage({ mimeType: 'image/webp', fileSize: 2e6 }), '')
  assert.match(checkImage({ mimeType: 'application/pdf', fileSize: 2e6 }), /PNG/)
  assert.match(checkImage({ mimeType: 'image/png', fileSize: 9e6 }), /5 MB/)
})

test('the website and the server agree on opening keys and emailed stages', async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '../../frontend/src/data/careers.js')).href)
  assert.deepStrictEqual(F.OPENING_STATUSES.map(s => s.key), C.OPENING_STATUSES)
  assert.deepStrictEqual(F.OPENING_EMPLOYMENT.map(s => s.key), C.OPENING_EMPLOYMENT)
  assert.deepStrictEqual(F.WORKPLACES.map(s => s.key), C.WORKPLACES)
  assert.deepStrictEqual(F.EMAILED_STATUSES, C.EMAILED_STATUSES)
  // Every stage but "new" (the receipt) tells the applicant.
  assert.deepStrictEqual([...C.EMAILED_STATUSES].sort(), C.APPLICATION_STATUSES.filter(s => s !== 'new').sort())
})

test('the JobPosting data a search engine reads', async () => {
  const F = await import(pathToFileURL(path.join(__dirname, '../../frontend/src/data/careers.js')).href)
  const { update } = cleanOpening(opening({ closingDate: '2026-12-20' }))
  const ld = F.jobPostingLd({ ...update, slug: 'igcse-chemistry-teacher-online', publishedAt: '2026-11-15T09:00:00Z' })
  assert.strictEqual(ld['@type'], 'JobPosting')
  assert.strictEqual(ld.datePosted, '2026-11-15')
  assert.strictEqual(ld.validThrough, '2026-12-20T23:59:59Z')
  assert.strictEqual(ld.jobLocationType, 'TELECOMMUTE')
  assert.deepStrictEqual(ld.applicantLocationRequirements.map(c => c.name), ['Kenya', 'South Africa'])
  assert.match(ld.description, /<li>Teach live lessons<\/li>/)
  assert.strictEqual(ld.url, 'https://smartioushomeschool.com/careers/igcse-chemistry-teacher-online')
  const onsite = F.jobPostingLd({ ...update, workplace: 'onsite', city: 'Nairobi', country: 'Kenya', slug: 'x' })
  assert.strictEqual(onsite.jobLocationType, undefined)
  assert.strictEqual(onsite.jobLocation.address.addressLocality, 'Nairobi')
})
