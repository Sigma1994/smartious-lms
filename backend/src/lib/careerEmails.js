/**
 * lib/careerEmails.js — what an applicant is emailed at each stage of
 * hiring, kept free of the database and of the mail transport so it can
 * be tested (test/careerEmails.test.js).
 *
 *   receivedEmail(app)                       → { subject, title, lines }   on submission
 *   statusEmail(app, status, { message })    → the same, or null when the stage sends nothing
 *   render({ title, lines }, origin)         → the HTML body
 *
 * Every stage in constants/careers.js EMAILED_STATUSES has an email, the
 * one for "rejected" included, so no applicant is left without an answer.
 * `message` is what staff add for this applicant (an interview time, the
 * terms of an offer); it is shown as a note from the hiring team.
 *
 * `lines` are HTML: everything that came from a person is escaped here.
 */
const { TEACHING_POSITIONS, EMAILED_STATUSES } = require('../constants/careers')

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const b = (v) => `<strong>${esc(v)}</strong>`

/** How the email names what they applied for. */
function roleOf(app) {
  if (app.openingTitle) return `the position of ${b(app.openingTitle)}`
  if (app.talentPool) return 'future positions at Smartious'
  if (app.position === 'non_teaching' && app.roleTitle) return `the role of ${b(app.roleTitle)}`
  return TEACHING_POSITIONS.includes(app.position) ? 'a teaching position at Smartious' : 'a position at Smartious'
}
const teaching = (app) => TEACHING_POSITIONS.includes(app.position)
const refLine = (app) => `Your reference is ${b(app.ref)}. Please quote it if you write to us.`

function receivedEmail(app) {
  const lines = [`We have received your application for ${roleOf(app)}. ${refLine(app)}`]
  if (app.talentPool && !app.openingTitle) {
    lines.push('This application is not linked to an advertised opening, so we will keep it on file for future consideration and contact you when a role that matches your experience opens.')
    lines.push('You are also welcome to apply for any position advertised on our careers page.')
  } else {
    lines.push(`Our hiring team reviews every application, including your documents${teaching(app) ? ' and demo lesson' : ''}.`)
    lines.push('We will email you at each stage, whatever the outcome.')
  }
  lines.push('You do not need to do anything else for now. If any of your details change, reply to this email.')
  return { subject: `We received your application (${app.ref})`, title: `Thank you, ${app.firstName}`, lines }
}

