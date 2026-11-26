/**
 * tools/brand/social/cartoon-kit.js — the Smartious cartoon kit.
 *
 * Draws the house caricature (big round head, glasses, thick outline) and
 * the page furniture for social carousels at 1080 x 1350: cream ground,
 * crimson capitals, gold highlighter bars, a gold contact bar. No black
 * grounds and no solid crimson panels. One colour per sentence. Montserrat.
 *
 * A carousel is a file that builds its slides with these helpers and calls
 * render(name, slides). See online-school-life.js and meet-the-class.js.
 *   node tools/brand/social/online-school-life.js
 * Needs Playwright (already used by the site's scripts).
 */
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const FONTS = path.join(__dirname, 'fonts')
const INK = '#080C14', CRIMSON = '#7D1025', GOLD = '#C9A030', CREAM = '#FDFAF4', SAND = '#F3EAD6'
const SKIN = '#8D5A3B', SKIN2 = '#B5764C', HAIR = '#1B1410', PJ = '#9CC9E8', PINK = '#F4B8C8', WOOD = '#B88A2A', WOOD2 = '#8A6B12'
const W = 1080, H = 1350
const o = `stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`

// A fat line with an outline: a limb.
const limb = (x1, y1, x2, y2, w, fill) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="${w + 12}" stroke-linecap="round"/>` +
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`
const bend = (x1, y1, cx, cy, x2, y2, w, fill) =>
  `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${INK}" stroke-width="${w + 12}" stroke-linecap="round"/>` +
  `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`

