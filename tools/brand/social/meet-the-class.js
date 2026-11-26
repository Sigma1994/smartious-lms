/**
 * "Meet the class": four classmates every online lesson has.
 *   node tools/brand/social/meet-the-class.js   →   out/meet-the-class/
 */
const { W, H, INK, CRIMSON, GOLD, CREAM, SAND, SKIN, SKIN2, HAIR, WOOD, WOOD2, o,
  bend, head, seatedKid, desk, laptopSide, laptopFront, bubble, shout, sticker, page, line, F, render } = require('./cartoon-kit.js')

const TAN = '#C68B5E'

// One tile of a video call: a face, cropped, with a name chip.
const tile = (x, y, w, h, face, name) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="26" fill="#fff" ${o}/>
  <svg x="${x + 6}" y="${y + 6}" width="${w - 12}" height="${h - 12}" viewBox="0 0 ${w - 12} ${h - 12}">${face}</svg>
  <rect x="${x + 18}" y="${y + h - 64}" width="${name.length * 17 + 44}" height="46" rx="23" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="4"/>
  <text x="${x + 40}" y="${y + h - 32}" font-size="25" font-weight="800" fill="${CRIMSON}">${name}</text>`

// A microphone with a line through it.
const muted = (x, y, r) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${CREAM}" stroke="${CRIMSON}" stroke-width="10"/>
  <rect x="${-r * 0.2}" y="${-r * 0.56}" width="${r * 0.4}" height="${r * 0.7}" rx="${r * 0.2}" fill="${INK}"/>
  <path d="M${-r * 0.38} ${-r * 0.02} Q${-r * 0.38} ${r * 0.34} 0 ${r * 0.34} Q${r * 0.38} ${r * 0.34} ${r * 0.38} ${-r * 0.02}" fill="none" stroke="${INK}" stroke-width="${r * 0.09}" stroke-linecap="round"/>
  <line x1="0" y1="${r * 0.34}" x2="0" y2="${r * 0.58}" stroke="${INK}" stroke-width="${r * 0.09}" stroke-linecap="round"/>
  <line x1="${-r * 0.62}" y1="${-r * 0.62}" x2="${r * 0.62}" y2="${r * 0.62}" stroke="${CRIMSON}" stroke-width="${r * 0.14}" stroke-linecap="round"/></g>`