const STAGES = {
  screening: (app) => ({
    subject: 'Your application is being reviewed',
    title: 'Your application is being reviewed',
    lines: [
      `Our hiring team has started reviewing your application for ${roleOf(app)}.`,
      'We are checking your documents and experience against what the role needs.',
      'You do not need to do anything for now. We will email you with the outcome of this stage.',
    ],
  }),
  shortlisted: (app) => ({
    subject: 'You have been shortlisted',
    title: 'You have been shortlisted',
    lines: [
      `Your application for ${roleOf(app)} has been shortlisted.`,
      teaching(app)
        ? 'The next stage is a closer review of your demo lesson by our academic team, followed by an interview.'
        : 'The next stage is an interview.',
      'We will email you with the details.',
    ],
  }),
  demo_review: (app) => ({
    subject: 'Your demo lesson is being reviewed',
    title: 'Your demo lesson is being reviewed',
    lines: [
      `As part of your application for ${roleOf(app)}, our academic team is now reviewing your demo lesson.`,
      'We look at subject knowledge, teaching method, presence and engagement online, communication, and how you check understanding and give feedback.',
      'We will email you with the outcome.',
    ],
  }),
  interview: (app, message) => ({
    subject: 'Invitation to interview',
    title: 'You are invited to an interview',
    lines: [
      `We would like to invite you to an interview for ${roleOf(app)}.`,
      message ? 'The details are in the note from our hiring team below.' : 'A member of our team will contact you by email or phone to agree a date and time.',
      'Most interviews are held online, so please have a stable internet connection, a webcam and a headset ready.',
      'If you need to change the time, reply to this email as early as you can.',
    ],
  }),
  offer: (app, message) => ({
    subject: 'An offer from Smartious',
    title: 'We would like to offer you a position',
    lines: [
      `We are pleased to tell you that we would like to offer you ${app.openingTitle ? roleOf(app) : 'a position at Smartious'}.`,
      message ? 'The details are in the note from our hiring team below.' : 'The details of the offer will be sent to you separately.',
      'Please reply to this email to confirm that you have received it.',
    ],
  }),
  hired: (app) => ({
    subject: 'Welcome to Smartious',
    title: `Welcome to Smartious, ${app.firstName}`,
    lines: [
      'Your appointment is confirmed. Welcome to the team.',
      'We will contact you about your contract, your onboarding and your staff portal account.',
      'If you have a question before then, reply to this email.',
    ],
  }),
  on_hold: (app) => ({
    subject: 'Your application is on hold',
    title: 'Your application is on hold',
    lines: [
      `We have placed your application for ${roleOf(app)} on hold.`,
      'This is not a rejection. We do not have a place that matches your profile right now, and we will contact you if that changes.',
      'If you would like us to remove your application, reply to this email.',
    ],
  }),
  rejected: (app) => ({
    subject: 'An update on your application',
    title: 'An update on your application',
    lines: [
      `Thank you for applying for ${roleOf(app)}, and for the time you put into your application.`,
      'After careful review, we will not be taking your application forward this time.',
      'This decision is about this application only. You are welcome to apply again when a position that matches your experience is advertised on our careers page.',
      'We wish you every success.',
    ],
  }),
  withdrawn: (app) => ({
    subject: 'Your application has been withdrawn',
    title: 'Your application has been withdrawn',
    lines: [
      `We have withdrawn your application for ${roleOf(app)}.`,
      'If this was not your intention, reply to this email and we will reopen it.',
    ],
  }),
}

function statusEmail(app, status, { message = '' } = {}) {
  if (!EMAILED_STATUSES.includes(status) || !STAGES[status]) return null
  const note = String(message || '').trim().slice(0, 3000)
  const m = STAGES[status](app, note)
  const lines = [`Dear ${esc(app.firstName)},`, ...m.lines]
  if (note) lines.push(`<span style="display:block;border-left:3px solid #C9973A;background:#FDFAF4;padding:10px 14px;border-radius:0 8px 8px 0"><strong>A note from our hiring team</strong><br>${esc(note).replace(/\n/g, '<br>')}</span>`)
  lines.push(`Reference: ${b(app.ref)}`)
  return { subject: `${m.subject} (${app.ref})`, title: m.title, lines }
}

function render({ title, lines }, origin = 'https://smartioushomeschool.com') {
  return `<!DOCTYPE html><html><body style="margin:0;background:#FDFAF4;font-family:sans-serif;"><table width="100%" style="padding:28px 14px"><tr><td align="center">
<table width="100%" style="max-width:540px;background:#fff;border-radius:12px;border:1px solid #E8E2D6;overflow:hidden">
<tr><td style="background:linear-gradient(135deg,#7D1025,#5A0B1B);padding:20px 28px;color:#fff;font-size:19px;font-weight:800">${esc(title)}</td></tr>
<tr><td style="padding:22px 28px;font-size:14px;color:#2c2c2c;line-height:1.65">${lines.map(l => `<p style="margin:0 0 12px">${l}</p>`).join('')}<p style="margin:16px 0 0">Smartious hiring team</p></td></tr>
<tr><td style="background:#FDFAF4;padding:12px 28px;border-top:1px solid #E8E2D6;font-size:11px;color:#999">Smartious Homeschool &amp; eSchool · <a href="${esc(origin)}/careers" style="color:#999">${esc(origin.replace(/^https?:\/\//, ''))}/careers</a></td></tr>
</table></td></tr></table></body></html>`
}

module.exports = { receivedEmail, statusEmail, render, roleOf }