// The caricature head: big, round, glasses. Drawn around (0,0), about 185 wide each way.
function head(cx, cy, s, { mood = 'grin', skin = SKIN, hair = 'kid', glasses = true } = {}) {
  const eyes = {
    grin: `<circle cx="-70" cy="12" r="20" fill="${INK}"/><circle cx="-63" cy="4" r="6" fill="#fff"/><circle cx="78" cy="12" r="20" fill="${INK}"/><circle cx="85" cy="4" r="6" fill="#fff"/>`,
    wink: `<circle cx="-70" cy="12" r="20" fill="${INK}"/><circle cx="-63" cy="4" r="6" fill="#fff"/><path d="M40 8 Q78 32 116 8" fill="none" ${o} stroke-width="8"/>`,
    shock: `<circle cx="-70" cy="8" r="13" fill="${INK}"/><circle cx="78" cy="8" r="13" fill="${INK}"/>`,
    side: `<circle cx="-52" cy="14" r="18" fill="${INK}"/><circle cx="96" cy="14" r="18" fill="${INK}"/>`,
    sad: `<circle cx="-70" cy="22" r="18" fill="${INK}"/><circle cx="78" cy="22" r="18" fill="${INK}"/>`,
    frozen: `<circle cx="-70" cy="12" r="20" fill="${INK}"/><circle cx="78" cy="12" r="20" fill="${INK}"/>`,
    talk: `<circle cx="-70" cy="10" r="22" fill="${INK}"/><circle cx="-62" cy="2" r="7" fill="#fff"/><circle cx="78" cy="10" r="22" fill="${INK}"/><circle cx="86" cy="2" r="7" fill="#fff"/>`,
    sleepy: `<path d="M-110 14 Q-72 36 -34 14" fill="none" ${o} stroke-width="8"/><path d="M40 14 Q78 36 116 14" fill="none" ${o} stroke-width="8"/>`,
  }[mood]
  const brows = {
    grin: `<path d="M-120 -75 Q-75 -98 -30 -70" fill="none" ${o} stroke-width="9"/><path d="M35 -70 Q80 -98 122 -75" fill="none" ${o} stroke-width="9"/>`,
    wink: `<path d="M-120 -75 Q-75 -98 -30 -70" fill="none" ${o} stroke-width="9"/><path d="M35 -60 Q80 -75 122 -60" fill="none" ${o} stroke-width="9"/>`,
    shock: `<path d="M-120 -95 Q-75 -120 -30 -98" fill="none" ${o} stroke-width="9"/><path d="M35 -98 Q80 -120 122 -95" fill="none" ${o} stroke-width="9"/>`,
    side: `<path d="M-120 -80 Q-75 -92 -30 -80" fill="none" ${o} stroke-width="9"/><path d="M35 -80 Q80 -92 122 -80" fill="none" ${o} stroke-width="9"/>`,
    sad: `<path d="M-120 -62 Q-75 -88 -30 -92" fill="none" ${o} stroke-width="9"/><path d="M35 -92 Q80 -88 122 -62" fill="none" ${o} stroke-width="9"/>`,
    frozen: `<path d="M-120 -75 Q-75 -98 -30 -70" fill="none" ${o} stroke-width="9"/><path d="M35 -70 Q80 -98 122 -75" fill="none" ${o} stroke-width="9"/>`,
    talk: `<path d="M-120 -92 Q-75 -116 -30 -92" fill="none" ${o} stroke-width="9"/><path d="M35 -92 Q80 -116 122 -92" fill="none" ${o} stroke-width="9"/>`,
    sleepy: `<path d="M-120 -70 Q-75 -80 -30 -66" fill="none" ${o} stroke-width="9"/><path d="M35 -66 Q80 -80 122 -70" fill="none" ${o} stroke-width="9"/>`,
  }[mood]
  const grin = `<path d="M-95 110 Q0 200 95 110 Q0 140 -95 110 Z" fill="#fff" ${o}/><line x1="-50" y1="127" x2="-50" y2="150" stroke="${INK}" stroke-width="3"/><line x1="0" y1="133" x2="0" y2="164" stroke="${INK}" stroke-width="3"/><line x1="50" y1="127" x2="50" y2="150" stroke="${INK}" stroke-width="3"/>`
  const mouth = {
    grin, wink: grin, frozen: grin,
    shock: `<ellipse cx="0" cy="135" rx="34" ry="42" fill="${INK}"/><ellipse cx="0" cy="150" rx="20" ry="18" fill="#C2452F"/>`,
    side: `<circle cx="-118" cy="95" r="52" fill="${skin}" ${o}/><circle cx="118" cy="95" r="52" fill="${skin}" ${o}/><path d="M-22 128 Q0 140 22 128" fill="none" ${o} stroke-width="7"/>`,
    sad: `<path d="M-70 150 Q0 100 70 150" fill="none" ${o} stroke-width="8"/>`,
    talk: `<path d="M-72 104 Q0 92 72 104 Q64 190 0 192 Q-64 190 -72 104 Z" fill="${INK}" ${o}/><path d="M-40 170 Q0 142 40 170 Q0 196 -40 170 Z" fill="#C2452F"/><path d="M-58 108 h116 v14 h-116 z" fill="#fff"/>`,
    sleepy: `<ellipse cx="0" cy="138" rx="26" ry="20" fill="${INK}"/>`,
  }[mood]
  const hairs = {
    kid: `<path d="M-170 -60 Q-200 -210 -70 -190 Q-60 -270 10 -210 Q70 -280 100 -195 Q210 -220 175 -60 Q130 -140 0 -135 Q-130 -140 -170 -60 Z" fill="${HAIR}" ${o}/>
          <path d="M-40 -210 Q-50 -290 -90 -300" fill="none" stroke="${HAIR}" stroke-width="16" stroke-linecap="round"/><path d="M50 -210 Q90 -300 140 -290" fill="none" stroke="${HAIR}" stroke-width="16" stroke-linecap="round"/>`,
    wrap: `<path d="M-182 -40 Q-215 -260 0 -262 Q215 -260 182 -40 Q120 -120 0 -118 Q-120 -120 -182 -40 Z" fill="#2E8B7A" ${o}/>
           <path d="M-40 -255 Q0 -330 60 -262 Q100 -330 130 -225" fill="#2E8B7A" ${o}/><path d="M-150 -150 Q0 -210 150 -150" fill="none" stroke="${GOLD}" stroke-width="10" stroke-linecap="round"/>`,
    puffs: `<circle cx="-150" cy="-175" r="86" fill="${HAIR}" ${o}/><circle cx="150" cy="-175" r="86" fill="${HAIR}" ${o}/>
            <path d="M-176 -50 Q-190 -210 0 -216 Q190 -210 176 -50 Q120 -132 0 -130 Q-120 -132 -176 -50 Z" fill="${HAIR}" ${o}/>
            <circle cx="-112" cy="-128" r="14" fill="${GOLD}" ${o} stroke-width="4"/><circle cx="112" cy="-128" r="14" fill="${GOLD}" ${o} stroke-width="4"/>`,
    flat: `<path d="M-180 -48 Q-200 -236 -110 -240 L110 -240 Q200 -236 180 -48 Q120 -132 0 -130 Q-120 -132 -180 -48 Z" fill="${HAIR}" ${o}/>`,
    braids: `<path d="M-178 -40 Q-200 -218 0 -224 Q200 -218 178 -40 Q120 -130 0 -128 Q-120 -130 -178 -40 Z" fill="${HAIR}" ${o}/>
             <path d="M-196 -30 Q-236 90 -206 210" fill="none" stroke="${INK}" stroke-width="40" stroke-linecap="round"/><path d="M-196 -30 Q-236 90 -206 210" fill="none" stroke="${HAIR}" stroke-width="28" stroke-linecap="round"/>
             <path d="M196 -30 Q236 90 206 210" fill="none" stroke="${INK}" stroke-width="40" stroke-linecap="round"/><path d="M196 -30 Q236 90 206 210" fill="none" stroke="${HAIR}" stroke-width="28" stroke-linecap="round"/>
             <circle cx="-206" cy="222" r="18" fill="${GOLD}" ${o} stroke-width="4"/><circle cx="206" cy="222" r="18" fill="${GOLD}" ${o} stroke-width="4"/>`,
  }[hair]
  const specs = glasses
    ? `<g fill="#fff" stroke="${INK}" stroke-width="8"><circle cx="-75" cy="5" r="68"/><circle cx="78" cy="5" r="68"/></g><line x1="-7" y1="0" x2="10" y2="0" stroke="${INK}" stroke-width="8"/>`
    : `<g fill="#fff" stroke="${INK}" stroke-width="6"><ellipse cx="-70" cy="8" rx="44" ry="50"/><ellipse cx="78" cy="8" rx="44" ry="50"/></g>`
  return `<g transform="translate(${cx} ${cy}) scale(${s})">
    <ellipse cx="-187" cy="15" rx="26" ry="42" fill="${skin}" ${o}/><ellipse cx="187" cy="15" rx="26" ry="42" fill="${skin}" ${o}/>
    <ellipse cx="0" cy="0" rx="185" ry="200" fill="${skin}" ${o}/>
    ${hairs}${specs}${eyes}${brows}
    <path d="M-2 50 Q-15 90 12 92" fill="none" ${o}/>
    ${mouth}
  </g>`
}

