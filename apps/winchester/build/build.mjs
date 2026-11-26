/**
 * build.mjs: writes the Winchester site into dist/.
 *
 *   node build/build.mjs
 *
 * It copies the main site (index.html, assets) as it is, then writes one real
 * HTML page for every city, subject, language and test preparation address,
 * plus sitemap.xml. Netlify runs this on every deploy (see netlify.toml).
 * All wording and facts come from build/data.mjs.
 */
import { mkdirSync, writeFileSync, readFileSync, cpSync, rmSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RATE, MARKETS, COUNTRIES, CITIES, SERVICES, LANGS, TESTS, topicsFor, levelFor } from './data.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'dist')
const ORIGIN = 'https://winchestertuitionacademy.com'
const BRAND = 'Winchester'
const TRAVEL = 8
const today = new Date().toISOString().slice(0, 10)

const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))
const an = w => (/^[aeiou]/i.test(w) || /^(IB|IGCSE|IELTS|SAT|ACT|A-Level)/.test(w) ? 'an' : 'a')
// "an IGCSE Maths tutor", but "French lessons" and "IGCSE Maths tuition" take no article.
const withArticle = label => / tutor$/.test(label) ? an(label) + ' ' + label : label
const pages = []            // { path, html }
const urls = []             // sitemap entries

// ── Shared pieces ────────────────────────────────────────────────────
const ART = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="a-books" viewBox="0 0 150 120"><rect x="14" y="78" width="124" height="30" rx="5" fill="#002147"/><rect x="24" y="84" width="104" height="18" rx="2" fill="#FBF6EA"/><rect x="14" y="78" width="26" height="30" rx="5" fill="#0B2F5E"/><rect x="2" y="46" width="132" height="32" rx="5" fill="#A31F34"/><rect x="96" y="46" width="12" height="32" fill="#E8C36A"/><rect x="26" y="14" width="112" height="32" rx="5" fill="#E8C36A"/><rect x="36" y="20" width="94" height="20" rx="2" fill="#FBF6EA"/><rect x="26" y="14" width="24" height="32" rx="5" fill="#C9973A"/></symbol>
<symbol id="a-open" viewBox="0 0 160 110"><path d="M80 22Q44 0 6 14V96Q44 82 80 104Q116 82 154 96V14Q116 0 80 22Z" fill="#002147"/><path d="M80 28Q46 10 14 20V86Q46 76 80 94Z" fill="#fff"/><path d="M80 28Q114 10 146 20V86Q114 76 80 94Z" fill="#FBF6EA"/><path d="M26 34Q48 28 68 38M26 48Q48 42 68 52M26 62Q48 56 68 66M92 38Q112 28 134 34M92 52Q112 42 134 48M92 66Q112 56 134 62" stroke="#C9973A" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M112 14v34l9-8 9 8V12z" fill="#A31F34"/></symbol>
<symbol id="a-laptop" viewBox="0 0 170 120"><rect x="24" y="6" width="122" height="82" rx="9" fill="#002147"/><rect x="33" y="15" width="104" height="64" rx="4" fill="#BFD3EE"/><circle cx="85" cy="42" r="13" fill="#E8C36A"/><path d="M62 79q23-30 46 0z" fill="#A31F34"/><rect x="42" y="22" width="26" height="6" rx="3" fill="#fff"/><path d="M4 92h162l-10 20H14z" fill="#C9973A"/><rect x="66" y="96" width="38" height="6" rx="3" fill="#FBF6EA"/></symbol>
<symbol id="a-pencil" viewBox="0 0 150 40"><path d="M2 8h20v24H2z" fill="#A31F34"/><path d="M22 8h12v24H22z" fill="#BFD3EE"/><path d="M34 8h82v24H34z" fill="#E8C36A"/><path d="M34 16h82v8H34z" fill="#C9973A"/><path d="M116 8l32 12-32 12z" fill="#F3DFC0"/><path d="M136 15.5l12 4.5-12 4.5z" fill="#002147"/></symbol>
<symbol id="a-globe" viewBox="0 0 120 140"><circle cx="60" cy="56" r="50" fill="#BFD3EE"/><path d="M34 22q20 4 14 20t-22 10q-6 14 6 26-16-8-20-26 2-20 22-30zM72 40q18-6 30 8 6 20-6 38-10-6-6-20-18-2-18-26zM50 84q14-2 18 12-6 10-14 8z" fill="#1E6B4A"/><circle cx="60" cy="56" r="50" fill="none" stroke="#002147" stroke-width="5"/><path d="M60 106v16M34 132h52" stroke="#002147" stroke-width="7" stroke-linecap="round"/></symbol>
<symbol id="a-cap" viewBox="0 0 150 110"><path d="M34 52v30q41 26 82 0V52z" fill="#0B2F5E"/><path d="M75 8l73 34-73 34L2 42z" fill="#002147"/><path d="M128 50v34" stroke="#C9973A" stroke-width="5" stroke-linecap="round"/><circle cx="128" cy="90" r="8" fill="#E8C36A"/></symbol>
<symbol id="a-talk" viewBox="0 0 130 110"><path d="M16 4h98q12 0 12 12v52q0 12-12 12H56L30 104V80H16Q4 80 4 68V16Q4 4 16 4z" fill="#A31F34"/><path d="M28 60l14-36 14 36M33 48h18" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M72 60V44q0-12 12-12t12 12v16M72 48h24" stroke="#E8C36A" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/></symbol>
</defs></svg>`
const art = (id, vb, style) => `<svg class="art" style="${style}" viewBox="${vb}" aria-hidden="true"><use href="#${id}"/></svg>`
const HERO_ART = {
  tuition: art('a-open', '0 0 160 110', 'left:-11%;top:12%;width:120px;rotate:-10deg') + art('a-pencil', '0 0 150 40', 'left:38%;top:6%;width:110px;rotate:-24deg') + art('a-books', '0 0 150 120', 'left:40%;bottom:6%;width:104px;rotate:7deg') + art('a-cap', '0 0 150 110', 'right:1%;top:6%;width:104px;rotate:10deg'),
  language: art('a-talk', '0 0 130 110', 'left:-9%;top:12%;width:92px;rotate:-8deg') + art('a-globe', '0 0 120 140', 'left:40%;bottom:5%;width:84px;rotate:8deg') + art('a-open', '0 0 160 110', 'left:37%;top:5%;width:110px;rotate:9deg') + art('a-pencil', '0 0 150 40', 'right:1%;top:9%;width:110px;rotate:28deg'),
  test: art('a-laptop', '0 0 170 120', 'left:-11%;top:12%;width:118px;rotate:-8deg') + art('a-cap', '0 0 150 110', 'left:38%;top:5%;width:100px;rotate:-10deg') + art('a-pencil', '0 0 150 40', 'left:40%;bottom:8%;width:110px;rotate:22deg') + art('a-books', '0 0 150 120', 'right:1%;top:6%;width:100px;rotate:8deg'),
  city: art('a-globe', '0 0 120 140', 'left:-8%;top:12%;width:84px;rotate:-8deg') + art('a-open', '0 0 160 110', 'left:37%;top:5%;width:112px;rotate:8deg') + art('a-laptop', '0 0 170 120', 'left:39%;bottom:6%;width:110px;rotate:-6deg') + art('a-talk', '0 0 130 110', 'right:1%;top:7%;width:88px;rotate:8deg'),
}

const header = `<header class="top"><div class="wrap">
  <a class="brand" href="/" aria-label="Winchester Tuition and Languages, home"><img src="/assets/crest.png" alt="" width="31" height="50"><div><b>Winchester</b><span>Tuition &amp; Languages</span></div></a>
  <nav aria-label="Main"><a href="/tuition">Tuition</a><a href="/languages">Languages</a><a href="/test-prep">Test prep</a><a href="/tutors">Cities</a><a href="/how-it-works">How it works</a><a href="/fees">Fees</a><a href="/blog">Blog</a></nav>
  <a class="btn gold sm" href="#request">Request a tutor</a>
