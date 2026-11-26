/**
 * components/FeeCalculator.jsx
 * The fee calculator on the pricing page. A parent says where the child
 * lives, chooses each child's programme and level and how they will pay,
 * and sees the fee per term, per month and per year in that country's
 * currency, with sibling discounts and the one-time fees.
 *
 * Price lists and countries are in data/fees.js. Kenya, Uganda and
 * Tanzania have their own lists in shillings. Every other country is on
 * the US dollar list, shown with an approximate amount in the local
 * currency from the day's exchange rate (GET /api/fx).
 */
import { useState, useEffect } from 'react'
import { api } from '../context/ctx.jsx'
import {
  COUNTRIES, findCountry, guessCountry, programmesFor, findLevel, calculateFees, money, approx, TERMS_PER_YEAR,
} from '../data/fees.js'

const SERIF = "'Source Serif 4',Georgia,serif"
const SANS = "'DM Sans',system-ui,sans-serif"
const INK = '#080C14', CRIMSON = '#7D1025', GOLD = '#C9A030', LINE = '#E5DFD3', MUTE = '#5B6472', CREAM = '#FDFAF4'
const MAX_CHILDREN = 5

const newChild = () => ({ programme: 'british', level: 'primary' })
const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return '' } }

export default function FeeCalculator({ onBook, bookHref = '/assessment' }) {
  const [countryId, setCountryId] = useState('xx')
  const [children, setChildren] = useState([newChild()])
  const [plan, setPlan] = useState('termly')
  const [rates, setRates] = useState(null)
  const [quote, setQuote] = useState({ open: false, name: '', phone: '', email: '', busy: false, sent: false, error: '' })

  // First guess from the browser's time zone, after the page has drawn, so
  // the prerendered page and the first paint agree.
  useEffect(() => { setCountryId(guessCountry(browserZone())) }, [])
  useEffect(() => {
    let alive = true
    api.get('/fx').then(r => { if (alive && r.data?.rates) setRates(r.data.rates) }).catch(() => {})
    return () => { alive = false }
  }, [])

  const country = findCountry(countryId)
  const listId = country.list
  const offered = programmesFor(listId)

  const setChild = (i, patch) => setChildren(list => list.map((c, k) => {
    if (k !== i) return c
    const next = { ...c, ...patch }
    // A new programme starts at its first level.
    if (patch.programme) next.level = findLevel(patch.programme, null, listId).level.id
    return next
  }))
  const addChild = () => setChildren(list => (list.length < MAX_CHILDREN ? [...list, newChild()] : list))
  const removeChild = i => setChildren(list => list.filter((_, k) => k !== i))

  const result = calculateFees(children, plan, countryId)
  const cur = result.currency
  const t = result.total
  const anyDiscount = result.lines.some(l => l.discount > 0)
  const termlyOnMonthly = plan === 'monthly' && result.lines.some(l => !l.monthlyPlan)
  // On the dollar list: an approximate amount in the country's own currency.
  const local = cur === 'USD' && country.show !== 'USD' && rates && rates[country.show] ? country.show : null
  const about = usd => (local ? approx(usd, local, rates) : null)

  // "Send me this quote": the family's details and the quote go to the
  // admissions team as an enquiry (POST /api/inquiries/public).
  const quoteText = () => [
    'Fee calculator quote for ' + country.name + ' (' + (plan === 'monthly' ? 'paying monthly' : 'paying termly') + ').',
    ...result.lines.map((l, k) => 'Child ' + (k + 1) + ': ' + l.programme.label + ', ' + l.level.label + ' = ' + money(l.monthlyPlan ? l.perMonth : l.perTerm, cur) + (l.monthlyPlan ? ' a month' : ' a term') + (l.discount ? ' (' + Math.round(l.discount * 100) + '% sibling discount)' : '')),
    'Total: ' + (t.monthly ? money(t.perMonth, cur) + ' a month, ' : '') + money(t.perTerm, cur) + ' a term, ' + money(t.perYear, cur) + ' a year.',
    'One-time: assessment ' + money(result.assessment, cur) + (result.board ? ', board fee ' + money(result.board, cur) : '') + '.',
  ].join(' ')
  const sendQuote = async () => {
    if (!quote.name.trim()) { setQuote(q => ({ ...q, error: 'Please enter your name.' })); return }
    if (!quote.phone.trim() && !quote.email.trim()) { setQuote(q => ({ ...q, error: 'Please enter a WhatsApp number or an email address.' })); return }
    setQuote(q => ({ ...q, busy: true, error: '' }))
    try {
      await api.post('/inquiries/public', {
        parentName: quote.name, parentPhone: quote.phone, parentEmail: quote.email,
        country: country.name, curriculum: result.lines.map(l => l.programme.label).join('; '),
        studentGrade: result.lines.map(l => l.level.label).join('; '),
        source: 'website', campaignTag: 'fee-calculator-quote', sourcePage: '/pricing', message: quoteText(),
      })
      try { window.gtag && window.gtag('event', 'fee_quote_request', { country: country.id }) } catch { /* tracking is optional */ }
      setQuote(q => ({ ...q, busy: false, sent: true }))
    } catch (e) {
      setQuote(q => ({ ...q, busy: false, error: e?.response?.data?.message || 'We could not send that. Please try again, or message us on WhatsApp.' }))
    }
  }

  const label = { display: 'block', fontFamily: SANS, fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 4 }
  const select = { width: '100%', minWidth: 0, boxSizing: 'border-box', fontFamily: SANS, fontSize: 14.5, color: INK, border: '1px solid #D8D0BF', borderRadius: 8, padding: '10px 12px', background: '#fff' }
  const planBtn = on => ({ flex: 1, fontFamily: SANS, fontSize: 14, fontWeight: 700, padding: '11px 12px', borderRadius: 8, cursor: 'pointer',
    border: '1.5px solid ' + (on ? CRIMSON : '#D8D0BF'), background: on ? '#FBF1F2' : '#fff', color: on ? CRIMSON : INK })

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', fontFamily: SANS }}>
      <div style={{ textAlign: 'center', marginBottom: 26 }}>
        <div style={{ fontSize: 11.5, letterSpacing: 2.5, fontWeight: 700, color: GOLD }}>FEE CALCULATOR</div>
        <h2 style={{ fontFamily: SERIF, fontSize: 'clamp(1.6rem,3.4vw,2.2rem)', fontWeight: 400, color: INK, margin: '8px 0 8px', lineHeight: 1.2 }}>Work out your fees</h2>
        <p style={{ fontSize: 15, color: MUTE, lineHeight: 1.65, maxWidth: 640, margin: '0 auto' }}>
          Tell us where your child lives, then choose each child's programme and level.
        </p>
      </div>

      <div className="sm-fee-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.15fr) minmax(0,1fr)', gap: 22, alignItems: 'start' }}>
        {/* Choices */}
        <div style={{ background: '#fff', border: '1px solid ' + LINE, borderRadius: 14, padding: '22px 22px 20px' }}>
          <div style={{ paddingBottom: 16, marginBottom: 16, borderBottom: '1px solid ' + LINE }}>
            <label style={label} htmlFor="sm-fee-country">Where does your child live?</label>
            <select id="sm-fee-country" style={select} value={countryId} onChange={e => setCountryId(e.target.value)}>
              {COUNTRIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div style={{ fontSize: 12.5, color: MUTE, marginTop: 6 }}>Fees follow the country your child lives in, and are confirmed when you enrol.</div>
          </div>
          {children.map((c, i) => {
            const { programme, level } = findLevel(c.programme, c.level, listId)
            return (
              <div key={i} style={{ paddingBottom: 16, marginBottom: 16, borderBottom: '1px solid ' + LINE }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontFamily: SERIF, fontSize: 17, fontWeight: 600, color: INK }}>{children.length > 1 ? 'Child ' + (i + 1) : 'Your child'}</div>
                  {children.length > 1 && (
                    <button type="button" onClick={() => removeChild(i)} aria-label={'Remove child ' + (i + 1)}
                      style={{ background: 'none', border: 'none', color: MUTE, fontFamily: SANS, fontSize: 13, fontWeight: 700, cursor: 'pointer', padding: 4 }}>Remove</button>
                  )}
                </div>
                <div className="sm-fee-pair" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 12 }}>
                  <div>
                    <label style={label} htmlFor={'sm-fee-prog-' + i}>Programme</label>
                    <select id={'sm-fee-prog-' + i} style={select} value={programme.id} onChange={e => setChild(i, { programme: e.target.value })}>
                      {offered.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={label} htmlFor={'sm-fee-level-' + i}>Level</label>
                    <select id={'sm-fee-level-' + i} style={select} value={level.id} onChange={e => setChild(i, { level: e.target.value })}>
                      {programme.levels.map(l => <option key={l.id} value={l.id}>{l.label} ({l.years})</option>)}
                    </select>
                  </div>
                </div>
              </div>
            )
          })}

          {children.length < MAX_CHILDREN && (
            <button type="button" onClick={addChild}
              style={{ fontFamily: SANS, fontSize: 13.5, fontWeight: 700, color: CRIMSON, background: '#fff', border: '1.5px dashed ' + GOLD, borderRadius: 8, padding: '9px 14px', cursor: 'pointer' }}>
              Add another child
            </button>
          )}
          <div style={{ fontSize: 12.5, color: MUTE, marginTop: 8 }}>A second child saves 10% on their tuition. Three or more children save 15% on every child's tuition.</div>

          <div style={{ marginTop: 20 }}>
            <div style={label}>How will you pay?</div>
            <div role="group" aria-label="Payment plan" style={{ display: 'flex', gap: 10 }}>
              <button type="button" aria-pressed={plan === 'termly'} onClick={() => setPlan('termly')} style={planBtn(plan === 'termly')}>Each term, in advance</button>
              <button type="button" aria-pressed={plan === 'monthly'} onClick={() => setPlan('monthly')} style={planBtn(plan === 'monthly')}>Each month</button>
            </div>
            <div style={{ fontSize: 12.5, color: MUTE, marginTop: 8 }}>A term is three months and a school year is {TERMS_PER_YEAR} terms. Paying monthly costs 5% more than paying termly.</div>
          </div>
        </div>

        {/* Result */}
        <div aria-live="polite" style={{ background: CREAM, border: '1px solid ' + LINE, borderTop: '4px solid ' + GOLD, borderRadius: 14, padding: '22px 22px 20px' }}>
          <div style={{ fontFamily: SERIF, fontSize: 19, fontWeight: 600, color: INK, marginBottom: 12 }}>Your fees</div>

          {result.lines.map(l => (
            <div key={l.i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderBottom: '1px solid ' + LINE }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{l.level.label}</div>
                <div style={{ fontSize: 12.5, color: MUTE }}>
                  {l.programme.label}
                  {l.discount > 0 && <span style={{ color: '#065F46', fontWeight: 700 }}> · {Math.round(l.discount * 100)}% sibling discount</span>}
                </div>
              </div>
              <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{money(l.monthlyPlan ? l.perMonth : l.perTerm, cur)}</div>
                <div style={{ fontSize: 12.5, color: MUTE }}>{l.monthlyPlan ? 'a month' : 'a term'}</div>
              </div>
            </div>
          ))}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(128px,1fr))', gap: 10, marginTop: 16 }}>
            {t.monthly && <Figure label="Each month" value={money(t.perMonth, cur)} about={about(t.perMonth)} strong />}
            <Figure label="Each term" value={money(t.perTerm, cur)} about={about(t.perTerm)} strong={!t.monthly} />
            <Figure label={'A year (' + TERMS_PER_YEAR + ' terms)'} value={money(t.perYear, cur)} about={about(t.perYear)} />
          </div>

          {local && <div style={{ fontSize: 12.5, color: MUTE, marginTop: 10 }}>Fees for {country.name} are invoiced in US dollars. The {local} amounts are approximate, at today's exchange rate.</div>}
          {termlyOnMonthly && <div style={{ fontSize: 12.5, color: MUTE, marginTop: 10 }}>CBC Senior School is paid each term and is not in the monthly figure.</div>}

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid ' + LINE, fontSize: 13.5, color: '#374151', lineHeight: 1.7 }}>
            <div style={{ fontWeight: 700, color: INK, marginBottom: 2 }}>Paid once, when you join</div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Assessment fee{children.length > 1 ? ', ' + children.length + ' children' : ''}</span><span style={{ whiteSpace: 'nowrap', marginLeft: 12 }}>{money(result.assessment, cur)}</span></div>
            {result.board > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Annual board fee, Cambridge and Edexcel</span><span style={{ whiteSpace: 'nowrap', marginLeft: 12 }}>{money(result.board, cur)}</span></div>}
          </div>

          {!quote.open && !quote.sent && (
            <button type="button" onClick={() => setQuote(q => ({ ...q, open: true }))}
              style={{ display: 'block', width: '100%', marginTop: 18, background: CRIMSON, color: '#fff', border: 'none', fontFamily: SANS, fontWeight: 700, fontSize: 14.5, padding: '13px 18px', borderRadius: 8, cursor: 'pointer' }}>
              Send me this quote
            </button>
          )}
          {quote.open && !quote.sent && (
            <div style={{ marginTop: 18, background: '#fff', border: '1px solid ' + LINE, borderRadius: 10, padding: 14 }}>
              <div style={{ fontFamily: SERIF, fontSize: 16, fontWeight: 600, color: INK, marginBottom: 8 }}>Where shall we send it?</div>
              <label style={label} htmlFor="sm-fee-q-name">Your name</label>
              <input id="sm-fee-q-name" style={{ ...select, marginBottom: 8 }} value={quote.name} autoComplete="name" onChange={e => setQuote(q => ({ ...q, name: e.target.value }))} />
              <label style={label} htmlFor="sm-fee-q-phone">WhatsApp number, with country code</label>
              <input id="sm-fee-q-phone" style={{ ...select, marginBottom: 8 }} value={quote.phone} inputMode="tel" autoComplete="tel" placeholder="+" onChange={e => setQuote(q => ({ ...q, phone: e.target.value }))} />
              <label style={label} htmlFor="sm-fee-q-email">Email (optional)</label>
              <input id="sm-fee-q-email" style={select} type="email" value={quote.email} autoComplete="email" onChange={e => setQuote(q => ({ ...q, email: e.target.value }))} />
              {quote.error && <div role="alert" style={{ fontSize: 13, color: '#991B1B', marginTop: 8 }}>{quote.error}</div>}
              <button type="button" disabled={quote.busy} onClick={sendQuote}
                style={{ display: 'block', width: '100%', marginTop: 12, background: CRIMSON, color: '#fff', border: 'none', fontFamily: SANS, fontWeight: 700, fontSize: 14.5, padding: '12px 18px', borderRadius: 8, cursor: quote.busy ? 'default' : 'pointer', opacity: quote.busy ? .7 : 1 }}>
                {quote.busy ? 'Sending...' : 'Send my quote'}
              </button>
            </div>
          )}
          {quote.sent && (
            <div role="status" style={{ marginTop: 18, background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 10, padding: 14, fontSize: 14, color: '#065F46', lineHeight: 1.6 }}>
              Thank you, {quote.name.trim().split(/\s+/)[0]}. Our admissions team has your quote and will send it to you and answer any questions.
            </div>
          )}
          <a href={bookHref} onClick={onBook}
            style={{ display: 'block', textAlign: 'center', marginTop: 10, color: CRIMSON, textDecoration: 'none', fontWeight: 700, fontSize: 14, padding: '11px 18px', borderRadius: 8, border: '1.5px solid ' + CRIMSON, background: '#fff' }}>
            Book an assessment
          </a>
          <div style={{ fontSize: 12, color: MUTE, lineHeight: 1.6, marginTop: 10 }}>
            An estimate. External examination fees are extra, at the board's rate.
            {anyDiscount ? ' Sibling discounts apply to tuition.' : ''} Your child's level and fee are confirmed in writing after the placement assessment.
          </div>
        </div>
      </div>

      <style>{`@media (max-width: 820px){ .sm-fee-grid{ grid-template-columns: minmax(0,1fr) !important } } @media (max-width: 520px){ .sm-fee-pair{ grid-template-columns: minmax(0,1fr) !important } }`}</style>
    </div>
  )
}

function Figure({ label, value, about, strong }) {
  return (
    <div style={{ background: '#fff', border: '1px solid ' + (strong ? GOLD : LINE), borderRadius: 10, padding: '10px 12px' }}>
      <div style={{ fontFamily: SANS, fontSize: 11.5, fontWeight: 700, color: MUTE, letterSpacing: .3 }}>{label}</div>
      <div style={{ fontFamily: SERIF, fontSize: strong ? 21 : 18, fontWeight: 600, color: INK, marginTop: 2, whiteSpace: 'nowrap' }}>{value}</div>
      {about && <div style={{ fontFamily: SANS, fontSize: 12, color: MUTE, marginTop: 2, whiteSpace: 'nowrap' }}>about {about}</div>}
    </div>
  )
}
