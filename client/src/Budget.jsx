import React from 'react'
import { budgetPlan, budgetVerdict } from './budget.js'

// The inverse question, on the results page: given what this team can actually
// spend, what can they do?
//
// It exists because the cost model reports `capex / amortMonths` as a monthly
// figure, which silently assumes the capital exists and can be spread over three
// years at no cost of capital. For a small team both halves are usually false, and
// nothing on screen said so — a team with no money in the bank and a team with
// $200,000 got the same verdict.
//
// Everything here is derived from the economics already computed for the estimate
// above it. Nothing is priced twice.

const money = (n) => {
  if (!Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a >= 1e6) return `$${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`
  if (a >= 1e3) return `$${Math.round(n / 1e3)}k`
  return `$${Math.round(n)}`
}
const exact = (n) => `$${Math.round(n).toLocaleString()}`
const perDay = (n) => {
  if (!Number.isFinite(n) || n == null) return null
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B tokens/day`
  if (n >= 1e6) return `${Math.round(n / 1e6)}M tokens/day`
  return `${Math.round(n).toLocaleString()} tokens/day`
}

export default function Budget({
  e, apiMonthly, modelLabel,
  capitalNow, monthlyBudget, horizonMonths,
  setCapitalNow, setMonthlyBudget, setHorizonMonths
}) {
  // Renting has no capex — you are paying for somebody else's. Owning does, and
  // that single asymmetry is the thing an amortised monthly figure erases.
  const options = [
    { id: 'own', label: 'Own the GPUs', upfront: e.capex, monthly: e.ownMonthly, ceilingPerDay: e.ceilingPerDay },
    { id: 'rent', label: 'Rent the GPUs', upfront: 0, monthly: e.rentMonthly, ceilingPerDay: e.ceilingPerDay },
    { id: 'api', label: `Neocloud API`, upfront: 0, monthly: apiMonthly, meteredPer1M: e.apiPer1M }
  ]

  const active = monthlyBudget > 0 || capitalNow > 0
  const plan = budgetPlan({ options, capitalNow, monthlyBudget, horizonMonths })

  return (
    <section className="panel budget">
      <h2>What can this budget actually buy?</h2>
      <p className="muted">
        The estimate above assumes you can spread hardware over {horizonMonths} months.
        That is a financing assumption, not a technical one — so say what you have, and
        this says which options are genuinely open to you.
      </p>

      <div className="budget-inputs">
        <label>
          <span>Capital available now</span>
          <input type="number" min="0" step="10000" value={capitalNow}
            onChange={(ev) => setCapitalNow(Math.max(0, +ev.target.value || 0))} />
          <small>Cash you can spend up front. Often zero, and that is the point.</small>
        </label>
        <label>
          <span>Budget per month</span>
          <input type="number" min="0" step="1000" value={monthlyBudget}
            onChange={(ev) => setMonthlyBudget(Math.max(0, +ev.target.value || 0))} />
          <small>What the run-rate can carry.</small>
        </label>
        <label>
          <span>Horizon</span>
          <input type="number" min="1" max="240" step="6" value={horizonMonths}
            onChange={(ev) => setHorizonMonths(Math.min(240, Math.max(1, +ev.target.value || 1)))} />
          <small>Months this decision has to last.</small>
        </label>
      </div>

      {!active && (
        <p className="muted small">
          Enter a budget to see which options are reachable. With nothing entered this
          is the same comparison as above, which assumes any capital requirement can
          simply be amortised.
        </p>
      )}

      {active && (
        <>
          <p className="budget-verdict">{budgetVerdict(plan, exact)}</p>

          <table className="budget-table">
            <thead>
              <tr>
                <th>Option</th><th>Up front</th><th>Per month</th>
                <th>Over {horizonMonths} mo</th><th>Serves</th><th>Reachable?</th>
              </tr>
            </thead>
            <tbody>
              {plan.options.map((o) => (
                <tr key={o.id} className={o.cashflowFeasible ? '' : 'blocked'}>
                  <td>
                    {o.label}
                    {plan.best?.id === o.id && <span className="pill best">best fit</span>}
                  </td>
                  <td>{o.upfront > 0 ? exact(o.upfront) : '—'}</td>
                  <td>{exact(o.monthly)}</td>
                  <td>{money(o.totalOverHorizon)}</td>
                  <td className="muted small">{perDay(o.servesPerDay) || '—'}</td>
                  <td>
                    {o.cashflowFeasible
                      ? <span className="ok">yes</span>
                      : (
                        <span className="no">
                          {o.blockedBy === 'capital' && `needs ${exact(o.capitalShort)} capital`}
                          {o.blockedBy === 'run-rate' && `${exact(o.runRateShort)}/mo over budget`}
                          {o.blockedBy === 'both' && `${exact(o.capitalShort)} capital and ${exact(o.runRateShort)}/mo short`}
                        </span>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {plan.crossovers.filter((c) => c.withinHorizon).map((c) => {
            const a = plan.options.find((o) => o.id === c.cheaper)
            const b = plan.options.find((o) => o.id === c.than)
            return (
              <p key={`${c.cheaper}-${c.than}`} className="muted small">
                <b>{a.label}</b> only overtakes <b>{b.label}</b> at <b>month {c.atMonth}</b>.
                Below that horizon the capex has not repaid, whatever the monthly figure suggests.
              </p>
            )
          })}

          <p className="muted small">
            No cost of capital is modelled: a dollar spent today counts the same as one
            spent in month {horizonMonths}, which flatters owning. Capex is a dated
            constant and a real purchase is negotiated.
          </p>
        </>
      )}
    </section>
  )
}
