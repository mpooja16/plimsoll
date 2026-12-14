// The inverse question: given a budget, what can a team actually do?
//
// The rest of this project answers "here is my workload, what will it cost?" That
// is the question a calculator naturally asks and the wrong way round for anyone
// deciding whether to start.
//
// WHY THIS IS A CORRECTION AND NOT A FEATURE. The cost model computes
// `capex / amortMonths` and reports the result as a monthly figure. That silently
// assumes the capital exists and can be spread over three years at no cost of
// capital. For a small team both halves are usually false, and nothing on screen
// said so — which means the tool would recommend buying $111,000 of GPUs to a team
// with $4,000 a month and no bank balance, and a team with $200,000 in the bank got
// exactly the same verdict. Capital availability was not an input.
//
// A finance assumption wearing a technical answer's clothes is precisely what this
// project exists to catch in other people's numbers.
//
// NOTHING HERE RE-DERIVES A COST. Every figure arrives from modelEconomics() and is
// only filtered, compared and projected. The moment this file computes a price of
// its own it starts disagreeing with the paper, which is this repository's named
// failure mode.

// Two tests, and the gap between them is the whole point.
//
//   cashflow-feasible — you can actually pay for it as it falls due. Capex has to
//                       come out of capital you hold TODAY.
//   total-feasible    — it is affordable across the horizon in aggregate.
//
// An option is routinely total-feasible and NOT cashflow-feasible: over three years
// owning may cost less than renting, and still be impossible because the money is
// needed in month one. That case is the one every amortised figure hides.
export function budgetPlan({ options, capitalNow = 0, monthlyBudget = 0, horizonMonths = 36 }) {
  const T = Math.max(1, Math.round(horizonMonths))
  const C = Math.max(0, capitalNow)
  const M = Math.max(0, monthlyBudget)
  const totalBudget = C + M * T

  const assessed = options.map((o) => {
    const upfront = Math.max(0, o.upfront || 0)
    const monthly = Math.max(0, o.monthly || 0)
    const totalOverHorizon = upfront + monthly * T

    const capitalShort = Math.max(0, upfront - C)
    const runRateShort = Math.max(0, monthly - M)
    const cashflowFeasible = capitalShort === 0 && runRateShort === 0
    const totalFeasible = totalOverHorizon <= totalBudget

    // Why it is out, in the order a reader can act on. Capital first: a run-rate
    // problem can sometimes be solved by serving less, a capital wall cannot.
    const blockedBy = cashflowFeasible ? null
      : capitalShort > 0 && runRateShort > 0 ? 'both'
        : capitalShort > 0 ? 'capital' : 'run-rate'

    return {
      ...o,
      upfront,
      monthly,
      totalOverHorizon,
      cashflowFeasible,
      totalFeasible,
      blockedBy,
      capitalShort,
      runRateShort,
      // Spare run-rate, which is what a team actually feels month to month.
      headroomMonthly: M - monthly,
      // What this option can serve for the money, which is NOT symmetric:
      // pay-per-token scales with spend, a fleet is a step function that costs the
      // same whether you saturate it or not.
      servesPerDay: o.meteredPer1M > 0
        ? (M / o.meteredPer1M) * 1e6 / 30
        : (o.ceilingPerDay ?? null)
    }
  })

  const affordable = assessed.filter((o) => o.cashflowFeasible)
  // Cheapest across the horizon among those actually reachable. Ranking on monthly
  // alone would prefer a cheap run-rate that never repays its capex.
  const best = affordable.length
    ? affordable.reduce((a, b) => (b.totalOverHorizon < a.totalOverHorizon ? b : a))
    : null

  // An option that is cheaper overall and cannot be paid for. Naming these is most
  // of the value: it turns "self-host wins" into "self-host wins and you cannot
  // afford it yet, and here is the number you would need."
  const outOfReach = assessed
    .filter((o) => !o.cashflowFeasible && o.totalFeasible)
    .sort((a, b) => a.totalOverHorizon - b.totalOverHorizon)

  return {
    horizonMonths: T,
    capitalNow: C,
    monthlyBudget: M,
    totalBudget,
    options: assessed.sort((a, b) => a.totalOverHorizon - b.totalOverHorizon),
    affordable,
    best,
    outOfReach,
    crossovers: crossovers(assessed, T),
    nothingFits: affordable.length === 0
  }
}

