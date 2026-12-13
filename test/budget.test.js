// The budget planner, and specifically the case it exists for: an option that is
// cheaper overall and impossible to pay for.
//
// Before this, `capex / amortMonths` was reported as a monthly figure, so a team
// with no capital and a team with $200,000 in the bank received the same verdict.
// The tests below are mostly about that distinction, because every other number
// here already comes from modelEconomics and is tested there.

import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { budgetPlan, crossovers, cumulative, budgetVerdict } from '../client/src/budget.js'

// Real figures from the paper's headline fleet — Llama 3.3 70B, fp8, 3x H100 at
// 200k req/day — not fixtures chosen to flatter the feature.
//
//   own    111,000 up front + 7,629/mo
//   rent         0 up front + 9,412/mo
//   api          0 up front + 3,600/mo
//
// Which produces a result worth stating plainly: at this fleet, OWNING DOES NOT
// REPAY INSIDE THE 36 MONTHS THE MODEL AMORTISES OVER. It overtakes renting at
// month 63. The default `amortMonths: 36` therefore spreads a cost over a period
// shorter than the point at which the purchase makes sense, which is the kind of
// thing a monthly-figure-only view cannot show you.
const OWN = { id: 'own', label: 'Own the GPUs', upfront: 111000, monthly: 7629, ceilingPerDay: 963300017 }
const RENT = { id: 'rent', label: 'Rent the GPUs', upfront: 0, monthly: 9412, ceilingPerDay: 963300017 }
const API = { id: 'api', label: 'Neocloud API', upfront: 0, monthly: 3600, meteredPer1M: 0.26 }
const ALL = [OWN, RENT, API]

