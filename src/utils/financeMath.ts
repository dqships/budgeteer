import {
  BalancePeriod,
  CashFlowEvent,
  CashFlowHorizon,
  CashFlowResult,
  ExpenseItem,
  FinanceState,
  IncomeSource,
  PeriodSummary,
  SavingsGoal,
} from '../types/finance';

const PERIOD_DIVISOR_FROM_ANNUAL: Record<BalancePeriod, number> = {
  weekly: 52,
  biweekly: 26,
  monthly: 12,
  quarterly: 4,
  annually: 1,
};

export const PERIOD_LABELS: Record<BalancePeriod, string> = {
  weekly: 'Weekly',
  biweekly: 'Biweekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annually: 'Annually',
};

export const HORIZON_LABELS: Record<CashFlowHorizon, string> = {
  this_month: 'This Month',
  next_30: 'Next 30 Days',
  next_60: 'Next 60 Days',
  next_90: 'Next 90 Days',
};

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(value: number, options?: { signed?: boolean; decimals?: number }): string {
  const signed = options?.signed ?? false;
  const decimals = options?.decimals ?? (Math.abs(value % 1) < 0.005 ? 0 : 2);
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  if (value < -0.004) {
    return `-$${formatted}`;
  }
  if (signed && value > 0.004) {
    return `+$${formatted}`;
  }
  return `$${formatted}`;
}

export function getIncomePaychecksPerYear(income: IncomeSource): number {
  switch (income.frequency) {
    case 'hourly': {
      const cadence = income.hourlyPayCadence ?? 'biweekly';
      return cadence === 'weekly' ? 52 : cadence === 'biweekly' ? 26 : 12;
    }
    case 'daily':
      return Math.min(7, Math.max(1, income.daysPerWeek ?? 5)) * 52;
    case 'weekly':
      return 52;
    case 'biweekly':
      return 26;
    case 'monthly':
      return 12;
    case 'custom': {
      if (income.customMode === 'monthDays') {
        return Math.max(1, income.customMonthDays?.length ?? 1) * 12;
      }
      return 365 / Math.max(1, income.customIntervalDays ?? 30);
    }
    default:
      return 12;
  }
}

export function getIncomePaycheckGross(income: IncomeSource): number {
  if (income.frequency === 'hourly') {
    const rate = Math.max(0, income.hourlyRate ?? 0);
    const hours = Math.max(0, income.hoursPerWeek ?? 0);
    const cadence = income.hourlyPayCadence ?? 'biweekly';
    if (cadence === 'weekly') return roundCurrency(rate * hours);
    if (cadence === 'biweekly') return roundCurrency(rate * hours * 2);
    return roundCurrency((rate * hours * 52) / 12);
  }
  return roundCurrency(Math.max(0, income.amount));
}

export function getIncomePaycheckTax(income: IncomeSource): number {
  const gross = getIncomePaycheckGross(income);
  const tax = Math.max(0, income.taxPerPaycheck ?? 0);
  return roundCurrency(Math.min(gross, tax));
}

export function getIncomePaycheckAmount(income: IncomeSource): number {
  return roundCurrency(Math.max(0, getIncomePaycheckGross(income) - getIncomePaycheckTax(income)));
}

export function getAnnualGrossIncomeAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  return getIncomePaycheckGross(income) * getIncomePaychecksPerYear(income);
}

export function getAnnualTaxAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  return getIncomePaycheckTax(income) * getIncomePaychecksPerYear(income);
}

export function getAnnualIncomeAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  return Math.max(0, getAnnualGrossIncomeAmount(income) - getAnnualTaxAmount(income));
}

export function getPeriodGrossIncomeAmount(income: IncomeSource, period: BalancePeriod): number {
  return roundCurrency(getAnnualGrossIncomeAmount(income) / PERIOD_DIVISOR_FROM_ANNUAL[period]);
}

export function getPeriodTaxAmount(income: IncomeSource, period: BalancePeriod): number {
  return roundCurrency(getAnnualTaxAmount(income) / PERIOD_DIVISOR_FROM_ANNUAL[period]);
}

export function getPeriodIncomeAmount(income: IncomeSource, period: BalancePeriod): number {
  return roundCurrency(getAnnualIncomeAmount(income) / PERIOD_DIVISOR_FROM_ANNUAL[period]);
}