</div></header>`
const footer = `<footer><div class="wrap">
  <div class="fbrand"><img src="/assets/crest.png" alt="" width="40" height="64"><div><b>Winchester Tuition &amp; Languages</b><small>Part of Smartious Education</small></div></div>
  <div class="flinks">
    <a href="/tuition">Tuition</a> · <a href="/languages">Languages</a> · <a href="/test-prep">Test prep</a> · <a href="/tutors">Tutors by city</a> · <a href="/fees">Fees</a> · <a href="/countries">Countries</a> · <a href="/blog">Blog</a> · <a href="/teach">Teach with us</a><br>
    WhatsApp <a href="https://wa.me/254745021212">+254 745 021 212</a> · <a href="mailto:hello@smartioushomeschool.com">hello@smartioushomeschool.com</a><br>
    <small>Winchester Tuition &amp; Languages is part of Smartious Edtech.</small>
  </div>
</div></footer>`

function shell({ path, title, desc, body, ld = [], image = '/assets/hero.webp' }) {
  const url = ORIGIN + path
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="icon" type="image/png" href="/assets/crest.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Winchester Tuition &amp; Languages">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}${image}">
<meta name="theme-color" content="#002147">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700&family=Source+Serif+4:ital,opsz,wght@0,8..60,600;0,8..60,700;1,8..60,600&display=swap">
<link rel="stylesheet" href="/assets/pages.css">
${ld.map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
${ART}
${header}
<main>
${body}
</main>
${footer}
<script src="/assets/pages.js" defer></script>
</body>
</html>
`
}
const add = pg => { pages.push({ path: pg.path, html: shell(pg) }); urls.push(pg.path) }

const crumbs = list => `<nav class="crumbs" aria-label="Breadcrumb">${list.map(([t, h], i) => h && i < list.length - 1 ? `<a href="${h}">${esc(t)}</a><span>/</span>` : `<b>${esc(t)}</b>`).join('')}</nav>`
const crumbLd = list => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list.map(([t, h], i) => ({ '@type': 'ListItem', position: i + 1, name: t, item: ORIGIN + h })) })
const faqLd = faqs => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })
const ORG = { '@type': 'Organization', name: 'Winchester Tuition & Languages', url: ORIGIN + '/', parentOrganization: { '@type': 'Organization', name: 'Smartious Edtech' } }
const serviceLd = (name, desc, rate, area) => ({ '@context': 'https://schema.org', '@type': 'Service', name, description: desc, serviceType: 'Private tutoring', provider: ORG, areaServed: area, offers: { '@type': 'Offer', price: String(rate), priceCurrency: 'USD', description: 'Per one-hour lesson, one to one' } })

const faqHtml = faqs => `<section class="sec"><div class="wrap narrow"><div class="eyebrow">Questions</div><h2>Parents and students ask</h2><div class="faqs">${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>`
const chips = list => `<ul class="ticks">${list.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`
const linkGrid = list => `<div class="links">${list.map(([t, h, s]) => `<a href="${h}"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}</a>`).join('')}</div>`
const steps = (one, where) => `<ol class="steps">
  <li><b>Request</b><span>Tell us the subject, the level and the times that suit you.</span></li>
  <li><b>Match</b><span>We choose a Winchester tutor who teaches that syllabus.</span></li>
  <li><b>Learn</b><span>Lessons are ${one}, ${where}.</span></li>
  <li><b>Report</b><span>You receive a written report after every lesson.</span></li>
</ol>`

