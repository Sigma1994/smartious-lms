/**
 * "Homeschool myths": four myths drawn as monsters, each one busted by a fact.
 * A different cast from the student cartoons: furry monsters, no people.
 *   node tools/brand/social/myth-monsters.js   →   out/myth-monsters/
 *
 * The facts stay within what the website already says: live classes, clubs,
 * families in 40+ countries, qualified subject teachers, Cambridge and
 * Pearson Edexcel examinations. No fees and no statistics.
 */
const { W, H, INK, CRIMSON, GOLD, CREAM, o, shout, sticker, page, render } = require('./cartoon-kit.js')

const TEAL = '#2E8B7A', CORAL = '#E8785A', PLUM = '#8B5FBF', SKY = '#5B9BD9'
const lighten = { [TEAL]: '#8FCFC0', [CORAL]: '#F6B9A6', [PLUM]: '#C7ADE6', [SKY]: '#B4D4F2' }

// A furry monster, drawn around (0,0): about 160 wide and 185 tall each way.
function monster(x, y, s, { color = TEAL, eyes = 2, horns = 'spikes', mood = 'smug', rot = 0 } = {}) {
  const fur = Array.from({ length: 56 }, (_, i) => {
    const a = (i / 56) * Math.PI * 2, r = i % 2 ? 1 : 0.9
    return `${(Math.cos(a) * 160 * r).toFixed(1)},${(Math.sin(a) * 185 * r).toFixed(1)}`
  }).join(' ')
  const eyeAt = { 1: [[0, -50, 62]], 2: [[-58, -55, 44], [58, -55, 44]], 3: [[-78, -50, 32], [0, -72, 36], [78, -50, 32]] }[eyes]
  const look = { smug: [10, 6, 0.46], shock: [0, 0, 0.26], sad: [0, 12, 0.42] }[mood]
  const eye = eyeAt.map(([ex, ey, r]) => `<circle cx="${ex}" cy="${ey}" r="${r}" fill="#fff" ${o}/><circle cx="${ex + look[0] * (r / 44)}" cy="${ey + look[1] * (r / 44)}" r="${r * look[2]}" fill="${INK}"/>` +
    (mood === 'smug' ? `<path d="M${ex - r} ${ey - r * 0.1} A${r} ${r} 0 0 1 ${ex + r} ${ey - r * 0.1} Z" fill="${color}" ${o}/>` : '') +
    (mood === 'sad' ? `<path d="M${ex - r} ${ey - r * 0.45} L${ex + r} ${ey - r * 0.95}" stroke="${INK}" stroke-width="8" stroke-linecap="round" transform="${ex > 0 ? `translate(${2 * ex} 0) scale(-1 1)` : ''}"/>` : '')).join('')
  const mouth = {
    smug: `<path d="M-74 46 Q0 124 74 46 Q0 70 -74 46 Z" fill="${INK}" ${o}/><path d="M-40 56 l12 26 12 -22 z M16 60 l12 22 12 -26 z" fill="#fff"/>`,
    shock: `<ellipse cx="0" cy="74" rx="34" ry="44" fill="${INK}" ${o}/><path d="M-22 44 l10 20 12 -20 12 20 10 -20" fill="#fff"/>`,
    sad: `<path d="M-56 92 Q-28 56 0 78 Q28 56 56 92" fill="none" ${o} stroke-width="9"/>`,
  }[mood]
  const top = {
    spikes: `<path d="M-96 -150 l-22 -70 58 40 z M96 -150 l22 -70 -58 40 z" fill="#F4E3A1" ${o}/>`,
    antennae: `<path d="M-50 -176 q-26 -60 -64 -66 M50 -176 q26 -60 64 -66" fill="none" ${o} stroke-width="9"/><circle cx="-118" cy="-244" r="20" fill="${GOLD}" ${o}/><circle cx="118" cy="-244" r="20" fill="${GOLD}" ${o}/>`,
    one: `<path d="M-26 -178 L0 -270 L26 -178 Z" fill="#F4E3A1" ${o}/>`,
    ears: `<ellipse cx="-140" cy="-120" rx="40" ry="56" fill="${color}" ${o} transform="rotate(-24 -140 -120)"/><ellipse cx="140" cy="-120" rx="40" ry="56" fill="${color}" ${o} transform="rotate(24 140 -120)"/>`,
  }[horns]
  const arms = mood === 'shock'
    ? `<path d="M-150 -10 q-64 -50 -70 -110 M150 -10 q64 -50 70 -110" fill="none" stroke="${INK}" stroke-width="34" stroke-linecap="round"/><path d="M-150 -10 q-64 -50 -70 -110 M150 -10 q64 -50 70 -110" fill="none" stroke="${color}" stroke-width="22" stroke-linecap="round"/>`
    : `<path d="M-150 30 q-56 30 -60 90 M150 30 q56 30 60 90" fill="none" stroke="${INK}" stroke-width="34" stroke-linecap="round"/><path d="M-150 30 q-56 30 -60 90 M150 30 q56 30 60 90" fill="none" stroke="${color}" stroke-width="22" stroke-linecap="round"/>`
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <ellipse cx="-66" cy="186" rx="56" ry="26" fill="${color}" ${o}/><ellipse cx="66" cy="186" rx="56" ry="26" fill="${color}" ${o}/>
    ${top}${arms}
    <polygon points="${fur}" fill="${color}" ${o}/>
    <ellipse cx="0" cy="70" rx="96" ry="92" fill="${lighten[color]}"/>
    ${eye}${mouth}
  </g>`
}

// The crimson BUSTED stamp.
const busted = (x, y, rot = -12, s = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><rect x="-190" y="-66" width="380" height="132" rx="16" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="11"/><rect x="-174" y="-50" width="348" height="100" rx="9" fill="none" stroke="${CRIMSON}" stroke-width="4"/><text y="32" text-anchor="middle" font-size="90" font-weight="900" fill="${CRIMSON}">BUSTED</text></g>`

const chip = (t, x, y, anchor = 'start') => { const w = t.length * 21 + 50, left = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x
  return `<rect x="${left}" y="${y - 44}" width="${w}" height="60" rx="30" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="5"/><text x="${left + w / 2}" y="${y - 3}" text-anchor="middle" font-size="30" font-weight="900" fill="${CRIMSON}" letter-spacing="2">${t}</text>` }

// The fact card: a gold FACT tab on a white card.
function fact(x, y, w, lines) {
  const h = 70 + lines.length * 58
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="26" fill="#fff" ${o}/>
    <rect x="${x + 28}" y="${y - 30}" width="150" height="60" rx="30" fill="${GOLD}" ${o}/><text x="${x + 103}" y="${y + 11}" text-anchor="middle" font-size="32" font-weight="900" fill="${INK}" letter-spacing="3">FACT</text>
    ${lines.map((l, i) => `<text x="${x + 36}" y="${y + 92 + i * 58}" font-size="43" font-weight="800" fill="${INK}">${l}</text>`).join('')}`
}

const slides = [
  // 1. Cover: all four monsters crowd the bottom of the page.
  page(1, `
    ${shout('HOMESCHOOL', 70, 236, 112, { anchor: 'start' })}
    ${shout('MYTHS.', 70, 376, 158, { anchor: 'start' })}
    ${shout('FOUR MONSTERS. ALL BUSTED.', 78, 474, 47, { anchor: 'start', bar: true, rot: -3 })}
    ${sticker(915, 615, 104, 'SWIPE TO', 'BUST THEM', 12)}
    ${monster(900, 1010, 0.92, { color: SKY, horns: 'antennae', eyes: 2, mood: 'smug', rot: 5 })}
    ${monster(180, 1040, 0.9, { color: TEAL, horns: 'spikes', eyes: 2, mood: 'smug', rot: -6 })}
    ${monster(660, 1080, 1.0, { color: PLUM, horns: 'ears', eyes: 3, mood: 'smug', rot: 3 })}
    ${monster(410, 960, 1.12, { color: CORAL, horns: 'one', eyes: 1, mood: 'smug', rot: -2 })}
  `),

  // 2. Monster on the right, words on the left.
  page(2, `
    ${chip('MYTH 1', 70, 215)}
    ${shout('NO', 70, 372, 170, { anchor: 'start' })}
    ${shout('FRIENDS.', 70, 506, 104, { anchor: 'start' })}
    ${monster(850, 700, 0.95, { color: TEAL, horns: 'spikes', eyes: 2, mood: 'shock', rot: 6 })}
    ${busted(790, 925, -10, 0.95)}
    ${fact(70, 1010, 940, ['Live classes, clubs and classmates', 'in 40+ countries.'])}
  `),

  // 3. Monster on the left, words stacked on the right.
  page(3, `
    ${chip('MYTH 2', 1010, 215, 'end')}
    ${shout('NO REAL', 1010, 350, 124, { anchor: 'end' })}
    ${shout('EXAMS.', 1010, 492, 150, { anchor: 'end' })}
    ${monster(250, 730, 1.0, { color: CORAL, horns: 'one', eyes: 1, mood: 'shock', rot: -7 })}
    ${busted(650, 800, 9, 0.95)}
    ${fact(70, 1010, 940, ['The same Cambridge and Pearson', 'Edexcel exams as any school.'])}
  `),

  // 4. Words fill the top, the monster sinks at the bottom.
  page(4, `
    ${chip('MYTH 3', 540, 205, 'middle')}
    ${shout('PARENTS DO', 540, 330, 118)}
    ${shout('THE TEACHING.', 540, 450, 100)}
    ${fact(70, 560, 940, ['Qualified subject teachers teach', 'every lesson, live.'])}
    ${monster(540, 1020, 1.15, { color: PLUM, horns: 'ears', eyes: 3, mood: 'shock' })}
    ${busted(780, 1130, -14, 0.92)}
  `),

  // 5. The last monster is small, sad and leaving.
  page(5, `
    ${chip('MYTH 4', 70, 215)}
    ${shout('UNIVERSITIES', 70, 340, 102, { anchor: 'start' })}
    ${shout('SAY NO.', 70, 476, 150, { anchor: 'start' })}
    ${busted(860, 528, 10, 0.78)}
    ${fact(70, 610, 940, ['IGCSE and A Level open doors', 'at universities worldwide.'])}
    <path d="M150 1215 q200 -30 420 -6" fill="none" stroke="#C9B98F" stroke-width="6" stroke-dasharray="4 22" stroke-linecap="round"/>
    ${monster(770, 1030, 0.78, { color: SKY, horns: 'antennae', eyes: 2, mood: 'sad', rot: 6 })}
    <g ${o}><line x1="880" y1="1050" x2="990" y2="900" stroke-width="10"/><circle cx="1000" cy="890" r="44" fill="${GOLD}"/><path d="M972 868 q28 -26 56 0" fill="none"/></g>
    ${shout('MYTHS OUT. LEARNING IN.', 70, 1150, 44, { anchor: 'start', bar: true, rot: -3 })}
  `),
]

render('myth-monsters', slides)
