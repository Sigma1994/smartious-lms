/**
 * "Online school life": five true stories from homes that learn online.
 *   node tools/brand/social/online-school-life.js   →   out/online-school-life/
 */
const { W, H, INK, CRIMSON, GOLD, CREAM, SAND, SKIN, SKIN2, HAIR, PJ, PINK, WOOD, WOOD2, o,
  limb, bend, head, slipper, seatedKid, desk, laptopSide, laptopFront, bubble, cat, shout, sticker, page, line, F, render } = require('./cartoon-kit.js')

const slides = [
  // 1. Cover: the head peeks over the contact bar, fingers and all.
  page(1, `
    ${shout('CAMERA', 70, 290, 150, { anchor: 'start' })}
    ${shout('ON.', 70, 430, 150, { anchor: 'start' })}
    ${shout('CHAOS OFF-SCREEN.', 78, 545, 62, { anchor: 'start', bar: true, rot: -3 })}
    ${sticker(905, 236, 112, '5 TRUE', 'STORIES', 12)}
    ${head(540, 1010, 1.38, { mood: 'grin' })}
  `, { over: `<g fill="${SKIN}" ${o}>${[250, 292, 334, 376, 704, 746, 788, 830].map(x => `<ellipse cx="${x}" cy="1244" rx="21" ry="23"/>`).join('')}</g>` }),

  // 2. A camera line cuts the picture in two.
  page(2, `
    ${shout('BUSINESS ON TOP.', 540, 235, 78, { box: true })}
    <g transform="translate(60 40)">
      <line x1="60" y1="${F}" x2="900" y2="${F}" stroke="#C9B98F" stroke-width="5" stroke-linecap="round"/>
      ${seatedKid(300, F - 215, { mood: 'wink' })}
      ${desk(480, 800, F - 320, F)}
      ${laptopSide(560, F - 320)}
    </g>
    ${bubble(640, 380, 390, 110, [{ t: 'Cameras on, please.' }], 800, 660)}
    <line x1="40" y1="905" x2="1040" y2="905" stroke="${CRIMSON}" stroke-width="7" stroke-dasharray="26 18" stroke-linecap="round"/>
    <g transform="rotate(-3 850 905)"><rect x="700" y="872" width="310" height="62" rx="31" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="5"/><text x="855" y="914" text-anchor="middle" font-size="26" font-weight="900" fill="${CRIMSON}">CAMERA STOPS HERE</text></g>
    ${shout('BEDTIME BELOW.', 750, 1222, 50, { bar: true, rot: -3 })}
  `),

  // 3. The frozen screen up top, the truth down below.
  page(3, `
    ${shout('WI-FI:', 70, 230, 70, { anchor: 'start' })}
    ${shout('FROZEN.', 70, 345, 102, { anchor: 'start' })}
    <g transform="rotate(7 800 400)">${laptopFront(600, 200, 400, 360, `
      ${head(184, 160, 0.52, { mood: 'frozen' })}
      <g transform="translate(184 160)">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="${Math.cos(i * Math.PI / 4) * 146}" cy="${Math.sin(i * Math.PI / 4) * 146}" r="${6 + i * 1.5}" fill="${INK}" opacity="${0.15 + i * 0.1}"/>`).join('')}</g>
      <rect x="84" y="276" width="200" height="40" rx="20" fill="#fff" stroke="${INK}" stroke-width="4"/><text x="184" y="304" text-anchor="middle" font-size="22" font-weight="700" fill="${INK}">Reconnecting</text>`)}</g>
    <text x="640" y="760" text-anchor="middle" font-size="150" font-weight="900" font-style="italic" fill="${CRIMSON}" transform="rotate(-10 640 715)">VS</text>
    ${head(300, 960, 1.0, { mood: 'side' })}
    <ellipse cx="640" cy="1185" rx="170" ry="34" fill="#fff" ${o}/>
    <path d="M530 1170 Q640 1100 750 1170 Q640 1210 530 1170 Z" fill="#E7B76A" ${o}/><path d="M570 1160 q20 -18 44 -6 M640 1145 q26 -10 48 6 M610 1178 q30 6 60 -4" fill="none" stroke="#B9822E" stroke-width="5" stroke-linecap="round"/>
    ${bend(560, 1200, 520, 1100, 440, 1060, 44, '#fff')}<circle cx="430" cy="1052" r="32" fill="${SKIN}" ${o}/>
    <path d="M380 1030 Q420 1000 465 1045 Q420 1055 380 1030 Z" fill="#E7B76A" ${o}/>
    ${shout('CHAPATI:', 1010, 860, 58, { anchor: 'end', fill: INK })}
    ${shout('STILL WARM.', 1005, 950, 66, { anchor: 'end', bar: true, rot: -3 })}
  `),

  // 4. Stealth mode, stamped FAILED, with a chorus of greetings.
  page(4, `
    ${shout('STEALTH MODE:', 470, 235, 84, { box: true })}
    <g transform="rotate(-12 870 330)"><rect x="700" y="268" width="340" height="124" rx="14" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="10"/><rect x="714" y="282" width="312" height="96" rx="8" fill="none" stroke="${CRIMSON}" stroke-width="4"/><text x="870" y="362" text-anchor="middle" font-size="84" font-weight="900" fill="${CRIMSON}">FAILED</text></g>
    <g transform="translate(20 72)">
      <line x1="80" y1="${F}" x2="1000" y2="${F}" stroke="#C9B98F" stroke-width="5" stroke-linecap="round"/>
      ${limb(170, F - 150, 156, F - 26, 30, SKIN2)}${limb(222, F - 150, 240, F - 26, 30, SKIN2)}
      <path d="M136 ${F - 26} q14 -14 34 2 l14 22 q-30 8 -50 0 z" fill="${CRIMSON}" ${o}/><path d="M222 ${F - 26} q14 -14 34 2 l14 22 q-30 8 -50 0 z" fill="${CRIMSON}" ${o}/>
      <path d="M110 ${F - 140} Q120 ${F - 440} 200 ${F - 450} Q280 ${F - 440} 290 ${F - 140} Z" fill="#2E8B7A" ${o}/>
      <path d="M136 ${F - 250} q64 26 128 0 M128 ${F - 190} q72 26 144 0" fill="none" stroke="${GOLD}" stroke-width="8" stroke-linecap="round"/>
      ${head(200, F - 560, 0.6, { mood: 'shock', skin: SKIN2, hair: 'wrap', glasses: false })}
      ${bend(245, F - 400, 310, F - 360, 352, F - 372, 34, '#2E8B7A')}<circle cx="358" cy="${F - 374}" r="20" fill="${SKIN2}" ${o}/>
      <rect x="312" y="${F - 398}" width="150" height="14" rx="7" fill="${WOOD2}" ${o}/>
      <path d="M360 ${F - 398} v-40 h56 v40 z" fill="#fff" ${o}/><path d="M416 ${F - 430} q26 4 0 26" fill="none" ${o}/>
      <path d="M372 ${F - 452} q-12 -18 0 -34 M400 ${F - 452} q-12 -18 0 -34" fill="none" stroke="#9AA3AF" stroke-width="5" stroke-linecap="round"/>
      ${seatedKid(520, F - 215, { mood: 'shock' })}
      ${desk(695, 970, F - 320, F)}
      ${laptopSide(760, F - 320)}
    </g>
    ${bubble(770, 470, 250, 84, [{ t: 'Hi, Mum!' }], 960, 720)}
    <g transform="rotate(8 880 640)">${bubble(810, 590, 220, 76, [{ t: 'Mum! Hi!' }], 965, 720)}</g>
    <g transform="rotate(-7 700 600)">${bubble(690, 575, 110, 70, [{ t: 'Hi!' }], 955, 725)}</g>
  `),

  // 5. The cat takes the whole stage.
  page(5, `
    ${shout('ATTENDANCE: 100%.', 540, 230, 76, { box: true })}
    ${shout('HOMEWORK: 0%.', 540, 352, 70, { bar: true, rot: -2 })}
    ${head(850, 640, 0.72, { mood: 'sad' })}
    ${laptopFront(170, 600, 640, 380, `
      <text x="304" y="62" text-anchor="middle" font-size="32" font-weight="800" fill="${INK}">Register: 1 student, 1 cat</text>
      <rect x="40" y="92" width="160" height="100" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/><rect x="224" y="92" width="160" height="100" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/><rect x="408" y="92" width="160" height="100" rx="10" fill="#fff" stroke="${INK}" stroke-width="4"/>
      <circle cx="120" cy="134" r="27" fill="${SKIN2}" stroke="${INK}" stroke-width="4"/><circle cx="304" cy="134" r="27" fill="${SKIN}" stroke="${INK}" stroke-width="4"/><circle cx="488" cy="134" r="27" fill="#C68B5E" stroke="${INK}" stroke-width="4"/>`)}
    ${cat(470, 1150, 2.5)}
    <g transform="translate(170 560) rotate(-14)"><path d="M-30 46 l-16 98 46 -32 46 32 -16 -98 z" fill="${CRIMSON}" ${o}/><circle r="72" fill="${GOLD}" ${o}/><text y="-6" text-anchor="middle" font-size="38" font-weight="900" fill="${INK}">100%</text><text y="28" text-anchor="middle" font-size="19" font-weight="800" fill="${INK}">PRESENT</text></g>
    ${line('Real homes. Real teachers. Real learning.', 1222, 34)}
  `),
]


render('online-school-life', slides)