// People cut out of our own photos. They stand openly on a colour shape, and
// each page picks one from its list by its address, so neighbouring pages differ.
const CUTS = {
  'cut-tutor': { alt: 'A tutor guiding a student through written work' },
  'cut-learner': { alt: 'A learner on a beanbag, working on a laptop', wide: true },
  'cut-learner-2': { alt: 'A student on a beanbag, working on a laptop', wide: true },
  'cut-online': { alt: 'A student wearing a headset, working at a computer', wide: true },
  'cut-graduate': { alt: 'A graduate in a gown holding a certificate' },
  hero: { alt: 'A student with headphones and a laptop, smiling' },
}
const PICK = { tuition: ['cut-tutor', 'cut-learner-2', 'hero', 'cut-tutor', 'cut-graduate'], language: ['cut-learner', 'hero', 'cut-learner-2'], test: ['cut-online', 'cut-graduate', 'cut-learner-2'], city: ['cut-tutor', 'cut-learner', 'hero', 'cut-learner-2', 'cut-online'] }
const SHAPES = ['', 'o-blue', 'o-rose', 'o-navy']
const hashOf = t => [...t].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7)
const pickCut = (kind, path) => PICK[kind][hashOf(path) % PICK[kind].length]
const pickShape = path => SHAPES[hashOf(path + 'shape') % SHAPES.length]
// City photos that already show a person take no second figure in front.
const PEOPLED = ['berlin', 'accra', 'cairo']
const SCENES = { nairobi: 'The Nairobi skyline at night', dubai: 'The Dubai coastline', berlin: 'The Brandenburg Gate in Berlin', accra: 'Black Star Gate in Accra', cairo: 'A museum hall in Cairo' }

function hero({ kind, crumb, eyebrow, h1, sub, pills, img, scene, shape = '', tags = [] }) {
  return `<section class="phero ${kind}"><div class="wrap">
  ${HERO_ART[kind] || HERO_ART.tuition}
  <div class="txt">
    ${crumbs(crumb)}
    <div class="eyebrow">${esc(eyebrow)}</div>
    <h1>${h1}</h1>
    <p class="lead">${esc(sub)}</p>
    <ul class="pills">${pills.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <div class="cta"><a class="btn navy" href="#request">Request a tutor</a><a class="btn ghost" href="/fees">See fees</a></div>
  </div>
  <div class="pic"><div class="open ${shape}"><span class="blob"></span><span class="ring"></span>${scene ? `<img class="scene" src="/assets/${scene[0]}.webp" alt="${esc(scene[1])}" loading="eager">` : ''}${img ? `<img class="cut${scene ? ' front' : CUTS[img].wide ? ' wide' : ''}" src="/assets/${img}.webp" alt="${esc(CUTS[img].alt)}" loading="eager">` : ''}${tags.map((t, i) => `<span class="tag t${i + 1}${i % 2 ? ' g' : ''}">${esc(t)}</span>`).join('')}</div></div>
</div></section>`
}

function form({ heading, service, city, country, levels, kind }) {
  return `<section class="sec request" id="request"><div class="wrap narrow">
  <div class="eyebrow">Start here</div><h2>${esc(heading)}</h2>
  <p class="muted">Tell us what you need. We reply with a tutor match and a lesson plan, usually by WhatsApp or email.</p>
  <form class="lead" data-service="${esc(service)}" data-city="${esc(city || '')}" data-country="${esc(country || '')}" data-kind="${kind}">
    <label>Your name<input name="name" required autocomplete="name"></label>
    <label>WhatsApp number or email<input name="contact" required autocomplete="tel"></label>
    <label>${kind === 'language' ? 'Who is learning' : 'Level'}<select name="level">${levels.map(l => `<option>${esc(l)}</option>`).join('')}</select></label>
    <label>Days and times that suit you<input name="when" placeholder="For example, weekdays after 4 pm"></label>
    <p class="err" hidden></p>
    <button class="btn gold" type="submit">Send request</button>
  </form>
  <div class="done" hidden><h3>Thank you. We have your request.</h3><p>We will be in touch with a tutor match. You can also message us on WhatsApp at +254 745 021 212.</p></div>
</div></section>`
}
const LEVEL_OPTS = {
  igcse: ['Year 9', 'Year 10', 'Year 11', 'Retake or private candidate'], gcse: ['Year 9', 'Year 10', 'Year 11', 'Retake or private candidate'],
  alevel: ['Year 12 (AS)', 'Year 13 (A2)', 'Retake or private candidate'], ib: ['Pre-Diploma (MYP or Year 11)', 'DP Year 1', 'DP Year 2'],
  us: ['Elementary school', 'Middle school', 'High school', 'AP course'], cbc: ['Grade 1 to 3', 'Grade 4 to 6', 'Grade 7 to 9'],
  language: ['A child (under 12)', 'A teenager', 'An adult'], test: ['First attempt', 'Retaking for a higher score'],
}

// ── Lookups and wording ──────────────────────────────────────────────
const cityOf = Object.fromEntries(CITIES.map(x => [x.slug, x]))
const marketOf = city => MARKETS[COUNTRIES[city.country].market]
const offered = city => {
  const co = COUNTRIES[city.country], m = MARKETS[co.market]
  return [...m.services.map(k => SERVICES[k]), ...co.langs.map(k => LANGS[k]), ...m.tests.map(k => TESTS[k])]
}
const where = city => city.inPerson ? `online or at your home in ${city.name}` : 'live online'
const mode = city => city.inPerson ? 'Online and in person' : 'Online'
const cityPath = city => `/tutors/${city.slug}`
const svcPath = (city, s) => `/tutors/${city.slug}/${s.slug}`
const globalPath = s => s.kind === 'language' ? `/languages/${s.slug}` : s.kind === 'test' ? `/test-prep/${s.slug}` : `/tuition/${s.slug}`
const rateOf = s => s.kind === 'language' ? RATE.language : s.kind === 'test' ? RATE.test : levelFor(s).rate
const shortLang = l => l.key === 'mandarin' ? 'Mandarin' : l.name