const slipper = (x, y) => `<g ${o}><ellipse cx="${x}" cy="${y}" rx="66" ry="28" fill="${PINK}"/>
  <ellipse cx="${x + 28}" cy="${y - 40}" rx="12" ry="30" fill="${PINK}" transform="rotate(-14 ${x + 28} ${y - 40})"/><ellipse cx="${x + 54}" cy="${y - 36}" rx="12" ry="30" fill="${PINK}" transform="rotate(14 ${x + 54} ${y - 36})"/></g>
  <circle cx="${x + 34}" cy="${y - 2}" r="5" fill="${INK}"/><circle cx="${x + 52}" cy="${y - 2}" r="5" fill="${INK}"/>`

// A child seated in profile, facing right. (x, y) is the hip, on the chair seat. The floor is at y + 215.
function seatedKid(x, y, { mood = 'wink', stars = true } = {}) {
  const st = (sx, sy, r) => `<path transform="translate(${sx} ${sy}) scale(${r})" d="M0 -10 l3 7 8 1 -6 6 2 8 -7 -4 -7 4 2 -8 -6 -6 8 -1z" fill="${GOLD}"/>`
  return `
    <rect x="${x - 92}" y="${y - 250}" width="30" height="275" rx="12" fill="${WOOD2}" ${o}/>
    <rect x="${x - 96}" y="${y + 14}" width="210" height="26" rx="10" fill="${WOOD2}" ${o}/>
    <rect x="${x - 86}" y="${y + 40}" width="20" height="175" fill="${WOOD2}" ${o}/><rect x="${x + 82}" y="${y + 40}" width="20" height="175" fill="${WOOD2}" ${o}/>
    <path d="M${x - 52} ${y + 12} Q${x - 66} ${y - 205} ${x + 14} ${y - 222} Q${x + 92} ${y - 205} ${x + 78} ${y + 12} Z" fill="#fff" ${o}/>
    <path d="M${x + 52} ${y - 205} L${x + 40} ${y - 180} L${x + 58} ${y - 95} L${x + 76} ${y - 178} Z" fill="${GOLD}" ${o} stroke-width="4"/>
    ${limb(x + 6, y - 16, x + 168, y - 16, 62, PJ)}
    ${limb(x + 168, y - 16, x + 168, y + 160, 56, PJ)}
    ${stars ? st(x + 60, y - 14, 1.5) + st(x + 122, y - 20, 1.1) + st(x + 168, y + 50, 1.3) + st(x + 164, y + 118, 1) : ''}
    ${slipper(x + 186, y + 186)}
    ${bend(x + 36, y - 165, x + 120, y - 150, x + 205, y - 110, 38, '#fff')}
    <circle cx="${x + 214}" cy="${y - 108}" r="22" fill="${SKIN}" ${o}/>
    ${head(x + 14, y - 372, 0.78, { mood })}`
}

