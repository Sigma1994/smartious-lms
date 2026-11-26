const test = require('node:test')
const assert = require('node:assert')
const { pickRates } = require('../src/routes/fx')

test('only sane exchange rates with a currency code are kept', () => {
  const r = pickRates({ rates: { NGN: 1500.5, EGP: '49.1', bad: 3, 'US$': 1, GBP: 0, KES: -1, AED: 3.6725, INR: 'x' } })
  assert.deepStrictEqual(r, { NGN: 1500.5, EGP: 49.1, AED: 3.6725 })
  assert.strictEqual(pickRates({ rates: {} }), null)
  assert.strictEqual(pickRates({}), null)
  assert.strictEqual(pickRates(null), null)
})