// Heading, title and description for one service, in a city or worldwide.
// Titles are kept to 65 characters or fewer so search results show them whole.
const cap = t => t[0].toUpperCase() + t.slice(1)
const fit = (head, tails) => { for (const t of tails) { const full = `${head} | ${t} | ${BRAND}`; if (full.length <= 65) return full } return `${head} | ${BRAND}` }
function words(s, city) {
  const m = city ? marketOf(city) : MARKETS.british
  const kenya = city && city.country === 'ke'
  const place = city ? ` in ${city.name}` : ' online'
  const one = m.one, oneT = one === 'one-on-one' ? '1-on-1' : '1-to-1'
  const rate = rateOf(s)
  const how = city ? (city.inPerson ? 'online or at home' : 'online') : 'online, anywhere'
  const home = city && city.inPerson
  if (s.kind === 'language') {
    const L = shortLang(s), T = s.key === 'mandarin' ? 'Chinese' : L
    return { label: `${L} lessons`, h1: `${L} lessons${place}`, eyebrow: `${s.native} · language lessons`,
      title: city ? fit(`${L} Lessons in ${city.name}`, [`${home ? 'Home & Online' : 'Online'} ${T} Tutor`, `${T} Tutor`]) : fit(`Online ${L} Lessons`, [`${oneT} ${T} Tutor`]),
      desc: `${cap(one)} ${s.name} lessons for children and adults${city ? ' in ' + city.name : ''}, ${how}: conversation, school courses and certificates. From USD ${rate} an hour.`,
      sub: `${cap(one)} ${s.name} lessons for children and adults, ${city ? where(city) : 'live online'}.` }
  }
  if (s.kind === 'test') {
    const prep = s.key === 'ielts' ? 'preparation' : 'prep'
    return { label: `${s.name} ${prep}`, h1: `${s.name} ${prep}${place}`, eyebrow: 'Test preparation',
      title: city ? fit(`${s.name} ${cap(prep)} in ${city.name}`, [`${oneT} ${s.name} Tutor`, `${s.name} Tutor`]) : fit(`Online ${s.name} ${cap(prep)}`, [`${oneT} ${s.name} Tutor`]),
      desc: `${cap(one)} ${s.name} ${prep}${city ? ' in ' + city.name : ''}, ${how}: a study plan, timed practice and a written report after every lesson. USD ${rate} an hour.`,
      sub: `A ${one} ${s.name} tutor, a plan built back from your test date, and timed practice, ${city ? where(city) : 'live online'}.` }
  }
  const nm = s.name.replace('Maths', m.maths).replace(/^Math$/, m.maths)
  const noun = kenya ? 'Tuition' : 'Tutor'
  const stem = kenya ? `${s.long} tuition` : `${nm} tutor`
  const tails = m.noun === 'tutoring' ? [`Online ${oneT} Tutoring`, 'Online Tutoring'] : home ? ['Home & Online Tutors', 'Home Tutors'] : [`Online ${oneT} Tuition`, 'Online Tuition']
  return { label: kenya ? `${nm} tuition` : `${nm} tutor`, h1: `${stem}${place}`, eyebrow: `${levelFor(s).tag} · ${one} ${m.noun}`,
    title: city ? fit(`${nm} ${noun} in ${city.name}`, tails) : fit(`Online ${nm} Tutor`, [`${oneT} ${s.level === 'us' ? 'Tutoring' : 'Tuition'}`]),
    desc: `${cap(one)} ${s.long} ${m.noun}${city ? ' in ' + city.name : ''}, ${how}. A tutor matched to your syllabus and a written report after every lesson. From USD ${rate} an hour.`,
    sub: `A ${one} ${nm} tutor matched to your child’s ${s.level === 'us' ? 'course' : 'syllabus'}, ${city ? where(city) : 'live online'}, with a written report after every lesson.` }
}

// The picture shared on social media stays a full photo.
const shareImg = s => s.kind === 'language' ? 'learner-laptop' : s.kind === 'test' ? 'online-lesson' : 'tutor-student'

function commonFaqs(s, city, w) {
  const m = city ? marketOf(city) : MARKETS.british, rate = rateOf(s)
  const out = []
  if (city) out.push([`Are ${w.label.replace(/ tutor$/, ' lessons').replace(/ tuition$/, ' lessons')} in ${city.name} online or in person?`, city.inPerson
    ? `Both. In ${city.name} a tutor can come to your home where one is available in your area, with a travel charge of USD ${TRAVEL} a lesson. Lessons are also taught live online.`
    : `Online. Lessons are live and ${m.one}, scheduled in ${city.tz}. In-person lessons are offered in Nairobi only.`])
  out.push([`How much ${/lessons$/.test(w.label) ? 'do' : 'does'} ${withArticle(w.label)} cost?`, `USD ${rate} for a one-hour ${m.one} lesson. The same rate card applies in every country, and you can see every rate on the fees page.`])
  if (s.kind === 'tuition') {
    const lv = s.level
    out.push(['Which exam boards and syllabuses do you cover?', lv === 'us' ? 'We work from your child\u2019s own school course, whether the school follows state standards, an honors track or AP. Tell us the course name and textbook in your request.'
      : lv === 'cbc' ? 'We teach the Competency-Based Curriculum learning areas for Grades 1 to 9, and prepare learners for the KPSEA and KJSEA.'
      : lv === 'gcse' ? 'AQA, Pearson Edexcel and OCR, at Foundation and Higher tier. Tell us the board in your request and we match a tutor for that specification.'
      : lv === 'ib' ? 'The IB Diploma Programme at Standard Level and Higher Level, including support with the internal assessment.'
      : `Cambridge International and Pearson Edexcel${s.codes ? ' (' + s.codes + ')' : ''}. Tell us the board in your request and we match a tutor for that syllabus.`])
  } else if (s.kind === 'language') {
    out.push(['Do you teach complete beginners?', `Yes. We teach ${s.name} from the first lesson through to advanced level, for children, teenagers and adults.`])
  } else {
    out.push([`How many ${s.name} lessons will I need?`, 'It depends on your starting score, your target and your test date. Your tutor sets a plan after the first lesson, once they have seen a timed practice paper.'])
  }
  out.push(['What happens after each lesson?', 'You receive a written report: what was covered, how it went, and what to practise before the next lesson.'])
  if (city) out.push([`What time are lessons in ${city.name}?`, `You choose the days and times in your request. Most families pick after school on weekdays or daytime at weekends, in ${city.tz}.`])
  return out
}