const desk = (x1, x2, top, floor) => `<rect x="${x1}" y="${top}" width="${x2 - x1}" height="32" rx="8" fill="${WOOD}" ${o}/>
  <rect x="${x1 + 30}" y="${top + 32}" width="24" height="${floor - top - 32}" fill="${WOOD2}" ${o}/><rect x="${x2 - 54}" y="${top + 32}" width="24" height="${floor - top - 32}" fill="${WOOD2}" ${o}/>`

// A laptop seen from the side, its screen facing left.
const laptopSide = (x, top) => `<rect x="${x}" y="${top - 16}" width="170" height="16" rx="6" fill="#D8DCE3" ${o}/>
  <path d="M${x + 150} ${top - 16} L${x + 196} ${top - 190} L${x + 214} ${top - 186} L${x + 170} ${top - 16} Z" fill="#2B3344" ${o}/>`

// A laptop seen from the front. `inner` is drawn on the screen, in a 0..w by 0..h box.
const laptopFront = (x, y, w, h, inner = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="#2B3344" ${o}/>
  <svg x="${x + 16}" y="${y + 16}" width="${w - 32}" height="${h - 32}" viewBox="0 0 ${w - 32} ${h - 32}"><rect width="${w - 32}" height="${h - 32}" fill="#EAF2FB"/>${inner}</svg>
  <path d="M${x - 40} ${y + h + 44} L${x} ${y + h} L${x + w} ${y + h} L${x + w + 40} ${y + h + 44} Z" fill="#D8DCE3" ${o}/>`

function bubble(x, y, w, h, lines, tx, ty, side = 'bottom') {
  const tail = side === 'bottom' ? `M${x + w * 0.55} ${y + h - 3} L${tx} ${ty} L${x + w * 0.55 + 50} ${y + h - 3}` : `M${x + 3} ${y + h * 0.5} L${tx} ${ty} L${x + 3} ${y + h * 0.5 + 44}`
  const lh = 44, y0 = y + h / 2 - ((lines.length - 1) * lh) / 2 + 12
  return `<path d="${tail}" fill="#fff" ${o}/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="30" fill="#fff" ${o}/><path d="${tail}" fill="#fff" stroke="none"/>` +
    lines.map((l, i) => `<text x="${x + w / 2}" y="${y0 + i * lh}" text-anchor="middle" font-size="34" font-weight="700" fill="${l.c || INK}">${l.t}</text>`).join('')
}

// A sitting cat. (x, y) is where it sits.
const cat = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M60 -45 Q125 -80 100 -135" fill="none" stroke="${INK}" stroke-width="22" stroke-linecap="round"/><path d="M60 -45 Q125 -80 100 -135" fill="none" stroke="#F0A64A" stroke-width="12" stroke-linecap="round"/>
  <path d="M-45 0 Q-62 -72 -20 -90 Q40 -104 60 -48 Q72 -12 55 0 Z" fill="#F0A64A" ${o}/>
  <path d="M-52 -118 L-58 -160 L-26 -138 Z" fill="#F0A64A" ${o}/><path d="M10 -118 L18 -160 L-14 -138 Z" fill="#F0A64A" ${o}/>
  <circle cx="-22" cy="-104" r="40" fill="#F0A64A" ${o}/>
  <path d="M-36 -110 q8 -9 16 0" fill="none" ${o} stroke-width="5"/><path d="M-10 -110 q8 -9 16 0" fill="none" ${o} stroke-width="5"/>
  <path d="M-28 -92 l6 6 6 -6" fill="none" ${o} stroke-width="4"/>
  <line x1="-70" y1="-96" x2="-48" y2="-94" stroke="${INK}" stroke-width="3"/><line x1="-70" y1="-86" x2="-48" y2="-88" stroke="${INK}" stroke-width="3"/>
  <line x1="26" y1="-96" x2="4" y2="-94" stroke="${INK}" stroke-width="3"/><line x1="26" y1="-86" x2="4" y2="-88" stroke="${INK}" stroke-width="3"/>
</g>`


// ── Second design: each slide has its own composition ───────────────
const tw = (t, size) => t.length * size * 0.72            // rough width of heavy capitals

// Heavy capitals, optionally on a slanted gold bar or in an outlined box.
function shout(t, x, y, size, { fill = CRIMSON, anchor = 'middle', rot = 0, bar = false, box = false } = {}) {
  const w = tw(t, size)
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x
  let back = ''
  if (bar) back = `<rect x="${left - 24}" y="${y - size * 0.86}" width="${w + 48}" height="${size * 1.14}" rx="12" fill="${GOLD}"/>`
  if (box) back = `<rect x="${left - 30}" y="${y - size * 0.95}" width="${w + 60}" height="${size * 1.32}" rx="18" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="6"/>`
  return `<g transform="rotate(${rot} ${x} ${y})">${back}<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="900" fill="${bar ? INK : fill}">${t}</text></g>`
}

// A starburst sticker with two short lines.
function sticker(x, y, r, l1, l2, rot = 10) {
  const pts = Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * Math.PI * 2, rr = i % 2 ? r : r * 0.84; return `${Math.cos(a) * rr},${Math.sin(a) * rr}` }).join(' ')
  return `<g transform="translate(${x} ${y}) rotate(${rot})"><polygon points="${pts}" fill="${GOLD}" ${o}/><text y="-6" text-anchor="middle" font-size="${r * 0.32}" font-weight="900" fill="${INK}">${l1}</text><text y="${r * 0.3}" text-anchor="middle" font-size="${r * 0.32}" font-weight="900" fill="${INK}">${l2}</text></g>`
}

