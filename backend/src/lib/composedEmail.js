/**
 * composedEmail.js: the look of every email a person writes in the system
 * (Communication, the teacher Email tab, Front Desk lead replies, teacher
 * and student messages).
 *
 * The writer types the whole letter from the greeting ("Dear Mrs Otieno,").
 * The system adds only the closing: "Kind regards," with the sender's own
 * name and title, then the school's details. It never adds a "Dear" line,
 * so a letter is never greeted twice, and a closing the writer typed at
 * the end ("Warm regards,") is replaced rather than repeated.
 *
 * {first name} and {name} in the text become each recipient's name, so one
 * message sent to many people still greets each by name.
 */
const { teamTitle } = require('../constants/qa');

const ORIGIN = 'https://smartioushomeschool.com';
const PHONE = '+254 745 021 212';
const CONTACT_EMAIL = 'hello@smartioushomeschool.com';
const ADDRESS = 'Diamond Plaza I Parklands Annex, 3rd Floor, Nairobi';

const C = {
  page: '#F4EEE3', card: '#FFFFFF', cream: '#FBF7F0', line: '#EADFCB',
  ink: '#1C2230', body: '#2E3D55', muted: '#6B7280', crimson: '#8B1A2E', gold: '#C9973A',
};
const SERIF = "'Source Serif 4',Georgia,'Times New Roman',serif";
const SANS = "'DM Sans','Helvetica Neue',Arial,sans-serif";

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "Ms Achieng Otieno" -> first name for {first name}. */
function firstName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const titled = /^(mr|mrs|ms|miss|dr|prof|mx)\.?$/i.test(parts[0]);
  return titled && parts.length > 1 ? parts.slice(0, 2).join(' ') : parts[0];
}

/** Fill {first name} / {firstname} / {name} for one recipient. */
function personalise(text, recipientName, fallback = 'Sir or Madam') {
  const full = String(recipientName || '').trim();
  const first = firstName(full);
  return String(text || '')
    .replace(/\{\s*first\s*_?name\s*\}/gi, first || fallback)
    .replace(/\{\s*(full\s*_?)?name\s*\}/gi, full || fallback);
}

// A closing the writer typed at the end: replaced by the standard one.
const CLOSING = /^(kind(est)? regards|warm(est)? regards|best regards|regards|best wishes|with (best|kind|warm) (wishes|regards)|yours (sincerely|faithfully|truly)|sincerely|many thanks|thank you and (kind|warm|best) regards)\b[,.!]?/i;

/** Body paragraphs, without a typed closing at the end. */
function paragraphsOf(bodyText) {
  const paras = String(bodyText || '').replace(/\r\n/g, '\n').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const last = paras[paras.length - 1];
  // "Warm regards," alone, or with a short name/title under it.
  if (last && CLOSING.test(last) && last.split('\n').length <= 4) paras.pop();
  // "Warm regards," typed on the last line of the last paragraph.
  const end = paras[paras.length - 1];
  if (end) {
    const lines = end.split('\n');
    const i = lines.findIndex((l, k) => k > 0 && CLOSING.test(l.trim()) && lines.length - k <= 4);
    if (i > 0) paras[paras.length - 1] = lines.slice(0, i).join('\n').trim();
  }
  return paras.filter(Boolean);
}

/** The sender's name and title for the closing. */
function senderFrom(user, fallbackName = 'Smartious Homeschool') {
  if (!user) return { name: fallbackName, title: '' };
  const name = `${user.firstName || ''} ${user.lastName || ''}`.trim() || fallbackName;
  let title = String(user.jobTitle || '').trim();
  if (!title) {
    if (user.role === 'student') title = 'Student';
    else if (user.role === 'parent') title = 'Parent';
    else title = teamTitle(user);
  }
  return { name, title };
}

const fileSize = (n) => !n ? '' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

/**
 * Build the email. Returns { html, text }.
 * @param {object} o
 * @param {string} o.subject
 * @param {string} o.bodyText        what the writer typed, from the greeting
 * @param {string} [o.recipientName] fills {first name} / {name}
 * @param {string} [o.fallbackName]  used for {first name} when there is no name
 * @param {{name:string,title?:string}} o.sender
 * @param {string} [o.label]         small heading above the letter (Internal memo, Formal notice…)
 * @param {Array}  [o.attachments]   [{ filename, size? }] listed under the letter
 */
