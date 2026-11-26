/**
 * data/fees.js — fees by country, for the fee calculator
 * (components/FeeCalculator.jsx).
 *
 * A family's price list follows where the child lives (approved November
 * 2026, after the pricing review):
 *   kenya          Kenya shillings      about 20% below the 2027 dollar fee
 *   uganda         Uganda shillings     set against Kampala day-school fees
 *   tanzania       Tanzania shillings   at the Kenya level
 *   international  US dollars           the published Fee Structure 2027
 *
 * Tuition is per student, per three-month term; a school year is three
 * terms. Paying monthly costs 5% more than paying termly. For a country on
 * the international list the calculator can also show an approximate
 * amount in the local currency, from the day's exchange rate (GET /api/fx);
 * the invoice is in US dollars.
 */
export const TERMS_PER_YEAR = 3
export const MONTHLY_SURCHARGE = 0.05
export const SIBLING_SECOND = 0.10          // two children: off the tuition of the child with the lower fee
export const SIBLING_FAMILY = 0.15          // three or more: off every child's tuition

// Termly tuition by level id. `step` is what a monthly amount is rounded to.
export const PRICE_LISTS = {
  international: {
    // The published Fee Structure 2027. The approved 10% rise (1,395 / 1,775 /
    // 2,160 / 2,495; IB 1,535 / 1,955 / 2,375 / 2,745) goes in here together
    // with the site-wide wording and the fee sheet, not before.
    currency: 'USD', step: 1, assessment: 45, board: 100,
    term: { primary: 1269, lower: 1614, middle: 1962, upper: 2307, pyp: 1395, myp1: 1776, myp4: 2157, dp: 2538 },
  },
  kenya: {
    currency: 'KES', step: 50, assessment: 5800, board: 13000,
    term: { primary: 132000, lower: 168000, middle: 204000, upper: 240000, pyp: 145000, myp1: 185000, myp4: 224000, dp: 264000,
      cbc_online: 64000, cbc_centre: 80000 },
  },
  uganda: {
    currency: 'UGX', step: 1000, assessment: 165000, board: 370000,
    term: { primary: 2900000, lower: 3600000, middle: 4400000, upper: 5200000, pyp: 3200000, myp1: 3950000, myp4: 4850000, dp: 5700000 },
  },
  tanzania: {
    currency: 'TZS', step: 1000, assessment: 120000, board: 265000,
    term: { primary: 2700000, lower: 3400000, middle: 4150000, upper: 4900000, pyp: 2950000, myp1: 3750000, myp4: 4550000, dp: 5400000 },
  },
}