export function getAnnualExpenseAmount(expense: ExpenseItem): number {
  if (!expense.isActive) return 0;
  const amt = Math.max(0, expense.amount);
  switch (expense.frequency) {
    case 'weekly':
      return amt * 52;
    case 'biweekly':
      return amt * 26;
    case 'monthly':
      return amt * 12;
    case 'annually':
      return amt;
    case 'custom': {
      const interval = Math.max(1, expense.customIntervalDays ?? 30);
      return amt * (365 / interval);
    }
    default:
      return 0;
  }
}

export function getPeriodExpenseAmount(expense: ExpenseItem, period: BalancePeriod): number {
  return roundCurrency(getAnnualExpenseAmount(expense) / PERIOD_DIVISOR_FROM_ANNUAL[period]);
}

export function getAnnualPaycheckCount(incomes: IncomeSource[]): number {
  let count = 0;
  for (const inc of incomes) {
    if (!inc.isActive) continue;
    count += getIncomePaychecksPerYear(inc);
  }
  return count;
}

export function getAnnualSavingsAmount(
  goal: SavingsGoal,
  totalAnnualNetIncome: number,
  annualPaycheckCount: number
): number {
  if (!goal.isActive || !goal.autoEnabled) return 0;
  if (goal.contributionMethod === 'percentage') {
    const pct = Math.min(100, Math.max(0, goal.percentageValue)) / 100;
    return totalAnnualNetIncome * pct;
  }
  const fixed = Math.max(0, goal.fixedAmount);
  switch (goal.fixedCadence) {
    case 'per_paycheck':
      return fixed * Math.max(0, annualPaycheckCount);
    case 'weekly':
      return fixed * 52;
    case 'biweekly':
      return fixed * 26;
    case 'monthly':
      return fixed * 12;
    default:
      return fixed * 12;
  }
}

export function getPeriodSavingsAmount(
  goal: SavingsGoal,
  totalAnnualNetIncome: number,
  annualPaycheckCount: number,
  period: BalancePeriod
): number {
  const annual = getAnnualSavingsAmount(goal, totalAnnualNetIncome, annualPaycheckCount);
  return roundCurrency(annual / PERIOD_DIVISOR_FROM_ANNUAL[period]);
}

export function calculatePeriodSummary(state: FinanceState): PeriodSummary {
  const period = state.selectedPeriod;
  const totalAnnualNetIncome = state.incomes.reduce(
    (sum, inc) => sum + getAnnualIncomeAmount(inc),
    0
  );
  const annualPaychecks = getAnnualPaycheckCount(state.incomes);

  const totalGrossIncome = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getPeriodGrossIncomeAmount(inc, period), 0)
  );
  const totalTaxes = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getPeriodTaxAmount(inc, period), 0)
  );
  const totalIncome = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getPeriodIncomeAmount(inc, period), 0)
  );

  const fixedExpenses = roundCurrency(
    state.expenses
      .filter((e) => e.kind === 'fixed')
      .reduce((sum, exp) => sum + getPeriodExpenseAmount(exp, period), 0)
  );

  const variableExpenses = roundCurrency(
    state.expenses
      .filter((e) => e.kind === 'variable')
      .reduce((sum, exp) => sum + getPeriodExpenseAmount(exp, period), 0)
  );

  const totalExpenses = roundCurrency(fixedExpenses + variableExpenses);

  const savingsBreakdown = state.savingsGoals
    .filter((g) => g.isActive && g.autoEnabled)
    .map((g) => ({
      goalId: g.id,
      name: g.name,
      periodAmount: getPeriodSavingsAmount(g, totalAnnualNetIncome, annualPaychecks, period),
    }));

  const totalSavings = roundCurrency(
    savingsBreakdown.reduce((sum, item) => sum + item.periodAmount, 0)
  );

  const overallBalance = roundCurrency(totalIncome - totalExpenses - totalSavings);

  return {
    period,
    totalGrossIncome,
    totalTaxes,
    totalIncome,
    totalExpenses,
    fixedExpenses,
    variableExpenses,
    totalSavings,
    overallBalance,
    savingsBreakdown,
  };
}