describe('budget planning', () => {
  test('capital you do not have rules an option out, however good its monthly looks', () => {
    // The exact failure this file exists for. Over 72 months owning IS cheapest —
    // and it needs $111,000 on day one, which a team without capital does not have.
    const plan = budgetPlan({ options: [OWN, RENT], capitalNow: 0, monthlyBudget: 12000, horizonMonths: 72 })

    const own = plan.options.find((o) => o.id === 'own')
    assert.equal(own.cashflowFeasible, false)
    assert.equal(own.blockedBy, 'capital')
    assert.equal(own.capitalShort, 111000)

    // Still cheapest in total, which is why the old answer was wrong rather than
    // merely incomplete: an amortised monthly figure would have recommended it.
    assert.equal(own.totalFeasible, true)
    assert.ok(own.totalOverHorizon < plan.best.totalOverHorizon)
    assert.equal(plan.outOfReach[0].id, 'own')
    assert.equal(plan.best.id, 'rent')
  })

  test('with the capital, the same inputs pick owning', () => {
    const plan = budgetPlan({ options: [OWN, RENT], capitalNow: 150000, monthlyBudget: 12000, horizonMonths: 72 })
    assert.equal(plan.best.id, 'own')
    assert.equal(plan.outOfReach.length, 0)
  })

  test('at the amortisation window the model uses, owning has NOT repaid', () => {
    // The finding this file surfaced. `amortMonths` defaults to 36 and owning does
    // not overtake renting until month 63, so the default spreads a cost over a
    // period shorter than the point at which the purchase pays for itself.
    const plan = budgetPlan({ options: [OWN, RENT], capitalNow: 500000, monthlyBudget: 12000, horizonMonths: 36 })
    assert.equal(plan.best.id, 'rent')
    const cross = plan.crossovers.find((c) => c.cheaper === 'own' && c.than === 'rent')
    assert.equal(cross.atMonth, 63)
    assert.equal(cross.withinHorizon, false, 'the crossover lies beyond the horizon')
  })

  test('a run-rate that is too low is reported separately from a capital wall', () => {
    // These need different responses — serve less, versus raise money — so they
    // must not collapse into one "unaffordable". Capital is ample here, so the only
    // thing that can rule an option out is its run-rate.
    const plan = budgetPlan({ options: ALL, capitalNow: 500000, monthlyBudget: 8000, horizonMonths: 36 })

    // rent is 9,412 a month against an 8,000 budget: short on run-rate, not capital.
    const rent = plan.options.find((o) => o.id === 'rent')
    assert.equal(rent.blockedBy, 'run-rate')
    assert.equal(rent.runRateShort, 1412)
    assert.equal(rent.capitalShort, 0)

    // own costs 111,000 up front, which this team HAS, and 7,629 a month, which it
    // can also cover — so a capital-heavy option is reachable while a capital-free
    // one is not. That inversion is the thing a monthly-only view cannot express.
    const own = plan.options.find((o) => o.id === 'own')
    assert.equal(own.cashflowFeasible, true)
    assert.equal(own.blockedBy, null)
  })

  test('short of both is reported as both', () => {
    const plan = budgetPlan({ options: [OWN], capitalNow: 1000, monthlyBudget: 100, horizonMonths: 12 })
    const own = plan.options[0]
    assert.equal(own.blockedBy, 'both')
    assert.equal(own.capitalShort, 110000)
    assert.equal(own.runRateShort, 7529)
    assert.equal(plan.nothingFits, true)
  })

  test('the horizon changes the answer, which is the point', () => {
    const short = budgetPlan({ options: [OWN, RENT], capitalNow: 150000, monthlyBudget: 12000, horizonMonths: 6 })
    const long = budgetPlan({ options: [OWN, RENT], capitalNow: 150000, monthlyBudget: 12000, horizonMonths: 72 })
    // Same budget, same hardware, opposite answers. A team planning six months and
    // a team planning six years should not be told the same thing.
    assert.equal(short.best.id, 'rent')
    assert.equal(long.best.id, 'own')
  })

  test('pay-per-token scales with spend; a fleet does not', () => {
    const plan = budgetPlan({ options: ALL, capitalNow: 150000, monthlyBudget: 7200, horizonMonths: 36 })
    const api = plan.options.find((o) => o.id === 'api')
    const own = plan.options.find((o) => o.id === 'own')
    // Double the API budget, double the tokens. The fleet serves its ceiling either
    // way, and costs the same whether saturated or idle.
    const half = budgetPlan({ options: ALL, capitalNow: 150000, monthlyBudget: 3600, horizonMonths: 36 })
    void plan
    const apiHalf = half.options.find((o) => o.id === 'api')
    assert.ok(Math.abs(api.servesPerDay / apiHalf.servesPerDay - 2) < 0.01)
    assert.equal(own.servesPerDay, OWN.ceilingPerDay)
  })

  test('crossover is where cumulative spend actually overtakes', () => {
    // own: 111000 + 7629m, api: 3600m -> equal at 111000 / (7629-3600)... but own is
    // DEARER monthly here, so it never overtakes and must not be reported.
    // own is dearer up front AND dearer monthly than the API here, so it never
    // overtakes and must not be reported as if it might.
    const none = crossovers([OWN, API], 36)
    assert.equal(none.length, 0, 'an option that is dearer both ways never crosses')

    // Dearer up front, cheaper monthly: that shape does cross.
    const [c] = crossovers([OWN, RENT], 120)
    assert.equal(c.cheaper, 'own')
    assert.equal(c.than, 'rent')
    assert.equal(c.atMonth, 63)
    assert.equal(c.withinHorizon, true)
  })

  test('cumulative spend starts at the capex and grows by the run-rate', () => {
    const [own] = cumulative([OWN], 3)
    assert.deepEqual(own.points.map((p) => p.total), [111000, 118629, 126258, 133887])
  })

  test('the verdict names the financing wall rather than burying it', () => {
    const plan = budgetPlan({ options: [OWN, RENT], capitalNow: 0, monthlyBudget: 12000, horizonMonths: 72 })
    const v = budgetVerdict(plan)
    assert.match(v, /Rent the GPUs is the best fit/)
    assert.match(v, /financing question, not a technical one/)
    assert.match(v, /\$111,000 of capital you do not have/)
    assert.match(v, /owning hardware is not on the table/)
  })

  test('when nothing fits it says what would change that', () => {
    const plan = budgetPlan({ options: [OWN], capitalNow: 0, monthlyBudget: 10, horizonMonths: 12 })
    const v = budgetVerdict(plan)
    assert.match(v, /Nothing fits this budget/)
    assert.match(v, /Serving less, or a smaller model/)
  })

  test('a zero or nonsense horizon does not produce Infinity or NaN', () => {
    for (const horizonMonths of [0, -5, 0.4]) {
      const plan = budgetPlan({ options: ALL, capitalNow: 1000, monthlyBudget: 1000, horizonMonths })
      assert.equal(plan.horizonMonths, 1)
      for (const o of plan.options) {
        assert.ok(Number.isFinite(o.totalOverHorizon), 'total must stay finite')
      }
      assert.doesNotMatch(budgetVerdict(plan), /NaN|Infinity/)
    }
  })
})
