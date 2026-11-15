const test = require('node:test')
const assert = require('node:assert')
const { EMAILED_STATUSES } = require('../src/constants/careers')
const { receivedEmail, statusEmail, render } = require('../src/lib/careerEmails')

const app = (over = {}) => ({ firstName: 'Amina', lastName: 'Otieno', email: 'amina@example.com', ref: 'SMA-2026-0042', position: 'online_teacher', openingTitle: 'IGCSE Chemistry Teacher (Online)', talentPool: false, ...over })
const text = (m) => m.lines.join(' ')

test('every stage after "new" has an email, with the reference in the subject', () => {
  for (const s of EMAILED_STATUSES) {
    const m = statusEmail(app(), s)
    assert.ok(m, s)
    assert.match(m.subject, /\(SMA-2026-0042\)$/)
    assert.ok(m.lines.length >= 3, s)
    assert.match(m.lines[0], /^Dear Amina,$/)
  }
  assert.strictEqual(statusEmail(app(), 'new'), null)
  assert.strictEqual(statusEmail(app(), 'nonsense'), null)
})

test('a rejected applicant is told, politely, and invited to apply again', () => {
  const m = statusEmail(app(), 'rejected')
  assert.match(text(m), /will not be taking your application forward/)
  assert.match(text(m), /welcome to apply again/)
  assert.match(text(m), /IGCSE Chemistry Teacher \(Online\)/)
  assert.doesNotMatch(m.subject, /reject/i)
})

test('the receipt names the position, or says the application is kept for future consideration', () => {
  assert.match(text(receivedEmail(app())), /position of <strong>IGCSE Chemistry Teacher \(Online\)<\/strong>/)
  assert.match(text(receivedEmail(app())), /email you at each stage/)
  const pool = text(receivedEmail(app({ openingTitle: '', talentPool: true })))
  assert.match(pool, /future consideration/)
  assert.doesNotMatch(pool, /email you at each stage/)
})

test('a note from staff is shown, escaped, and changes the interview wording', () => {
  const m = statusEmail(app(), 'interview', { message: 'Tuesday 24 November, 10:00 EAT\n<script>alert(1)</script>' })
  assert.match(text(m), /note from our hiring team below/)
  assert.match(text(m), /Tuesday 24 November, 10:00 EAT<br>&lt;script&gt;/)
  assert.match(text(statusEmail(app(), 'interview')), /contact you by email or phone/)
})

test('names typed by the applicant are escaped in the email', () => {
  const html = render(statusEmail(app({ firstName: '<b>X</b>' }), 'screening'))
  assert.doesNotMatch(html, /<b>X<\/b>/)
  assert.match(html, /&lt;b&gt;X&lt;\/b&gt;/)
  assert.match(html, /Smartious hiring team/)
})

test('non-teaching applicants are not told about a demo lesson when shortlisted', () => {
  assert.match(text(statusEmail(app(), 'shortlisted')), /demo lesson/)
  assert.doesNotMatch(text(statusEmail(app({ position: 'non_teaching' }), 'shortlisted')), /demo lesson/)
})