function renderComposedEmail(o) {
  const sender = o.sender || { name: 'Smartious Homeschool' };
  const body = personalise(o.bodyText, o.recipientName, o.fallbackName);
  const paras = paragraphsOf(body);
  const files = (o.attachments || []).filter(a => a && (a.filename || a.name));

  const pHtml = paras.map(p => `<p style="margin:0 0 16px;font-family:${SANS};font-size:15px;line-height:1.7;color:${C.body}">${esc(p).replace(/\n/g, '<br>')}</p>`).join('\n');
  const label = o.label ? `<div style="font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${C.gold};margin:0 0 6px">${esc(o.label)}</div>` : '';
  const filesHtml = files.length ? `
  <tr><td style="padding:4px 36px 8px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.cream};border:1px solid ${C.line};border-radius:10px">
      <tr><td style="padding:14px 18px">
        <div style="font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:${C.muted};margin-bottom:6px">Attached to this email</div>
        ${files.map(a => `<div style="font-family:${SANS};font-size:14px;line-height:1.8;color:${C.ink}">${esc(a.filename || a.name)}${a.size ? ` <span style="color:${C.muted};font-size:12.5px">${fileSize(a.size)}</span>` : ''}</div>`).join('')}
      </td></tr>
    </table>
  </td></tr>` : '';

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;700&family=Source+Serif+4:wght@400;600&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc((paras[1] || paras[0] || '').slice(0, 140))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};padding:28px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:${C.card};border-radius:14px;overflow:hidden;border:1px solid ${C.line}">
  <tr><td style="padding:26px 36px 18px">
    <a href="${ORIGIN}" style="text-decoration:none"><img src="${ORIGIN}/brand/logo.png" alt="Smartious Homeschool" width="150" style="display:block;width:150px;height:auto;border:0"></a>
  </td></tr>
  <tr><td style="padding:0 36px"><div style="height:2px;line-height:2px;font-size:0;background:${C.gold}">&nbsp;</div></td></tr>
  <tr><td style="padding:28px 36px 6px">
    ${label}
    ${pHtml}
  </td></tr>
  ${filesHtml}
  <tr><td style="padding:10px 36px 30px">
    <p style="margin:0 0 4px;font-family:${SANS};font-size:15px;color:${C.body}">Kind regards,</p>
    <p style="margin:12px 0 0;font-family:${SERIF};font-size:19px;font-weight:600;color:${C.ink}">${esc(sender.name)}</p>
    ${sender.title ? `<p style="margin:2px 0 0;font-family:${SANS};font-size:13.5px;color:${C.muted}">${esc(sender.title)}</p>` : ''}
    <p style="margin:2px 0 0;font-family:${SANS};font-size:13.5px;font-weight:700;color:${C.crimson}">Smartious Homeschool &amp; eSchool</p>
  </td></tr>
  <tr><td style="padding:18px 36px 22px;background:${C.cream};border-top:1px solid ${C.line}">
    <p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.8;color:${C.muted}">
      ${esc(ADDRESS)}<br>
      ${esc(PHONE)} &middot; <a href="mailto:${CONTACT_EMAIL}" style="color:${C.muted}">${CONTACT_EMAIL}</a> &middot; <a href="${ORIGIN}" style="color:${C.muted}">smartioushomeschool.com</a>
    </p>
  </td></tr>
</table>
</td></tr>
</table>
</body></html>`;

  const text = [
    ...(o.label ? [o.label.toUpperCase(), ''] : []),
    ...paras.flatMap(p => [p, '']),
    ...(files.length ? ['Attached to this email:', ...files.map(a => '- ' + (a.filename || a.name)), ''] : []),
    'Kind regards,', '', sender.name, ...(sender.title ? [sender.title] : []), 'Smartious Homeschool & eSchool', '',
    '--', ADDRESS, `${PHONE} · ${CONTACT_EMAIL} · smartioushomeschool.com`,
  ].join('\n');

  return { html, text };
}

module.exports = { renderComposedEmail, personalise, paragraphsOf, senderFrom, firstName };
