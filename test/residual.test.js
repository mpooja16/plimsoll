// Owned hardware is amortised to ZERO, and that is a known understatement.
//
// `capex / amortMonths` writes an H100 down to nothing over 36 months. It is not
// worthless at month 36 — every buy-vs-rent model outside this project carries a
// resale term, and charging the full purchase price overstates what owning costs.
//
// It is also the mirror of a bias already disclosed: no cost of capital is modelled,
// which flatters owning. Two opposite errors that partly cancel are worse than
// either alone, because the total looks fine and neither is visible.
//
// The default stays zero because a non-zero one would move the paper's published
// figures, and a DOI'd document must not change because somebody picked a plausible
// percentage. These tests pin that the mechanism works, that zero is still the
// default, and that the omission is DECLARED rather than silent.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { modelEconomics, RESIDUAL_VALUE } from '../client/src/hwcalc.js'
import { pricedModels, pricedGpus } from '../client/src/hwdata.js'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const J = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
const model = pricedModels(J('server/paper-prices.json')).find((m) => m.id === 'llama-70b')
const gpu = pricedGpus(J('server/paper-gpu-prices.json')).find((g) => g.id === 'h100')

const OPTS = {
  amortMonths: 36, kwhCost: 0.12, pue: 1.3, overheadPct: 15,
  personnelMonthly: 3000, spacePerKwMonth: 150,
  peakTokPerMin: 1041667, dutyPct: 33.33, outputShare: 0.2
}
const own = (residualPct) => modelEconomics(model, gpu, 'fp8', { ...OPTS, mode: 'own', ...(residualPct != null ? { residualPct } : {}) })

describe('residual value of owned hardware', () => {
  test('the default is zero, and the paper therefore does not move', () => {
    assert.equal(RESIDUAL_VALUE.pct, 0)
    assert.equal(own().residual, 0)
    assert.equal(own().residualPct, 0)
    // Full purchase price across the window, which is the pre-existing behaviour.
    const e = own()
    assert.ok(Math.abs(e.breakdown.compute - e.capex / 36) < 0.01)
  })

  test('the omission is declared rather than buried in a division', () => {
    assert.equal(RESIDUAL_VALUE.basis, 'estimate')
    assert.match(RESIDUAL_VALUE.note, /understates/)
    assert.match(RESIDUAL_VALUE.note, /volatile/)
  })

  test('setting it amortises the DEPRECIATION, not the purchase price', () => {
    const e = own(0.3)
    assert.equal(Math.round(e.residual), Math.round(e.capex * 0.3))
    // 30% residual removes exactly 30% of the monthly compute charge.
    assert.ok(Math.abs(e.breakdown.compute - (e.capex * 0.7) / 36) < 0.01)
    assert.ok(e.selfHostMonthly < own().selfHostMonthly, 'owning must get cheaper')
  })

  test('it only applies to owning — renting has no asset to resell', () => {
    const r = modelEconomics(model, gpu, 'fp8', { ...OPTS, mode: 'rent', residualPct: 0.5 })
    assert.equal(r.residual, 0)
    assert.equal(r.residualPct, 0)
  })

  test('nonsense percentages cannot invent money', () => {
    // A residual above the purchase price would make the hardware free or
    // profitable, which is the kind of input that should clamp rather than compute.
    for (const bad of [1.5, 2, Infinity, NaN, -1, undefined]) {
      const e = own(bad)
      assert.ok(e.residual >= 0, `residual must not go negative for ${bad}`)
      assert.ok(e.residual <= e.capex, `residual must not exceed capex for ${bad}`)
      assert.ok(Number.isFinite(e.selfHostMonthly), `monthly must stay finite for ${bad}`)
      assert.ok(e.selfHostMonthly >= 0, `monthly must not go negative for ${bad}`)
    }
  })

  test('a full write-off leaves only the running costs', () => {
    const e = own(1)
    assert.equal(Math.round(e.breakdown.compute), 0, 'nothing left to amortise')
    assert.ok(e.selfHostMonthly > 0, 'power, space, people and overhead remain')
  })
})