const slides = [
  // 1. Cover: the call grid.
  page(1, `
    ${shout('MEET THE', 70, 240, 112, { anchor: 'start' })}
    ${shout('CLASS.', 70, 372, 150, { anchor: 'start' })}
    ${shout('WHICH ONE IS YOURS?', 78, 468, 54, { anchor: 'start', bar: true, rot: -3 })}
    ${sticker(905, 250, 112, '4 TYPES', '1 LESSON', 12)}
    ${tile(70, 540, 455, 330, head(222, 190, 0.6, { mood: 'talk' }), 'On mute')}
    ${tile(555, 540, 455, 330, head(222, 196, 0.56, { mood: 'grin', hair: 'puffs', skin: SKIN2 }), 'Early')}
    ${tile(70, 895, 455, 330, head(222, 190, 0.6, { mood: 'side', hair: 'flat', skin: TAN, glasses: false }), 'Snacking')}
    ${tile(555, 895, 455, 330, head(222, 176, 0.52, { mood: 'shock', hair: 'braids' }), 'Hello?')}
  `),

  // 2. The mute champion.
  page(2, `
    ${shout('THE MUTE CHAMPION.', 540, 232, 68, { box: true })}
    ${head(390, 800, 1.18, { mood: 'talk' })}
    ${muted(880, 610, 112)}
    <g fill="#fff" ${o}><circle cx="690" cy="900" r="16"/><circle cx="745" cy="870" r="24"/><ellipse cx="860" cy="820" rx="110" ry="62"/></g>
    <g fill="${INK}"><circle cx="825" cy="820" r="9"/><circle cx="860" cy="820" r="9"/><circle cx="895" cy="820" r="9"/></g>
    ${bubble(600, 330, 400, 96, [{ t: 'You are on mute.' }], 1045, 470)}
    ${shout('BRILLIANT. AND SILENT.', 620, 1205, 52, { bar: true, rot: -3 })}
  `),

  // 3. The early bird.
  page(3, `
    ${shout('THE EARLY', 70, 228, 100, { anchor: 'start' })}
    ${shout('BIRD.', 70, 352, 140, { anchor: 'start' })}
    <g transform="rotate(4 850 300)"><rect x="700" y="150" width="300" height="300" rx="20" fill="#27365A" ${o}/>
      <line x1="850" y1="150" x2="850" y2="450" stroke="${INK}" stroke-width="6"/><line x1="700" y1="300" x2="1000" y2="300" stroke="${INK}" stroke-width="6"/>
      <path d="M800 205 a44 44 0 1 0 44 60 a34 34 0 0 1 -44 -60 z" fill="#F4E3A1"/>
      <g fill="#F4E3A1"><circle cx="920" cy="210" r="5"/><circle cx="960" cy="260" r="4"/><circle cx="745" cy="360" r="4"/><circle cx="930" cy="390" r="5"/><circle cx="780" cy="410" r="3"/></g></g>
    <g transform="translate(90 230) scale(0.88)">
      <line x1="60" y1="${F}" x2="940" y2="${F}" stroke="#C9B98F" stroke-width="5" stroke-linecap="round"/>
      ${seatedKid(300, F - 215, { mood: 'grin' })}
      ${desk(480, 860, F - 320, F)}
      ${laptopSide(540, F - 320)}
      <g transform="translate(790 ${F - 320})"><circle cx="0" cy="-58" r="50" fill="#fff" ${o}/><line x1="0" y1="-58" x2="0" y2="-92" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><line x1="0" y1="-58" x2="0" y2="-34" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
        <circle cx="-34" cy="-104" r="14" fill="${GOLD}" ${o}/><circle cx="34" cy="-104" r="14" fill="${GOLD}" ${o}/><line x1="-26" y1="-12" x2="-36" y2="0" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><line x1="26" y1="-12" x2="36" y2="0" stroke="${INK}" stroke-width="7" stroke-linecap="round"/></g>
      <g transform="translate(330 ${F - 835})"><ellipse cx="0" cy="0" rx="44" ry="34" fill="${GOLD}" ${o}/><circle cx="34" cy="-22" r="24" fill="${GOLD}" ${o}/><path d="M54 -24 l26 6 -26 8 z" fill="${CRIMSON}" ${o} stroke-width="4"/><circle cx="40" cy="-28" r="5" fill="${INK}"/><path d="M-30 0 q-28 -4 -40 -26" fill="none" ${o}/><line x1="-8" y1="32" x2="-8" y2="52" stroke="${INK}" stroke-width="5"/><line x1="12" y1="32" x2="12" y2="52" stroke="${INK}" stroke-width="5"/></g>
    </g>
    ${shout('LOGGED IN AT 6:00.', 1010, 560, 38, { anchor: 'end', bar: true, rot: -3 })}
    ${shout('CLASS IS AT 8:00.', 1010, 640, 38, { anchor: 'end', fill: INK })}
  `),

  // 4. The snack reviewer.
  page(4, `
    ${shout('CAMERA OFF.', 540, 232, 92, { box: true })}
    ${shout('KITCHEN OPEN.', 540, 356, 74, { bar: true, rot: -2 })}
    ${laptopFront(70, 500, 420, 360, `
      <rect width="388" height="328" fill="#2B3344"/>
      <g transform="translate(194 140)" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="-70" y="-42" width="100" height="84" rx="14"/><path d="M30 -14 l44 -24 v76 l-44 -24"/><line x1="-96" y1="-66" x2="96" y2="66" stroke="${GOLD}"/></g>
      <rect x="94" y="252" width="200" height="44" rx="22" fill="#fff"/><text x="194" y="283" text-anchor="middle" font-size="24" font-weight="800" fill="${INK}">Camera off</text>`)}
    ${head(790, 720, 0.92, { mood: 'side', hair: 'flat', skin: TAN, glasses: false })}
    <ellipse cx="600" cy="1150" rx="190" ry="36" fill="#fff" ${o}/>
    <g ${o}><path d="M470 1140 l70 -70 70 70 z" fill="#D9963F"/><path d="M560 1140 l70 -80 70 80 z" fill="#E0A552"/><path d="M510 1075 l66 -66 66 66 z" fill="#E7B76A"/></g>
    <path d="M660 1100 Q760 1040 800 1120" fill="none" stroke="${INK}" stroke-width="40" stroke-linecap="round"/><path d="M660 1100 Q760 1040 800 1120" fill="none" stroke="#F2C744" stroke-width="28" stroke-linecap="round"/>
    <g ${o}><rect x="870" y="960" width="110" height="170" rx="12" fill="${CREAM}"/><rect x="870" y="1010" width="110" height="60" fill="${GOLD}"/><line x1="950" y1="960" x2="978" y2="900" stroke="${INK}" stroke-width="10"/></g>
    ${bend(980, 890, 940, 800, 880, 770, 44, '#fff')}<circle cx="872" cy="762" r="30" fill="${TAN}" ${o}/>
    <path d="M826 742 l44 -40 30 52 z" fill="#E0A552" ${o}/>
    ${line('Five-star reviews. Zero crumbs on camera.', 1226, 32)}
  `),

  // 5. Can you hear me?
  page(5, `
    ${shout('HELLO? HELLO?', 540, 232, 88, { box: true })}
    <g transform="rotate(-6 250 430)">${bubble(70, 380, 370, 90, [{ t: 'Can you hear me?' }], 380, 600)}</g>
    <g transform="rotate(5 800 400)">${bubble(620, 350, 390, 90, [{ t: 'Can you hear me?' }], 760, 600)}</g>
    <g transform="rotate(-3 560 540)">${bubble(360, 500, 380, 90, [{ t: 'Can you hear me?' }], 540, 650)}</g>
    ${head(540, 930, 1.3, { mood: 'talk', hair: 'braids' })}
    ${shout('YES. ALL SIX TIMES.', 540, 1226, 50, { bar: true, rot: -2 })}
  `),
]

render('meet-the-class', slides)
