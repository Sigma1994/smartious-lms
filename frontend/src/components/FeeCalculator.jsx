/**
 * components/FeeCalculator.jsx
 * The fee calculator on the pricing page. A parent chooses each child's
 * programme and level and how they will pay, and sees the fee per term,
 * per month and per year, with sibling discounts and the one-time fees.
 *
 * Every figure comes from data/fees2027.js, the published Fee Structure 2027.
 */
import { useState } from 'react'
import {
  PROGRAMMES, findLevel, calculateFees, money,
  ASSESSMENT_FEE_USD, BOARD_FEE_USD, TERMS_PER_YEAR,
} from '../data/fees2027.js'

const SERIF = "'Source Serif 4',Georgia,serif"
const SANS = "'DM Sans',system-ui,sans-serif"
const INK = '#080C14', CRIMSON = '#7D1025', GOLD = '#C9A030', LINE = '#E5DFD3', MUTE = '#5B6472', CREAM = '#FDFAF4'
const MAX_CHILDREN = 5

const newChild = () => ({ programme: 'british', level: 'primary' })

export default function FeeCalculator({ onBook, bookHref = '/assessment' }) {
  const [children, setChildren] = useState([newChild()])
  const [plan, setPlan] = useState('termly')

  const setChild = (i, patch) => setChildren(list => list.map((c, k) => {
    if (k !== i) return c
    const next = { ...c, ...patch }
    // A new programme starts at its first level.
    if (patch.programme) next.level = findLevel(patch.programme).level.id
    return next
  }))
  const addChild = () => setChildren(list => (list.length < MAX_CHILDREN ? [...list, newChild()] : list))
  const removeChild = i => setChildren(list => list.filter((_, k) => k !== i))

  const result = calculateFees(children, plan)
  const currencies = Object.keys(result.totals)
  const anyDiscount = result.lines.some(l => l.discount > 0)
  const cbcOnMonthly = plan === 'monthly' && result.lines.some(l => !l.monthlyPlan)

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
          Choose each child's programme and level. The calculator uses our published 2027 fees.
        </p>
      </div>

      <div className="sm-fee-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.15fr) minmax(0,1fr)', gap: 22, alignItems: 'start' }}>
        {/* Choices */}
        <div style={{ background: '#fff', border: '1px solid ' + LINE, borderRadius: 14, padding: '22px 22px 20px' }}>
          {children.map((c, i) => {
            const { programme } = findLevel(c.programme, c.level)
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
                    <select id={'sm-fee-prog-' + i} style={select} value={c.programme} onChange={e => setChild(i, { programme: e.target.value })}>
                      {PROGRAMMES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={label} htmlFor={'sm-fee-level-' + i}>Level</label>
                    <select id={'sm-fee-level-' + i} style={select} value={c.level} onChange={e => setChild(i, { level: e.target.value })}>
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
                <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{l.monthlyPlan ? money(l.perMonth, l.currency) : money(l.perTerm, l.currency)}</div>
                <div style={{ fontSize: 12.5, color: MUTE }}>{l.monthlyPlan ? 'a month' : 'a term'}</div>
              </div>
            </div>
          ))}

          {currencies.map(cur => {
            const t = result.totals[cur]
            return (
              <div key={cur} style={{ marginTop: 16 }}>
                {currencies.length > 1 && <div style={{ fontSize: 11.5, letterSpacing: 1.5, fontWeight: 700, color: MUTE, marginBottom: 6 }}>{cur === 'KES' ? 'IN KENYA SHILLINGS' : 'IN US DOLLARS'}</div>}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(128px,1fr))', gap: 10 }}>
                  {t.monthly && <Figure label="Each month" value={money(t.perMonth, cur)} strong />}
                  <Figure label="Each term" value={money(t.perTerm, cur)} strong={!t.monthly} />
                  <Figure label={'A year (' + TERMS_PER_YEAR + ' terms)'} value={money(t.perYear, cur)} />
                </div>
              </div>
            )
          })}

          {cbcOnMonthly && <div style={{ fontSize: 12.5, color: MUTE, marginTop: 10 }}>CBC Senior School is paid each term.</div>}

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid ' + LINE, fontSize: 13.5, color: '#374151', lineHeight: 1.7 }}>
            <div style={{ fontWeight: 700, color: INK, marginBottom: 2 }}>Paid once, when you join</div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Assessment fee{children.length > 1 ? ', ' + children.length + ' children' : ''}</span><span style={{ whiteSpace: 'nowrap', marginLeft: 12 }}>{money(result.assessmentUsd, 'USD')}</span></div>
            {result.boardUsd > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Annual board fee, Cambridge and Edexcel</span><span style={{ whiteSpace: 'nowrap', marginLeft: 12 }}>{money(result.boardUsd, 'USD')}</span></div>}
          </div>

          <a href={bookHref} onClick={onBook}
            style={{ display: 'block', textAlign: 'center', marginTop: 18, background: CRIMSON, color: '#fff', textDecoration: 'none', fontWeight: 700, fontSize: 14.5, padding: '13px 18px', borderRadius: 8 }}>
            Book an assessment
          </a>
          <div style={{ fontSize: 12, color: MUTE, lineHeight: 1.6, marginTop: 10 }}>
            An estimate from the Fee Structure 2027. External examination fees are extra, at the board's rate.
            {anyDiscount ? ' Sibling discounts apply to tuition.' : ''} Your child's level and fee are confirmed in writing after the placement assessment (USD {ASSESSMENT_FEE_USD}){result.boardUsd > 0 ? ', and the board fee is USD ' + BOARD_FEE_USD + ' a year for each Cambridge or Edexcel student' : ''}.
          </div>
        </div>
      </div>

      <style>{`@media (max-width: 820px){ .sm-fee-grid{ grid-template-columns: minmax(0,1fr) !important } } @media (max-width: 520px){ .sm-fee-pair{ grid-template-columns: minmax(0,1fr) !important } }`}</style>
    </div>
  )
}

function Figure({ label, value, strong }) {
  return (
    <div style={{ background: '#fff', border: '1px solid ' + (strong ? GOLD : LINE), borderRadius: 10, padding: '10px 12px' }}>
      <div style={{ fontFamily: SANS, fontSize: 11.5, fontWeight: 700, color: MUTE, letterSpacing: .3 }}>{label}</div>
      <div style={{ fontFamily: SERIF, fontSize: strong ? 21 : 18, fontWeight: 600, color: INK, marginTop: 2, whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  )
}