// Date Helpers (local timezone safe YYYY-MM-DD)
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso?: string): Date {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function formatShortDate(iso: string): string {
  const d = parseISODate(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function getMonthDayOccurrences(
  startDate: Date,
  endDate: Date,
  monthDays: number[]
): string[] {
  const results: string[] = [];
  const uniqueDays = Array.from(
    new Set(monthDays.map((d) => Math.min(31, Math.max(1, Math.round(d)))))
  ).sort((a, b) => a - b);
  let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
  const endMonth = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

  while (cursor <= endMonth) {
    const yr = cursor.getFullYear();
    const mo = cursor.getMonth();
    const maxD = daysInMonth(yr, mo);
    for (const day of uniqueDays) {
      const clampedDay = Math.min(day, maxD);
      const dt = new Date(yr, mo, clampedDay);
      if (dt >= startDate && dt <= endDate) {
        results.push(toISODate(dt));
      }
    }
    cursor = new Date(yr, mo + 1, 1);
  }
  return Array.from(new Set(results)).sort();
}

function getIntervalOccurrences(
  startDate: Date,
  endDate: Date,
  intervalDays: number,
  anchorIso?: string,
  targetDayOfWeek?: number
): string[] {
  const results: string[] = [];
  const step = Math.max(1, Math.round(intervalDays));
  let anchor = parseISODate(anchorIso);

  if (!anchorIso && typeof targetDayOfWeek === 'number') {
    const diff = (targetDayOfWeek - anchor.getDay() + 7) % 7;
    anchor = addDays(anchor, diff);
  }

  const diffDays = Math.floor((startDate.getTime() - anchor.getTime()) / (1000 * 60 * 60 * 24));
  let current = anchor;
  if (diffDays > 0) {
    const jumps = Math.floor(diffDays / step);
    current = addDays(anchor, jumps * step);
    while (current < startDate) {
      current = addDays(current, step);
    }
  } else if (diffDays < 0) {
    const jumps = Math.ceil(Math.abs(diffDays) / step);
    current = addDays(anchor, -jumps * step);
    while (current < startDate) {
      current = addDays(current, step);
    }
  }

  while (current <= endDate) {
    if (current >= startDate) {
      results.push(toISODate(current));
    }
    current = addDays(current, step);
  }
  return results;
}

function getIncomeOccurrences(
  income: IncomeSource,
  startDate: Date,
  endDate: Date
): { date: string; amount: number; gross: number; tax: number }[] {
  if (!income.isActive) return [];

  const gross = getIncomePaycheckGross(income);
  const tax = getIncomePaycheckTax(income);
  const net = getIncomePaycheckAmount(income);

  if (income.frequency === 'hourly') {
    const cadence = income.hourlyPayCadence ?? 'biweekly';
    let dates: string[] = [];
    if (cadence === 'weekly') {
      dates = getIntervalOccurrences(startDate, endDate, 7, income.anchorDate, income.dayOfWeek ?? 5);
    } else if (cadence === 'biweekly') {
      dates = getIntervalOccurrences(startDate, endDate, 14, income.anchorDate, income.dayOfWeek ?? 5);
    } else {
      dates = getMonthDayOccurrences(startDate, endDate, [income.dayOfMonth ?? 1]);
    }
    return dates.map((date) => ({ date, amount: net, gross, tax }));
  }

  if (income.frequency === 'daily') {
    const daysPerWeek = Math.min(7, Math.max(1, income.daysPerWeek ?? 5));
    const results: { date: string; amount: number; gross: number; tax: number }[] = [];
    let cur = new Date(startDate.getTime());
    while (cur <= endDate) {
      const dow = cur.getDay();
      const include =
        daysPerWeek === 7 ||
        (daysPerWeek === 6 && dow !== 0) ||
        (daysPerWeek <= 5 && dow >= 1 && dow <= daysPerWeek);
      if (include) {
        results.push({ date: toISODate(cur), amount: net, gross, tax });
      }
      cur = addDays(cur, 1);
    }
    return results;
  }

  if (income.frequency === 'weekly') {
    return getIntervalOccurrences(startDate, endDate, 7, income.anchorDate, income.dayOfWeek ?? 5).map(
      (date) => ({ date, amount: net, gross, tax })
    );
  }

  if (income.frequency === 'biweekly') {
    return getIntervalOccurrences(startDate, endDate, 14, income.anchorDate, income.dayOfWeek ?? 5).map(
      (date) => ({ date, amount: net, gross, tax })
    );
  }

  if (income.frequency === 'monthly') {
    return getMonthDayOccurrences(startDate, endDate, [income.dayOfMonth ?? 1]).map((date) => ({
      date,
      amount: net,
      gross,
      tax,
    }));
  }

  if (income.customMode === 'monthDays') {
    const days = income.customMonthDays && income.customMonthDays.length > 0 ? income.customMonthDays : [1, 15];
    return getMonthDayOccurrences(startDate, endDate, days).map((date) => ({
      date,
      amount: net,
      gross,
      tax,
    }));
  }

  return getIntervalOccurrences(
    startDate,
    endDate,
    income.customIntervalDays ?? 30,
    income.anchorDate
  ).map((date) => ({ date, amount: net, gross, tax }));
}

function getExpenseOccurrences(
  expense: ExpenseItem,
  startDate: Date,
  endDate: Date
): { date: string; amount: number }[] {
  if (!expense.isActive) return [];
  const amt = roundCurrency(Math.max(0, expense.amount));

  if (expense.frequency === 'weekly') {
    return getIntervalOccurrences(startDate, endDate, 7, expense.anchorDate, expense.dayOfWeek ?? 1).map(
      (date) => ({ date, amount: amt })
    );
  }
  if (expense.frequency === 'biweekly') {
    return getIntervalOccurrences(startDate, endDate, 14, expense.anchorDate, expense.dayOfWeek ?? 1).map(
      (date) => ({ date, amount: amt })
    );
  }
  if (expense.frequency === 'monthly') {
    return getMonthDayOccurrences(startDate, endDate, [expense.dayOfMonth ?? 1]).map((date) => ({
      date,
      amount: amt,
    }));
  }
  if (expense.frequency === 'annually') {
    const results: { date: string; amount: number }[] = [];
    const targetMonth = Math.min(12, Math.max(1, expense.monthOfYear ?? 1)) - 1;
    const targetDay = Math.min(31, Math.max(1, expense.dayOfMonth ?? 1));
    for (let yr = startDate.getFullYear(); yr <= endDate.getFullYear(); yr++) {
      const clampedDay = Math.min(targetDay, daysInMonth(yr, targetMonth));
      const dt = new Date(yr, targetMonth, clampedDay);
      if (dt >= startDate && dt <= endDate) {
        results.push({ date: toISODate(dt), amount: amt });
      }
    }
    return results;
  }

  return getIntervalOccurrences(
    startDate,
    endDate,
    expense.customIntervalDays ?? 30,
    expense.anchorDate
  ).map((date) => ({ date, amount: amt }));
}

export function getHorizonRange(horizon: CashFlowHorizon): { startDate: Date; endDate: Date } {
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  if (horizon === 'this_month') {
    const startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDate, endDate };
  }

  const daysMap: Record<Exclude<CashFlowHorizon, 'this_month'>, number> = {
    next_30: 29,
    next_60: 59,
    next_90: 89,
  };
  return {
    startDate: now,
    endDate: addDays(now, daysMap[horizon]),
  };
}

export function calculateCashFlow(state: FinanceState): CashFlowResult {
  const { startDate, endDate } = getHorizonRange(state.cashFlowHorizon);
  const rawEvents: Omit<CashFlowEvent, 'runningBalance' | 'isNegativeBalance'>[] = [];

  // 1. Income events (net take-home after tax)
  const incomeEventsInRange: { date: string; amount: number; sourceName: string }[] = [];
  for (const inc of state.incomes) {
    const occurrences = getIncomeOccurrences(inc, startDate, endDate);
    for (const occ of occurrences) {
      if (occ.amount <= 0) continue;
      incomeEventsInRange.push({ date: occ.date, amount: occ.amount, sourceName: inc.name });
      const taxNote =
        occ.tax > 0
          ? `Net pay (${formatCurrency(occ.gross)} − ${formatCurrency(occ.tax)} tax)`
          : inc.frequency === 'hourly'
          ? 'Hourly paycheck'
          : 'Income';
      rawEvents.push({
        id: `cf-inc-${inc.id}-${occ.date}-${rawEvents.length}`,
        date: occ.date,
        description: inc.name,
        subtitle: taxNote,
        type: 'income',
        amount: roundCurrency(occ.amount),
        sourceId: inc.id,
      });
    }
  }

  // 2. Expense events
  for (const exp of state.expenses) {
    const occurrences = getExpenseOccurrences(exp, startDate, endDate);
    for (const occ of occurrences) {
      if (occ.amount <= 0) continue;
      rawEvents.push({
        id: `cf-exp-${exp.id}-${occ.date}-${rawEvents.length}`,
        date: occ.date,
        description: exp.name,
        subtitle: exp.kind === 'fixed' ? 'Fixed bill' : 'Variable expense',
        type: 'expense',
        amount: -roundCurrency(occ.amount),
        sourceId: exp.id,
      });
    }
  }

  // 3. Automated savings contributions (only goals with autoEnabled === true)
  for (const goal of state.savingsGoals) {
    if (!goal.isActive || !goal.autoEnabled) continue;

    if (goal.contributionMethod === 'percentage') {
      const pct = Math.min(100, Math.max(0, goal.percentageValue)) / 100;
      if (pct > 0) {
        for (const incEv of incomeEventsInRange) {
          const amt = roundCurrency(incEv.amount * pct);
          if (amt <= 0) continue;
          rawEvents.push({
            id: `cf-sav-${goal.id}-${incEv.date}-${rawEvents.length}`,
            date: incEv.date,
            description: `${goal.name} (${goal.percentageValue}%)`,
            subtitle: `Auto from ${incEv.sourceName}`,
            type: 'savings',
            amount: -amt,
            sourceId: goal.id,
          });
        }
      }
    } else {
      const amt = roundCurrency(Math.max(0, goal.fixedAmount));
      if (amt <= 0) continue;
      if (goal.fixedCadence === 'per_paycheck') {
        for (const incEv of incomeEventsInRange) {
          rawEvents.push({
            id: `cf-sav-${goal.id}-${incEv.date}-${rawEvents.length}`,
            date: incEv.date,
            description: `${goal.name} (Savings)`,
            subtitle: 'Auto per paycheck',
            type: 'savings',
            amount: -amt,
            sourceId: goal.id,
          });
        }
      } else {
        let dates: string[] = [];
        if (goal.fixedCadence === 'weekly') {
          dates = getIntervalOccurrences(startDate, endDate, 7, undefined, 5);
        } else if (goal.fixedCadence === 'biweekly') {
          dates = getIntervalOccurrences(startDate, endDate, 14, undefined, 5);
        } else {
          dates = getMonthDayOccurrences(startDate, endDate, [goal.transferDayOfMonth || 25]);
        }
        for (const date of dates) {
          rawEvents.push({
            id: `cf-sav-${goal.id}-${date}-${rawEvents.length}`,
            date,
            description: `${goal.name} (Savings)`,
            subtitle: `Auto ${goal.fixedCadence}`,
            type: 'savings',
            amount: -amt,
            sourceId: goal.id,
          });
        }
      }
    }
  }

  const typePriority: Record<CashFlowEvent['type'], number> = {
    income: 0,
    expense: 1,
    savings: 2,
  };

  rawEvents.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return typePriority[a.type] - typePriority[b.type];
  });

  let running = roundCurrency(state.startingBalance);
  let lowestBalance = running;
  let lowestBalanceDate: string | null = running < 0 ? toISODate(startDate) : null;
  let shortageEventCount = 0;

  const events: CashFlowEvent[] = rawEvents.map((ev) => {
    running = roundCurrency(running + ev.amount);
    const isNegative = running < -0.004;
    if (isNegative) {
      shortageEventCount += 1;
    }
    if (running < lowestBalance) {
      lowestBalance = running;
      lowestBalanceDate = ev.date;
    }
    return {
      ...ev,
      runningBalance: running,
      isNegativeBalance: isNegative,
    };
  });

  return {
    startDate: toISODate(startDate),
    endDate: toISODate(endDate),
    startingBalance: roundCurrency(state.startingBalance),
    endingBalance: running,
    lowestBalance,
    lowestBalanceDate,
    shortageEventCount,
    events,
  };
}