// Where cumulative spend on one option overtakes another, month by month.
//
// This is the number a flat monthly comparison cannot show. Owning is capex-heavy
// then cheap; renting and pay-per-token are flat. Which is cheapest therefore
// depends entirely on how long you hold the question open — and a team planning six
// months and a team planning three years should not get the same answer.
export function crossovers(options, horizonMonths) {
  const out = []
  for (const a of options) {
    for (const b of options) {
      if (a.id === b.id) continue
      // Only interesting where a costs more upfront and less per month: that is the
      // shape that crosses. Anything else never overtakes and is not reported.
      if (!(a.upfront > b.upfront && a.monthly < b.monthly)) continue
      const month = (a.upfront - b.upfront) / (b.monthly - a.monthly)
      if (!Number.isFinite(month) || month <= 0) continue
      out.push({
        cheaper: a.id,
        than: b.id,
        atMonth: Math.ceil(month),
        withinHorizon: month <= horizonMonths
      })
    }
  }
  return out.sort((x, y) => x.atMonth - y.atMonth)
}

// Cumulative spend per option, for plotting and for the exported summary.
export function cumulative(options, horizonMonths) {
  const T = Math.max(1, Math.round(horizonMonths))
  return options.map((o) => ({
    id: o.id,
    label: o.label,
    points: Array.from({ length: T + 1 }, (_, m) => ({
      month: m,
      total: (o.upfront || 0) + (o.monthly || 0) * m
    }))
  }))
}

// One sentence a founder can act on, which is the actual deliverable. A table of
// numbers is what they already could not interpret.
export function budgetVerdict(plan, fmt = (n) => `$${Math.round(n).toLocaleString('en-US')}`) {
  const { best, outOfReach, nothingFits, monthlyBudget, capitalNow, horizonMonths } = plan
  if (nothingFits) {
    const closest = plan.options[0]
    const why = closest.blockedBy === 'capital'
      ? `${fmt(closest.capitalShort)} more capital`
      : closest.blockedBy === 'run-rate'
        ? `${fmt(closest.runRateShort)} more a month`
        : `${fmt(closest.capitalShort)} more capital and ${fmt(closest.runRateShort)} more a month`
    return `Nothing fits this budget. The closest is ${closest.label}, which needs ${why}. ` +
      `Serving less, or a smaller model, moves this more than any hardware choice.`
  }

  const parts = [
    `${best.label} is the best fit: ${fmt(best.upfront)} up front and ${fmt(best.monthly)} a month, ` +
    `${fmt(best.totalOverHorizon)} over ${horizonMonths} months.`
  ]

  if (best.headroomMonthly > 0) {
    parts.push(`That leaves ${fmt(best.headroomMonthly)} a month spare.`)
  }

  const blocked = outOfReach[0]
  if (blocked && blocked.totalOverHorizon < best.totalOverHorizon) {
    const gap = fmt(best.totalOverHorizon - blocked.totalOverHorizon)
    const need = blocked.blockedBy === 'capital'
      ? `${fmt(blocked.capitalShort)} of capital you do not have`
      : blocked.blockedBy === 'run-rate'
        ? `${fmt(blocked.runRateShort)} more a month than you have`
        : `more capital and a higher run-rate than you have`
    // The sentence the amortised figure was hiding.
    parts.push(
      `${blocked.label} would be ${gap} cheaper over the same period, but it needs ${need}. ` +
      `That is a financing question, not a technical one.`
    )
  }

  const cross = plan.crossovers.find((c) => c.withinHorizon)
  if (cross) {
    const a = plan.options.find((o) => o.id === cross.cheaper)
    const b = plan.options.find((o) => o.id === cross.than)
    parts.push(`${a.label} overtakes ${b.label} on cost at month ${cross.atMonth}; before that it does not.`)
  }

  if (capitalNow === 0) {
    parts.push('With no capital, owning hardware is not on the table whatever the monthly figure says.')
  }

  return parts.join(' ')
}
