/**
 * BankDetailsForm: the bank account a member of staff is paid into.
 *
 * Salaries are paid to bank accounts only: a Kenyan account, or the
 * details a SWIFT transfer needs for a bank abroad. Used by staff for
 * their own account (endpoint /payroll/my/bank) and by Finance for
 * anyone's (endpoint /payroll/bank-details/:userId, with `initial`).
 * The server checks and tidies what is typed (backend lib/bankDetails.js).
 */
import { useEffect, useState } from 'react'
import { api } from '../context/ctx.jsx'

const CR = '#8B1A2E', LINE = '#E8E2D6', MUTED = '#6B6B6B', CREAM = '#FDFAF4', GREEN = '#065F46'
const BLANK = { transferType: 'local', accountName: '', bankName: '', branch: '', accountNumber: '', bankCode: '', swiftCode: '', iban: '', routingNumber: '', bankAddress: '', bankCountry: '', beneficiaryAddress: '', accountCurrency: '', intermediaryBank: '' }
const LOCAL_FIELDS = [
  ['accountName', 'Name on the account', 'Exactly as the bank has it', true],
  ['bankName', 'Bank', 'For example Equity Bank Kenya', true],
  ['branch', 'Branch', 'For example Westlands', true],
  ['accountNumber', 'Account number', 'Digits only, no spaces', true],
  ['bankCode', 'Bank code', 'Optional'],
]
const SWIFT_FIELDS = [
  ['accountName', 'Name on the account', 'Exactly as the bank has it', true],
  ['beneficiaryAddress', 'Your address', 'Street, city and country'],
  ['bankName', 'Bank', 'The full name of your bank', true],
  ['swiftCode', 'SWIFT or BIC code', '8 or 11 characters', true],
  ['iban', 'IBAN', 'If your bank uses one'],
  ['accountNumber', 'Account number', 'If there is no IBAN'],
  ['bankAddress', 'Bank address', 'Branch street and city'],
  ['bankCountry', 'Country of the bank', 'For example United Kingdom', true],
  ['accountCurrency', 'Account currency', 'For example USD'],
  ['routingNumber', 'Routing or sort code', 'Optional'],
  ['intermediaryBank', 'Intermediary bank', 'Optional: name and SWIFT code'],
]
const summary = (d) => !d ? '' : d.transferType === 'swift'
  ? [d.bankName, d.swiftCode, d.iban || d.accountNumber, d.bankCountry].filter(Boolean).join(' · ')
  : [d.bankName, d.branch, d.accountNumber].filter(Boolean).join(' · ')

export default function BankDetailsForm({ endpoint, initial, toast, onSaved, title = 'My bank details', startOpen = false }) {
  const [saved, setSaved] = useState(initial === undefined ? null : initial)
  const [f, setF] = useState({ ...BLANK, ...(initial || {}) })
  const [open, setOpen] = useState(startOpen)
  const [loading, setLoading] = useState(initial === undefined)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (initial !== undefined) return
    api.get(endpoint)
      .then(r => { const d = r.data?.data?.bankDetails || null; setSaved(d); setF({ ...BLANK, ...(d || {}) }); if (!d) setOpen(true) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [endpoint])

  const save = async () => {
    setSaving(true); setError('')
    try {
      const r = await api.put(endpoint, f)
      const d = r.data?.data?.bankDetails || f
      setSaved(d); setF({ ...BLANK, ...d }); setOpen(false)
      toast?.ok?.(r.data?.message || 'Bank details saved.')
      onSaved?.(d)
    } catch (e) {
      setError(e?.response?.data?.message || 'Could not save the bank details.')
    } finally { setSaving(false) }
  }

  const fields = f.transferType === 'swift' ? SWIFT_FIELDS : LOCAL_FIELDS
  const inp = { width: '100%', boxSizing: 'border-box', padding: '9px 11px', border: '1.5px solid ' + LINE, borderRadius: 8, fontSize: 13, fontFamily: 'inherit', background: '#fff' }

  return (
    <div style={{ background: '#fff', border: '1.5px solid ' + LINE, borderTop: '3px solid #C9A030', borderRadius: 12, padding: 18, marginBottom: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#1A1A1A' }}>{title}</div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, lineHeight: 1.5 }}>
            {loading ? 'Loading...' : saved
              ? <><span style={{ color: GREEN, fontWeight: 700 }}>{saved.transferType === 'swift' ? 'Bank outside Kenya' : 'Bank in Kenya'}</span>{' · '}{summary(saved)}{saved.updatedAt ? ' · updated ' + new Date(saved.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + (saved.updatedByName ? ' by ' + saved.updatedByName : '') : ''}</>
              : <span style={{ color: '#B45309', fontWeight: 700 }}>No bank details yet. Salary is paid to a bank account, so please add yours.</span>}
          </div>
        </div>
        {!loading && !open && (
          <button onClick={() => setOpen(true)} style={{ background: '#fff', color: CR, border: '1.5px solid ' + CR, padding: '8px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
            {saved ? 'Edit' : 'Add bank details'}
          </button>
        )}
      </div>

      {open && (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            {[['local', 'Bank in Kenya'], ['swift', 'Bank outside Kenya (SWIFT)']].map(([k, l]) => (
              <button key={k} onClick={() => setF(p => ({ ...p, transferType: k }))}
                style={{ padding: '8px 14px', borderRadius: 99, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: '1.5px solid ' + (f.transferType === k ? CR : LINE), background: f.transferType === k ? CREAM : '#fff', color: f.transferType === k ? CR : '#4B5563' }}>{l}</button>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 12 }}>
            {fields.map(([k, label, hint, required]) => (
              <label key={k} style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#4B5563' }}>
                {label}{required ? ' *' : ''}
                <input value={f[k] || ''} onChange={e => setF(p => ({ ...p, [k]: e.target.value }))} placeholder={hint} style={{ ...inp, marginTop: 4, fontWeight: 400 }}/>
              </label>
            ))}
          </div>
          <div style={{ fontSize: 12, color: MUTED, marginTop: 12, lineHeight: 1.55 }}>
            {f.transferType === 'swift'
              ? 'Give either an IBAN or an account number. Check the SWIFT code with your bank: a wrong code sends the money back, less bank fees.'
              : 'Mobile money cannot be used for salary. The name must match the account exactly, or the bank will reject the payment.'}
          </div>
          {error && <div style={{ marginTop: 12, background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', borderRadius: 8, padding: '9px 12px', fontSize: 12.5, fontWeight: 600 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button onClick={save} disabled={saving} style={{ background: saving ? '#9CA3AF' : CR, color: '#fff', border: 'none', padding: '10px 20px', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: saving ? 'wait' : 'pointer' }}>{saving ? 'Saving...' : 'Save bank details'}</button>
            {saved && <button onClick={() => { setOpen(false); setError(''); setF({ ...BLANK, ...saved }) }} style={{ background: '#fff', color: '#4B5563', border: '1.5px solid ' + LINE, padding: '10px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Cancel</button>}
          </div>
        </div>
      )}
    </div>
  )
}
