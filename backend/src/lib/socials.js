/**
 * lib/socials.js — the school's social pages, and the "Follow us" line
 * that closes emails to families (assessment emails, the welcome email,
 * the admission pack, download codes and lead campaigns).
 *
 * A page with an `icon` is shown as that icon, a small PNG served by the
 * website from frontend/public/brand/social/<icon>.png (crimson) and
 * <icon>-light.png (gold, for dark footers). The PNGs are drawn from the
 * icon paths in frontend/src/data/social.js. Email clients do not show
 * inline SVG, which is why they are image files. A page without an icon
 * is shown as its name; add the two PNGs and set `icon` to switch it.
 */
const SOCIALS = [
  { name: 'Instagram', url: 'https://www.instagram.com/smartioushomeschool/',            icon: 'instagram' },
  { name: 'Facebook',  url: 'https://www.facebook.com/profile.php?id=61586131976856',    icon: 'facebook' },
  { name: 'YouTube',   url: 'https://www.youtube.com/@smartioushomeschoolglobal',        icon: 'youtube' },
  { name: 'LinkedIn',  url: 'https://www.linkedin.com/company/104610069/',               icon: 'linkedin' },
  { name: 'TikTok',    url: 'https://www.tiktok.com/@smartioushomeschool',               icon: '' },
  { name: 'X',         url: 'https://x.com/Smahomeschool',                               icon: '' },
]

const SITE = () => (process.env.CLIENT_URL || 'https://smartioushomeschool.com').replace(/\/$/, '')

// The links alone. `link` is the colour of the text links; `light` picks
// the gold icons, for a dark footer.
const followLinks = (link = '#8B1A2E', { light = false } = {}) =>
  SOCIALS.map(s => s.icon
    ? `<a href="${s.url}" title="${s.name}" style="text-decoration:none;display:inline-block;margin:0 4px;vertical-align:middle;"><img src="${SITE()}/brand/social/${s.icon}${light ? '-light' : ''}.png" width="22" height="22" alt="${s.name}" style="display:block;border:0;width:22px;height:22px;color:${link};font-size:12px;font-weight:700;"></a>`
    : `<a href="${s.url}" style="color:${link};font-weight:700;text-decoration:none;margin:0 4px;vertical-align:middle;">${s.name}</a>`
  ).join('')

// A ready paragraph for the light footers.
const followHTML = ({ link = '#8B1A2E', color = '#6b6b6b', margin = '0 0 10px' } = {}) =>
  `<p style="font-size:12px;line-height:22px;color:${color};margin:${margin};"><span style="vertical-align:middle;">Follow us</span> ${followLinks(link)}</p>`

// Lines for the plain text version of an email.
const followText = () => ['Follow us:', ...SOCIALS.map(s => `${s.name}: ${s.url}`)]

module.exports = { SOCIALS, followLinks, followHTML, followText }