// Guides and main pages worth reading next, chosen by what the page is about.
const COUNTRY_PAGE = { ke: ['Tuition in Kenya', '/countries/kenya'], ae: ['Tuition in the UAE', '/countries/uae'], gb: ['Tuition in the UK', '/countries/uk'] }
const G = {
  maths: ['How to choose a maths tutor for IGCSE', '/blog/choosing-a-maths-tutor'], hours: ['How much tuition does a child need?', '/blog/how-much-tuition'],
  group: ['One-to-one or small group?', '/blog/one-to-one-or-group'], report: ['What a good lesson report tells you', '/blog/reading-a-lesson-report'],
  french: ['Starting French as a family', '/blog/starting-french-as-a-family'], ielts: ['Preparing for IELTS without wasting time', '/blog/preparing-for-ielts'],
}
function readNext(s, city) {
  const guides = !s ? [G.hours, G.group, G.report]
    : s.kind === 'language' ? [G.french, G.report, G.hours]
    : s.kind === 'test' ? [G.ielts, G.hours, G.report]
    : [...(s.subject === 'maths' ? [G.maths] : []), G.hours, G.group, G.report]
  const site = [['How it works', '/how-it-works'], ['Fees and rate card', '/fees'], ['All tuition subjects', '/tuition'], ['All languages', '/languages'], ['Test preparation', '/test-prep'], ['Tutors by city', '/tutors']]
  if (city && COUNTRY_PAGE[city.country]) site.unshift(COUNTRY_PAGE[city.country])
  return `<section class="sec"><div class="wrap"><div class="eyebrow">Read next</div><h2>Guides and useful pages</h2>
    <h3 class="sub">Guides</h3>${linkGrid(guides)}<h3 class="sub">About Winchester</h3>${linkGrid(site)}</div></section>`
}

