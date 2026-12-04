/**
 * lib/bankDetails.js — the bank account a member of staff is paid into.
 *
 * Salaries are paid to bank accounts only. Staff banking in Kenya give a
 * local account; staff abroad give the details a SWIFT transfer needs.
 * The staff member and Finance can both edit them (routes/payroll.js).
 * They are private: read by their owner, Finance and the Principal only.
 */
const TYPES = ['local', 'swift']

const text = (v, max = 120) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max)
const code = (v, max = 40) => String(v == null ? '' : v).replace(/\s+/g, '').toUpperCase().slice(0, max)

/** Tidy what was typed into the stored shape. Unknown keys are dropped. */
function cleanBankDetails(input = {}) {
  const transferType = TYPES.includes(input.transferType) ? input.transferType : 'local'
  const base = {
    transferType,
    accountName:   text(input.accountName),
    bankName:      text(input.bankName),
    branch:        text(input.branch),
    accountNumber: code(input.accountNumber),
    bankCode:      code(input.bankCode, 20),
  }
  if (transferType === 'local') return base
  return {
    ...base,
    swiftCode:          code(input.swiftCode, 11),
    iban:               code(input.iban, 34),
    routingNumber:      code(input.routingNumber, 20),
    bankAddress:        text(input.bankAddress, 200),
    bankCountry:        text(input.bankCountry, 60),
    beneficiaryAddress: text(input.beneficiaryAddress, 200),
    accountCurrency:    code(input.accountCurrency, 3),
    intermediaryBank:   text(input.intermediaryBank, 200),
  }
}

/** What is wrong with these details, as sentences, or [] when they can be paid into. */
function bankDetailProblems(d) {
  const out = []
  if (!d || !d.transferType) return ['No bank details have been added.']
  if (!d.accountName) out.push('Add the name on the account.')
  if (!d.bankName) out.push('Add the name of the bank.')
  if (d.transferType === 'local') {
    if (!d.branch) out.push('Add the branch.')
    if (!/^[A-Z0-9]{5,20}$/.test(d.accountNumber || '')) out.push('Add the account number (5 to 20 letters or digits, no spaces).')
  } else {
    if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(d.swiftCode || '')) out.push('Add the SWIFT or BIC code (8 or 11 characters, for example EQBLKENA).')
    if (!d.iban && !d.accountNumber) out.push('Add the IBAN or the account number.')
    if (d.iban && !/^[A-Z]{2}[0-9]{2}[A-Z0-9]{10,30}$/.test(d.iban)) out.push('The IBAN does not look right: it starts with two letters and two digits.')
    if (!d.bankCountry) out.push('Add the country of the bank.')
    if (d.accountCurrency && !/^[A-Z]{3}$/.test(d.accountCurrency)) out.push('The account currency is a three-letter code, for example USD.')
  }
  return out
}
const bankDetailsComplete = (d) => bankDetailProblems(d).length === 0

/** The account as it is quoted back to its owner in an email: last four characters only. */
function maskedAccount(d) {
  const n = String((d && (d.iban || d.accountNumber)) || '')
  return n.length > 4 ? '•••• ' + n.slice(-4) : n
}

module.exports = { TYPES, cleanBankDetails, bankDetailProblems, bankDetailsComplete, maskedAccount }