const footer = `<rect x="150" y="1258" width="${W - 300}" height="62" rx="31" fill="${GOLD}" ${o} stroke-width="4"/>
  <text x="540" y="1299" text-anchor="middle" font-size="27" font-weight="800" fill="${INK}">smartioushomeschool.com   |   +254 745 021 212</text>`

function page(n, body, { over = '' } = {}) {
  const rays = Array.from({ length: 28 }, (_, i) => { const t = (i / 28) * Math.PI * 2; return `<line x1="540" y1="760" x2="${540 + Math.cos(t) * 1400}" y2="${760 + Math.sin(t) * 1400}" stroke="${GOLD}" stroke-opacity=".08" stroke-width="26"/>` }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Montserrat, sans-serif">
  <rect width="${W}" height="${H}" fill="${SAND}"/>${rays}
  <text x="60" y="84" font-size="26" font-weight="900" fill="${CRIMSON}" letter-spacing="6">SMARTIOUS</text>
  <text x="${W - 60}" y="84" text-anchor="end" font-size="26" font-weight="800" fill="${CRIMSON}" letter-spacing="2">${n} / 5</text>
  ${body}${footer}${over}
</svg>`
}

const line = (t, y, size = 33) => `<text x="540" y="${y}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${INK}">${t}</text>`
const F = 1130   // the floor in scene coordinates


/** Render slides (SVG strings) to PNG files in out/<name>/. */
async function render(name, slides) {
  const dir = path.join(__dirname, 'out', name)
  fs.mkdirSync(dir, { recursive: true })
  const css = [500, 700, 800, 900].map(wt => `@font-face{font-family:Montserrat;font-weight:${wt};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(FONTS, `Montserrat-${wt}.ttf`)).toString('base64')})}`).join('')
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
  for (let i = 0; i < slides.length; i++) {
    await p.setContent(`<style>${css}body{margin:0}</style>${slides[i]}`)
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: path.join(dir, `Smartious-${name}-${i + 1}.png`) })
  }
  await b.close()
  console.log('made', slides.length, 'slides in', dir)
}

module.exports = { W, H, INK, CRIMSON, GOLD, CREAM, SAND, SKIN, SKIN2, HAIR, PJ, PINK, WOOD, WOOD2, o,
  limb, bend, head, slipper, seatedKid, desk, laptopSide, laptopFront, bubble, cat, shout, sticker, page, line, F, render }
