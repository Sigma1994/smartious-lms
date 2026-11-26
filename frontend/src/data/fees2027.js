/**
 * data/fees2027.js — the published Fee Structure 2027, as data.
 *
 * One source for the fee calculator (components/FeeCalculator.jsx). The
 * figures match the Fee Structure 2027 PDF: change them here only when
 * the published fees change.
 *
 * Tuition is per student, per three-month term; a school year is three
 * terms. Paying monthly costs 5% more than paying termly.
 */
export const TERMS_PER_YEAR = 3
export const MONTHLY_SURCHARGE = 0.05
export const ASSESSMENT_FEE_USD = 45        // once, every new student
export const BOARD_FEE_USD = 100            // once a year, Cambridge and Edexcel students
export const SIBLING_SECOND = 0.10          // two children: off the second child's tuition
export const SIBLING_FAMILY = 0.15          // three or more: off every child's tuition

// The four shared levels. `term` is the termly fee and `month` the monthly fee, as published.
const STANDARD = [
  { id: 'primary', years: 'Years 1 to 6',   term: 1269, month: 444 },
  { id: 'lower',   years: 'Years 7 to 9',   term: 1614, month: 565 },
  { id: 'middle',  years: 'Years 10 to 11', term: 1962, month: 687 },
  { id: 'upper',   years: 'Years 12 to 13', term: 2307, month: 807 },
]
const named = (labels) => STANDARD.map((l, i) => ({ ...l, label: labels[i] }))

export const PROGRAMMES = [
  { id: 'british', label: 'British (Cambridge or Pearson Edexcel)', currency: 'USD', boardFee: true,
    levels: named(['Primary', 'Lower Secondary', 'IGCSE', 'A Level']) },
  { id: 'american', label: 'American', currency: 'USD', boardFee: false,
    levels: named(['Elementary', 'Middle School', 'High School, Grades 9 to 10', 'High School and AP, Grades 11 to 12']) },
  { id: 'ossd', label: 'Canadian (Ontario OSSD)', currency: 'USD', boardFee: false,
    levels: named(['Elementary', 'Middle School', 'OSSD Grades 9 to 10', 'OSSD Grades 11 to 12']) },
  { id: 'ib', label: 'International Baccalaureate', currency: 'USD', boardFee: false,
    levels: [
      { id: 'pyp',  label: 'Primary Years Programme', years: 'Years 1 to 6',   term: 1395, month: 488 },
      { id: 'myp1', label: 'Middle Years 1 to 3',     years: 'Years 7 to 9',   term: 1776, month: 622 },
      { id: 'myp4', label: 'Middle Years 4 to 5',     years: 'Years 10 to 11', term: 2157, month: 755 },
      { id: 'dp',   label: 'Diploma Programme',       years: 'Years 12 to 13', term: 2538, month: 888 },
    ] },
  { id: 'cbc', label: 'Kenya CBC Senior School', currency: 'KES', boardFee: false,
    levels: [
      { id: 'senior', label: 'Senior School', years: 'Grades 10 to 12', term: 80000, month: null },
    ] },
]

export const findLevel = (programmeId, levelId) => {
  const programme = PROGRAMMES.find(p => p.id === programmeId) || PROGRAMMES[0]
  const level = programme.levels.find(l => l.id === levelId) || programme.levels[0]
  return { programme, level }
}

/**
 * Work out the fees for a family.
 *   children: [{ programme, level }]   plan: 'termly' | 'monthly'
 * Returns each child's line and totals per currency. Sibling discount: with
 * two children, 10% off the tuition of the child with the lower fee; with
 * three or more, 15% off every child's tuition. CBC is billed termly only.
 */
export function calculateFees(children, plan = 'termly') {
  const n = children.length
  const rows = children.map((c, i) => {
    const { programme, level } = findLevel(c.programme, c.level)
    return { i, programme, level, term: level.term, discount: 0 }
  })
  if (n >= 3) rows.forEach(r => { r.discount = SIBLING_FAMILY })
  else if (n === 2) {
    // Compare within a currency where possible; otherwise the second child listed.
    const same = rows[0].programme.currency === rows[1].programme.currency
    const second = same ? (rows[1].term <= rows[0].term ? rows[1] : rows[0]) : rows[1]
    second.discount = SIBLING_SECOND
  }
  const totals = {}
  const lines = rows.map(r => {
    const cur = r.programme.currency
    const monthlyPlan = plan === 'monthly' && r.level.month != null
    const termTuition = Math.round(r.term * (1 - r.discount))
    // The published monthly fee is the termly fee over three months plus 5%.
    const perMonth = monthlyPlan ? Math.round(r.level.month * (1 - r.discount)) : null
    const perTerm = monthlyPlan ? perMonth * 3 : termTuition
    const perYear = perTerm * TERMS_PER_YEAR
    const assessment = ASSESSMENT_FEE_USD
    const boardFee = r.programme.boardFee ? BOARD_FEE_USD : 0
    const t = (totals[cur] = totals[cur] || { perMonth: 0, perTerm: 0, perYear: 0, monthly: false })
    t.perTerm += perTerm; t.perYear += perYear
    if (monthlyPlan) { t.perMonth += perMonth; t.monthly = true }
    return { ...r, currency: cur, monthlyPlan, perMonth, perTerm, perYear, assessment, boardFee, listTerm: r.term }
  })
  const oneOffUsd = lines.reduce((s, l) => s + l.assessment + l.boardFee, 0)
  return { lines, totals, oneOffUsd, assessmentUsd: lines.length * ASSESSMENT_FEE_USD, boardUsd: lines.reduce((s, l) => s + l.boardFee, 0) }
}

export const money = (amount, currency) =>
  (currency === 'KES' ? 'KSh ' : 'USD ') + Math.round(amount).toLocaleString('en-US')