// Where the child lives → price list, and the currency to show.
// `tz` are browser time zones used for the first guess; the parent can change it.
export const COUNTRIES = [
  { id: 'ke', name: 'Kenya',          list: 'kenya',         show: 'KES', tz: ['Africa/Nairobi'] },
  { id: 'ug', name: 'Uganda',         list: 'uganda',        show: 'UGX', tz: ['Africa/Kampala'] },
  { id: 'tz', name: 'Tanzania',       list: 'tanzania',      show: 'TZS', tz: ['Africa/Dar_es_Salaam'] },
  { id: 'ng', name: 'Nigeria',        list: 'international', show: 'NGN', tz: ['Africa/Lagos'] },
  { id: 'eg', name: 'Egypt',          list: 'international', show: 'EGP', tz: ['Africa/Cairo'] },
  { id: 'gh', name: 'Ghana',          list: 'international', show: 'GHS', tz: ['Africa/Accra'] },
  { id: 'rw', name: 'Rwanda',         list: 'international', show: 'RWF', tz: ['Africa/Kigali'] },
  { id: 'za', name: 'South Africa',   list: 'international', show: 'ZAR', tz: ['Africa/Johannesburg'] },
  { id: 'so', name: 'Somalia',        list: 'international', show: 'USD', tz: ['Africa/Mogadishu'] },
  { id: 'ss', name: 'South Sudan',    list: 'international', show: 'USD', tz: ['Africa/Juba'] },
  { id: 'ae', name: 'United Arab Emirates', list: 'international', show: 'AED', tz: ['Asia/Dubai'] },
  { id: 'sa', name: 'Saudi Arabia',   list: 'international', show: 'SAR', tz: ['Asia/Riyadh'] },
  { id: 'qa', name: 'Qatar',          list: 'international', show: 'QAR', tz: ['Asia/Qatar'] },
  { id: 'kw', name: 'Kuwait',         list: 'international', show: 'KWD', tz: ['Asia/Kuwait'] },
  { id: 'gb', name: 'United Kingdom', list: 'international', show: 'GBP', tz: ['Europe/London'] },
  { id: 'us', name: 'United States',  list: 'international', show: 'USD', tz: ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu'] },
  { id: 'ca', name: 'Canada',         list: 'international', show: 'CAD', tz: ['America/Toronto', 'America/Vancouver', 'America/Edmonton', 'America/Winnipeg', 'America/Halifax'] },
  { id: 'xx', name: 'Another country', list: 'international', show: 'USD', tz: [] },
]

const STANDARD_LEVELS = [
  { id: 'primary', years: 'Years 1 to 6' }, { id: 'lower', years: 'Years 7 to 9' },
  { id: 'middle', years: 'Years 10 to 11' }, { id: 'upper', years: 'Years 12 to 13' },
]
const named = labels => STANDARD_LEVELS.map((l, i) => ({ ...l, label: labels[i] }))

export const PROGRAMMES = [
  { id: 'british', label: 'British (Cambridge or Pearson Edexcel)', boardFee: true,
    levels: named(['Primary', 'Lower Secondary', 'IGCSE', 'A Level, three subjects']) },
  { id: 'american', label: 'American', boardFee: false,
    levels: named(['Elementary', 'Middle School', 'High School, Grades 9 to 10', 'High School and AP, Grades 11 to 12']) },
  { id: 'ossd', label: 'Canadian (Ontario OSSD)', boardFee: false,
    levels: named(['Elementary', 'Middle School', 'OSSD Grades 9 to 10', 'OSSD Grades 11 to 12']) },
  { id: 'ib', label: 'International Baccalaureate', boardFee: false,
    levels: [
      { id: 'pyp',  label: 'Primary Years Programme', years: 'Years 1 to 6' },
      { id: 'myp1', label: 'Middle Years 1 to 3',     years: 'Years 7 to 9' },
      { id: 'myp4', label: 'Middle Years 4 to 5',     years: 'Years 10 to 11' },
      { id: 'dp',   label: 'Diploma years',           years: 'Years 12 to 13' },
    ] },
  { id: 'cbc', label: 'Kenya CBC Senior School', boardFee: false, termlyOnly: true,
    levels: [
      { id: 'cbc_online', label: 'Senior School, online',            years: 'Grades 10 to 12' },
      { id: 'cbc_centre', label: 'Senior School, at a Nairobi centre', years: 'Grades 10 to 12' },
    ] },
]

export const findCountry = id => COUNTRIES.find(c => c.id === id) || COUNTRIES[COUNTRIES.length - 1]

/** First guess at the country, from the browser's time zone. */
export function guessCountry(timeZone) {
  const hit = COUNTRIES.find(c => c.tz.includes(timeZone))
  return (hit || COUNTRIES[COUNTRIES.length - 1]).id
}

/** The programmes a price list offers (CBC is on the Kenya list only). */
export const programmesFor = listId =>
  PROGRAMMES.filter(p => p.levels.some(l => PRICE_LISTS[listId].term[l.id] != null))

export function findLevel(programmeId, levelId, listId = 'international') {
  const offered = programmesFor(listId)
  const programme = offered.find(p => p.id === programmeId) || offered[0]
  const level = programme.levels.find(l => l.id === levelId) || programme.levels[0]
  return { programme, level }
}

const roundTo = (n, step) => Math.round(n / step) * step

/**
 * Work out the fees for a family on one price list.
 *   children: [{ programme, level }]   plan: 'termly' | 'monthly'
 * With two children, 10% comes off the tuition of the child with the lower
 * fee; with three or more, 15% comes off every child's tuition.
 */
export function calculateFees(children, plan = 'termly', countryId = 'xx') {
  const country = findCountry(countryId)
  const list = PRICE_LISTS[country.list]
  const rows = children.map((c, i) => {
    const { programme, level } = findLevel(c.programme, c.level, country.list)
    return { i, programme, level, listTerm: list.term[level.id], discount: 0 }
  })
  if (rows.length >= 3) rows.forEach(r => { r.discount = SIBLING_FAMILY })
  else if (rows.length === 2) (rows[1].listTerm <= rows[0].listTerm ? rows[1] : rows[0]).discount = SIBLING_SECOND

  const total = { perMonth: 0, perTerm: 0, perYear: 0, monthly: false }
  const lines = rows.map(r => {
    const monthlyPlan = plan === 'monthly' && !r.programme.termlyOnly
    const termTuition = roundTo(r.listTerm * (1 - r.discount), list.step)
    const perMonth = monthlyPlan ? roundTo((termTuition / 3) * (1 + MONTHLY_SURCHARGE), list.step) : null
    const perTerm = monthlyPlan ? perMonth * 3 : termTuition
    const perYear = perTerm * TERMS_PER_YEAR
    total.perTerm += perTerm; total.perYear += perYear
    if (monthlyPlan) { total.perMonth += perMonth; total.monthly = true }
    return { ...r, monthlyPlan, perMonth, perTerm, perYear }
  })
  // The monthly figure is what leaves the family's account each month, so
  // a child billed termly is left out of it and noted separately.
  return {
    country, list, currency: list.currency, lines, total,
    assessment: lines.length * list.assessment,
    board: lines.filter(l => l.programme.boardFee).length * list.board,
    boardEach: list.board, assessmentEach: list.assessment,
  }
}

const SYMBOL = { USD: 'USD ', KES: 'KSh ', UGX: 'USh ', TZS: 'TSh ', NGN: 'NGN ', EGP: 'EGP ', GHS: 'GHS ', RWF: 'RWF ', ZAR: 'R ',
  AED: 'AED ', SAR: 'SAR ', QAR: 'QAR ', KWD: 'KWD ', GBP: 'GBP ', CAD: 'CAD ' }

export const money = (amount, currency) => (SYMBOL[currency] || currency + ' ') + Math.round(amount).toLocaleString('en-US')

/** An approximate amount in another currency, rounded so it reads as an estimate. */
export function approx(amountUsd, currency, rates) {
  const rate = rates && rates[currency]
  if (!rate || currency === 'USD') return null
  const v = amountUsd * rate
  const step = v >= 1000000 ? 10000 : v >= 100000 ? 1000 : v >= 10000 ? 100 : v >= 1000 ? 10 : 1
  return money(roundTo(v, step), currency)
}
