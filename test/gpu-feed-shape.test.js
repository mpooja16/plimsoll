// The live GPU rental price must actually reach the calculation.
//
// It did not, for months. `pricedGpus()` reads `gpuFeed.gpus[id]`, which works on
// the RAW feed the server holds — keyed by id — and silently returns undefined on
// the /api/gpus RESPONSE, where `gpus` is an array the server has already priced.
// Every browser call therefore fell through to the dated constant: $2.40 against a
// live $3.33, a 39% understatement of the rental cost on every estimate the page
// produced.
//
// Nothing caught it because both paths return a plausible number, and because the
// freshness stamp reads `gpuFeed.asOf` directly. The page rendered "Rental rates
// come from 6 live marketplace queries as of 2026-12-13" above figures computed
// from a constant dated months earlier.
//
// A provenance claim the numbers do not honour is the worst defect this project can
// carry — it is the exact thing the paper accuses other people's break-evens of.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { pricedGpus } from '../client/src/hwdata.js'

const RAW = { asOf: '2026-12-13', gpus: { h100: { median: 3.334, min: 2.1, max: 4.6, n: 6 } } }
const h100 = (feed) => pricedGpus(feed).find((g) => g.id === 'h100')

describe('the live GPU feed reaches the numbers', () => {
  test('the raw server-side feed prices live', () => {
    const g = h100(RAW)
    assert.equal(g.rentHr, 3.334)
    assert.equal(g.rentSource, 'live')
    assert.equal(g.rentAsOf, '2026-12-13')
  })

  test('the /api/gpus response shape ALSO prices live', () => {
    // The regression. This is what every browser call passes, and it used to fall
    // through to the constant.
    const apiShape = { asOf: RAW.asOf, live: true, gpus: pricedGpus(RAW) }
    const g = h100(apiShape)
    assert.equal(g.rentSource, 'live', 'the API response shape must not fall back to a constant')
    assert.equal(g.rentHr, 3.334)
  })

  test('a round trip through the API shape does not drift', () => {
    // Re-pricing an already-priced list must be a no-op, not a silent downgrade.
    const once = pricedGpus(RAW)
    const twice = pricedGpus({ gpus: once })
    assert.deepEqual(twice, once)
  })

  test('no feed still falls back to the dated constant, and says so', () => {
    const g = h100(null)
    assert.equal(g.rentSource, 'constant')
    assert.ok(g.rentHr > 0)
  })

  test('an empty or malformed feed does not invent a price', () => {
    for (const bad of [{}, { gpus: null }, { gpus: {} }, { gpus: [] }]) {
      const list = pricedGpus(bad)
      assert.ok(Array.isArray(list), 'always returns a list')
      if (list.length) assert.ok(list.every((g) => g.rentHr > 0), 'every GPU keeps a usable price')
    }
  })
})
