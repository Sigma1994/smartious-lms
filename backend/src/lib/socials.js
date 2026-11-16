/**
 * lib/socials.js — the school's social pages, and the "Follow us" line
 * that closes emails to families (assessment emails, the welcome email,
 * the admission pack, download codes and lead campaigns).
 */
const SOCIALS = [
  ['Instagram', 'https://www.instagram.com/smartioushomeschool/'],
  ['Facebook',  'https://www.facebook.com/profile.php?id=61586131976856'],
  ['YouTube',   'https://www.youtube.com/@smartioushomeschoolglobal'],
  ['LinkedIn',  'https://www.linkedin.com/company/104610069/'],
  ['TikTok',    'https://www.tiktok.com/@smartioushomeschool'],
  ['X',         'https://x.com/Smahomeschool'],
]

// The links alone, separated by dots. `link` is the link colour, so the
// same line reads on a light footer and on a dark one.
const followLinks = (link = '#8B1A2E') =>
  SOCIALS.map(([n, u]) => `<a href="${u}" style="color:${link};font-weight:700;text-decoration:none;">${n}</a>`).join(' &nbsp;&middot;&nbsp; ')

// A ready paragraph for the light footers.
const followHTML = ({ link = '#8B1A2E', color = '#6b6b6b', margin = '0 0 10px' } = {}) =>
  `<p style="font-size:12px;line-height:1.55;color:${color};margin:${margin};">Follow us: ${followLinks(link)}</p>`

// Lines for the plain text version of an email.
const followText = () => ['Follow us:', ...SOCIALS.map(([n, u]) => `${n}: ${u}`)]

module.exports = { SOCIALS, followLinks, followHTML, followText }