// ── One service page: in a city, or worldwide when city is null ───────
function servicePage(s, city) {
  const w = words(s, city), m = city ? marketOf(city) : MARKETS.british
  const co = city ? COUNTRIES[city.country] : null
  const path = city ? svcPath(city, s) : globalPath(s)
  const rate = rateOf(s)
  const img = pickCut(s.kind, path), shape = pickShape(path)
  const hubName = s.kind === 'language' ? 'Languages' : s.kind === 'test' ? 'Test prep' : 'Tuition'
  const hubPath = s.kind === 'language' ? '/languages' : s.kind === 'test' ? '/test-prep' : '/tuition'
  const crumb = city ? [['Home', '/'], ['Cities', '/tutors'], [city.name, cityPath(city)], [w.label[0].toUpperCase() + w.label.slice(1), path]]
    : [['Home', '/'], [hubName, hubPath], [w.label[0].toUpperCase() + w.label.slice(1), path]]
  const covers = s.kind === 'tuition' ? topicsFor(s) : s.covers
  const lv = s.kind === 'tuition' ? levelFor(s) : null
  const about = s.kind === 'tuition' ? lv.about : s.kind === 'test' ? s.about : s.certs
  const stuck = s.kind === 'tuition' ? lv.stuck : s.kind === 'test' ? s.stuck : null
  const faqs = commonFaqs(s, city, w)
  const tags = s.kind === 'language' ? [s.hello, 'A1 to C2', 'Children and adults'] : s.kind === 'test' ? [s.name, 'Timed practice', 'Study plan'] : [lv.tag, s.subject === 'cbc' ? 'Grade 1 to 9' : s.long.replace(/^(IGCSE|GCSE|A-Level|IB) /, ''), 'Report every lesson']
  const pills = [city ? mode(city) : 'Online, anywhere', city ? city.tz : 'Your time zone', `USD ${rate} an hour`]

  // Other pages worth reading from here.
  let related = ''
  if (city) {
    const others = offered(city).filter(x => x !== s)
    const sameKind = others.filter(x => x.kind === s.kind).map(x => [words(x, city).h1.replace(/^./, ch => ch.toUpperCase()), svcPath(city, x)])
    const otherKinds = others.filter(x => x.kind !== s.kind).slice(0, 8).map(x => [words(x, city).h1.replace(/^./, ch => ch.toUpperCase()), svcPath(city, x)])
    const elsewhere = CITIES.filter(x => x !== city && offered(x).includes(s)).sort((a, b) => (b.country === city.country) - (a.country === city.country) || (b.region === city.region) - (a.region === city.region)).slice(0, 10)
      .map(x => [`${w.label[0].toUpperCase() + w.label.slice(1)} in ${x.name}`, svcPath(x, s)])
    related = `<section class="sec alt"><div class="wrap">
      <div class="eyebrow">More in ${esc(city.name)}</div><h2>Other ${s.kind === 'language' ? 'languages' : s.kind === 'test' ? 'tests' : 'subjects'} we teach in ${esc(city.name)}</h2>${linkGrid(sameKind)}
      ${otherKinds.length ? `<h3 class="sub">Also in ${esc(city.name)}</h3>${linkGrid(otherKinds)}` : ''}
      <h3 class="sub">${esc(w.label[0].toUpperCase() + w.label.slice(1))} in other cities</h3>${linkGrid(elsewhere)}
      <p class="more"><a href="${cityPath(city)}">All tuition and language lessons in ${esc(city.name)}</a> · <a href="${globalPath(s)}">${esc(w.label[0].toUpperCase() + w.label.slice(1))} online, worldwide</a></p>
    </div></section>`
  } else {
    const inCities = CITIES.filter(x => offered(x).includes(s))
    const byRegion = [...new Set(inCities.map(x => x.region))]
    related = `<section class="sec alt"><div class="wrap"><div class="eyebrow">By city</div><h2>${esc(w.label[0].toUpperCase() + w.label.slice(1))} in your city</h2>
      ${byRegion.map(r => `<h3 class="sub">${esc(r)}</h3>${linkGrid(inCities.filter(x => x.region === r).map(x => [`${x.name}`, svcPath(x, s), COUNTRIES[x.country].name]))}`).join('')}
    </div></section>`
  }

  const localCard = city ? `<aside class="card local"><h3>${esc(city.name)} at a glance</h3><dl>
      <dt>Lessons</dt><dd>${esc(mode(city))}</dd>
      <dt>Time zone</dt><dd>${esc(city.tz)}</dd>
      <dt>Country</dt><dd>${esc(co.name)}</dd>
      <dt>Rate</dt><dd>USD ${rate} an hour${city.inPerson ? `, plus USD ${TRAVEL} travel for home lessons` : ''}</dd>
    </dl></aside>` : `<aside class="card local"><h3>At a glance</h3><dl>
      <dt>Lessons</dt><dd>Online, one to one</dd><dt>Where</dt><dd>Anywhere, in your time zone</dd><dt>In person</dt><dd>Nairobi only</dd><dt>Rate</dt><dd>USD ${rate} an hour</dd>
    </dl></aside>`

  const intro = city
    ? `${city.note} ${s.kind === 'language' ? `Our ${s.name} tutors teach ${s.who[0].toLowerCase() + s.who.slice(1)}` : s.kind === 'test' ? `Our ${s.name} tutors build a plan back from your test date and keep to it.` : `Our ${s.long} tutors are recruited and trained by us, and each student is matched to a tutor who teaches their syllabus.`}`
    : s.kind === 'language' ? `We teach ${s.name} to ${s.who[0].toLowerCase() + s.who.slice(1)} Lessons are live and one to one, so the pace is yours.`
      : s.kind === 'test' ? `A good ${s.name} score comes from knowing the test as well as the content. Our tutors build a plan back from your test date, set timed practice between lessons and report after every one.`
        : `Our ${s.long} tutors are recruited and trained by us. Each student is matched to a tutor who teaches their syllabus, and every lesson ends with a written report to the family.`

  const body = `${hero({ kind: s.kind, crumb, eyebrow: w.eyebrow, h1: esc(w.h1), sub: w.sub, pills, img, shape, tags })}
<section class="sec"><div class="wrap two">
  <div>
    <div class="eyebrow">${city ? esc(city.name) : 'Worldwide'}</div>
    <h2>${esc(city ? `${w.label[0].toUpperCase() + w.label.slice(1)} for ${city.name} families` : `How our ${w.label} works`)}</h2>
    <p class="big">${esc(intro)}</p>
    ${steps(m.one, city ? where(city) : 'live online, in your time zone')}
  </div>
  ${localCard}
</div></section>
<section class="sec alt"><div class="wrap">
  <div class="eyebrow">${s.kind === 'language' ? 'What you learn' : 'What we cover'}</div>
  <h2>${esc(s.kind === 'language' ? `${s.name}, from first words to fluency` : s.kind === 'test' ? `Every part of the ${s.name}` : `The ${s.long} syllabus, topic by topic`)}</h2>
  ${chips(covers)}
  ${s.codes ? `<p class="muted codes">Syllabuses taught: ${esc(s.codes)}.</p>` : ''}
</div></section>
<section class="sec"><div class="wrap two">
  <div>
    <div class="eyebrow">${s.kind === 'language' ? 'Certificates' : s.kind === 'test' ? 'The test' : 'The exam'}</div>
    <h2>${esc(s.kind === 'language' ? `${s.name} certificates and levels` : s.kind === 'test' ? `How the ${s.name} works` : `What ${lv.tag} asks of students`)}</h2>
    <p>${esc(about)}</p>
    ${co ? `<p class="muted">${esc(co.exams)} We help you plan revision around the timetable, but families make their own exam entries.</p>` : ''}
  </div>
  ${stuck ? `<div class="card"><h3>Where students lose marks</h3><ul class="plain">${stuck.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted">Your tutor finds which of these apply in the first lessons and builds the plan around them.</p></div>`
    : `<div class="card"><h3>Who learns with us</h3><p>${esc(s.who)}</p><p class="muted">Lessons can follow a school course, prepare for a certificate, or build conversation for work and travel.</p></div>`}
</div></section>
<section class="fee"><div class="wrap"><div><div class="eyebrow">Fees</div><h2>USD ${rate} an hour, ${esc(m.one)}</h2><p>One rate card in every country. You pay Winchester, never the tutor.</p></div><a class="btn gold" href="/fees">See the rate card</a></div></section>
${form({ heading: city ? `Request ${withArticle(w.label)} in ${city.name}` : `Request ${withArticle(w.label)}`, service: s.kind === 'language' ? s.name + ' lessons' : s.kind === 'test' ? s.name + ' preparation' : s.long, city: city?.name, country: co?.name, levels: LEVEL_OPTS[s.kind === 'tuition' ? s.level : s.kind], kind: s.kind })}
${faqHtml(faqs)}
${related}
${readNext(s, city)}`

  add({ path, title: w.title, desc: w.desc, body, image: `/assets/${shareImg(s)}.webp`,
    ld: [crumbLd(crumb), serviceLd(w.h1[0].toUpperCase() + w.h1.slice(1), w.desc, rate, city ? { '@type': 'City', name: city.name } : 'Worldwide'), faqLd(faqs)] })
}

// ── City hub ─────────────────────────────────────────────────────────
function cityPage(city) {
  const co = COUNTRIES[city.country], m = marketOf(city), all = offered(city)
  const path = cityPath(city)
  const crumb = [['Home', '/'], ['Cities', '/tutors'], [city.name, path]]
  const title = fit(`Private Tutors in ${city.name}`, city.inPerson ? ['Home & Online Tuition'] : m.noun === 'tutoring' ? ['Online 1-on-1 Tutoring', 'Online Tutoring'] : ['Online 1-to-1 Tuition', 'Online Tuition'])
  const desc = `${cap(m.one)} ${m.noun}, language lessons and test preparation in ${city.name}, ${city.inPerson ? 'online or at home' : 'online'}, with tutors we recruit and train. From USD ${RATE.lower} an hour.`
  const faqs = [
    [`Do you offer in-person tutors in ${city.name}?`, city.inPerson ? `Yes. In ${city.name} a tutor can come to your home where one is available in your area, with a travel charge of USD ${TRAVEL} a lesson. Lessons are also taught online.` : `Lessons in ${city.name} are live online. In-person lessons are offered in Nairobi only.`],
    [`How much does a private tutor in ${city.name} cost?`, `From USD ${RATE.lower} to USD ${RATE.alevel} an hour depending on the level, with test preparation at USD ${RATE.test}. The same rate card applies in every country.`],
    ['How do you choose the tutor?', 'We recruit and train our own tutors and match each student by subject, level and syllabus. You tell us what you need and we make the match.'],
    [`What time are lessons in ${city.name}?`, `You choose the days and times. Most families pick after school on weekdays or daytime at weekends, in ${city.tz}.`],
  ]
  const group = (kind, head) => { const l = all.filter(x => x.kind === kind); return l.length ? `<h3 class="sub">${head}</h3>${linkGrid(l.map(x => [words(x, city).h1.replace(/^./, ch => ch.toUpperCase()), svcPath(city, x), `USD ${rateOf(x)} an hour`]))}` : '' }
  const nearby = CITIES.filter(x => x !== city && x.region === city.region).map(x => [`Tutors in ${x.name}`, cityPath(x), COUNTRIES[x.country].name])
  const body = `${hero({ kind: 'city', crumb, eyebrow: `${co.name} · ${mode(city).toLowerCase()}`, h1: `Private tutors in ${esc(city.name)}`, sub: `${m.one[0].toUpperCase() + m.one.slice(1)} ${m.noun}, language lessons and test preparation, ${where(city)}.`, pills: [mode(city), city.tz, `From USD ${RATE.lower} an hour`], img: city.img ? (PEOPLED.includes(city.img) ? null : 'hero') : pickCut('city', path), scene: city.img ? [city.img, SCENES[city.img]] : null, shape: pickShape(path), tags: [city.name, m.services.length + co.langs.length + m.tests.length + ' subjects', 'Report every lesson'] })}
<section class="sec"><div class="wrap two">
  <div><div class="eyebrow">Learning in ${esc(city.name)}</div><h2>Tuition that fits how ${esc(city.name)} schools work</h2><p class="big">${esc(city.note)}</p>${steps(m.one, where(city))}</div>
  <aside class="card local"><h3>${esc(city.name)} at a glance</h3><dl><dt>Lessons</dt><dd>${esc(mode(city))}</dd><dt>Time zone</dt><dd>${esc(city.tz)}</dd><dt>Country</dt><dd>${esc(co.name)}</dd><dt>Rates</dt><dd>USD ${RATE.lower} to ${RATE.alevel} an hour</dd></dl><p class="muted">${esc(co.exams)}</p></aside>
</div></section>
<section class="sec alt"><div class="wrap"><div class="eyebrow">What we teach</div><h2>Subjects, languages and tests in ${esc(city.name)}</h2>
  ${group('tuition', 'Subject ' + m.noun)}${group('language', 'Language lessons')}${group('test', 'Test preparation')}
</div></section>
<section class="fee"><div class="wrap"><div><div class="eyebrow">Fees</div><h2>From USD ${RATE.lower} an hour, ${esc(m.one)}</h2><p>One rate card in every country. You pay Winchester, never the tutor.</p></div><a class="btn gold" href="/fees">See the rate card</a></div></section>
${form({ heading: `Request a tutor in ${city.name}`, service: 'Tutor request', city: city.name, country: co.name, levels: ['Primary', 'Lower Secondary', 'IGCSE or GCSE', 'A-Level or IB Diploma', 'Language lessons', 'Test preparation'], kind: 'city' })}
${faqHtml(faqs)}
<section class="sec alt"><div class="wrap"><div class="eyebrow">Nearby</div><h2>Other cities in ${esc(city.region)}</h2>${linkGrid(nearby)}<p class="more"><a href="/tutors">Every city we teach in</a></p></div></section>
${readNext(null, city)}`
  add({ path, title, desc, body, image: `/assets/${city.img || 'tutor-student'}.webp`, ld: [crumbLd(crumb), serviceLd(`Private tutors in ${city.name}`, desc, RATE.lower, { '@type': 'City', name: city.name }), faqLd(faqs)] })
}

// ── Index pages ──────────────────────────────────────────────────────
function citiesIndex() {
  const regions = [...new Set(CITIES.map(x => x.region))]
  const crumb = [['Home', '/'], ['Cities', '/tutors']]
  const desc = `Find a Winchester tutor in ${CITIES.length} cities: one-to-one tuition, language lessons and test preparation, online everywhere and in person in Nairobi.`
  const body = `${hero({ kind: 'city', crumb, eyebrow: 'Tutors by city', h1: 'Find a tutor in your city', sub: 'One-to-one tuition, language lessons and test preparation in your time zone. Online everywhere, and in person in Nairobi.', pills: [`${CITIES.length} cities`, 'Online, one to one', `From USD ${RATE.lower} an hour`], img: 'cut-tutor', tags: ['Nairobi', 'Dubai', 'London'] })}
<section class="sec"><div class="wrap">${regions.map(r => `<h2 class="region">${esc(r)}</h2>${linkGrid(CITIES.filter(x => x.region === r).map(x => [x.name, cityPath(x), COUNTRIES[x.country].name + (x.inPerson ? ' · online and in person' : ' · online')]))}`).join('')}
<p class="more">Not on the list? Lessons are online, so we teach wherever you are. <a href="#request">Send a request</a>.</p></div></section>
${form({ heading: 'Request a tutor', service: 'Tutor request', levels: ['Primary', 'Lower Secondary', 'IGCSE or GCSE', 'A-Level or IB Diploma', 'Language lessons', 'Test preparation'], kind: 'city' })}
<section class="sec alt"><div class="wrap"><div class="eyebrow">By subject</div><h2>What we teach, wherever you are</h2>
  <h3 class="sub">Subject tuition</h3>${linkGrid(Object.values(SERVICES).map(x => [cap(words(x, null).label), globalPath(x)]))}
  <h3 class="sub">Languages</h3>${linkGrid(Object.values(LANGS).map(x => [cap(words(x, null).label), globalPath(x)]))}
  <h3 class="sub">Test preparation</h3>${linkGrid(Object.values(TESTS).map(x => [cap(words(x, null).label), globalPath(x)]))}
</div></section>
${readNext(null, null)}`
  add({ path: '/tutors', title: `Find a Private Tutor in Your City | Online 1-to-1 Tuition | ${BRAND}`, desc, body, ld: [crumbLd(crumb)] })
}
function testIndex() {
  const crumb = [['Home', '/'], ['Test prep', '/test-prep']]
  const desc = `One-to-one IELTS, SAT and ACT preparation online: a plan built back from your test date, timed practice and a report after every lesson. USD ${RATE.test} an hour.`
  const faqs = [['Which tests do you prepare students for?', 'IELTS Academic and General Training, the SAT and the ACT.'], ['How much does test preparation cost?', `USD ${RATE.test} for a one-hour one-to-one lesson, in every country.`], ['Do you book the test for me?', 'No. You book your own test date with the test provider, and we plan lessons back from it.']]
  const body = `${hero({ kind: 'test', crumb, eyebrow: 'Test preparation', h1: 'IELTS, SAT and ACT preparation', sub: 'A one-to-one tutor, a plan built back from your test date, and timed practice between lessons.', pills: ['Online, one to one', 'Your time zone', `USD ${RATE.test} an hour`], img: 'cut-online', shape: 'o-rose', tags: ['IELTS', 'SAT', 'ACT'] })}
<section class="sec"><div class="wrap"><div class="eyebrow">Choose your test</div><h2>Three tests, one way of working</h2>
<div class="cards3">${Object.values(TESTS).map(t => `<a class="card link" href="${globalPath(t)}"><h3>${esc(words(t, null).label.replace(/^./, ch => ch.toUpperCase()))}</h3><p>${esc(t.about.split('. ')[0])}.</p><span>Read more</span></a>`).join('')}</div>
${steps('one-to-one', 'live online, in your time zone')}</div></section>
<section class="fee"><div class="wrap"><div><div class="eyebrow">Fees</div><h2>USD ${RATE.test} an hour, one to one</h2><p>One rate card in every country. You pay Winchester, never the tutor.</p></div><a class="btn gold" href="/fees">See the rate card</a></div></section>
${form({ heading: 'Request a test preparation tutor', service: 'Test preparation', levels: ['IELTS', 'SAT', 'ACT'], kind: 'test' })}
${faqHtml(faqs)}
<section class="sec alt"><div class="wrap"><div class="eyebrow">By city</div><h2>Test preparation in popular cities</h2>${linkGrid(['nairobi', 'dubai', 'london', 'new-york', 'lagos', 'singapore', 'doha', 'toronto'].flatMap(k => { const ct = cityOf[k]; return marketOf(ct).tests.map(t => [words(TESTS[t], ct).h1.replace(/^./, ch => ch.toUpperCase()), svcPath(ct, TESTS[t])]) }))}</div></section>
${readNext(TESTS.ielts, null)}`
  add({ path: '/test-prep', title: `IELTS, SAT & ACT Preparation | 1-to-1 Tutors | ${BRAND}`, desc, body, image: '/assets/online-lesson.webp', ld: [crumbLd(crumb), faqLd(faqs)] })
}

// ── Build ────────────────────────────────────────────────────────────
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const f of ['index.html', '_redirects', 'robots.txt']) cpSync(join(ROOT, f), join(OUT, f))
cpSync(join(ROOT, 'assets'), join(OUT, 'assets'), { recursive: true })

citiesIndex()
testIndex()
for (const s of [...Object.values(SERVICES), ...Object.values(LANGS), ...Object.values(TESTS)]) servicePage(s, null)
for (const city of CITIES) { cityPage(city); for (const s of offered(city)) servicePage(s, city) }

const seen = new Set()
for (const pg of pages) {
  if (seen.has(pg.path)) throw new Error('Two pages share the address ' + pg.path)
  seen.add(pg.path)
  const file = join(OUT, pg.path + '.html')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, pg.html)
}

// The main site's own pages, then every generated page.
const SPA = ['/', '/tuition', '/languages', '/how-it-works', '/fees', '/countries', '/countries/kenya', '/countries/uae', '/countries/uk', '/blog',
  '/blog/choosing-a-maths-tutor', '/blog/how-much-tuition', '/blog/one-to-one-or-group', '/blog/reading-a-lesson-report', '/blog/starting-french-as-a-family', '/blog/preparing-for-ielts', '/teach']
const all = [...SPA, ...urls]
writeFileSync(join(OUT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  all.map(p => `  <url><loc>${ORIGIN}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n')

if (!existsSync(join(OUT, 'assets', 'pages.css'))) throw new Error('assets/pages.css is missing')
console.log(`Winchester: ${pages.length} pages written, ${all.length} addresses in sitemap.xml`)
