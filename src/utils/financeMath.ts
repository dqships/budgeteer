import {
  AssetAccount,
  BalancePeriod,
  BonusItem,
  CashFlowHorizon,
  DebtAccount,
  DerivedSavingsExpenseItem,
  DerivedYieldEntry,
  ExpenseItem,
  FinanceState,
  HistoryEntry,
  IncomeSource,
  LiveAssetSnapshot,
  LiveDebtSnapshot,
  NetWorthSummary,
  PaycheckBreakdown,
  PaycheckTaxConfig,
  PeriodSummary,
} from '../types/finance';
import {
  calculateBonusNetAmount,
  calculatePaycheckBreakdown,
  getDeductionPerPaycheckAmount,
} from './taxEngine';

export const PERIOD_DIVISOR_FROM_ANNUAL: Record<BalancePeriod, number> = {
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

export const COMPOUNDING_PERIODS_PER_YEAR: Record<
  'daily' | 'monthly' | 'quarterly' | 'annually',
  number
> = {
  daily: 365,
  monthly: 12,
  quarterly: 4,
  annually: 1,
};

export const PAYOUT_PERIODS_PER_YEAR: Record<'monthly' | 'quarterly' | 'annually', number> = {
  monthly: 12,
  quarterly: 4,
  annually: 1,
};

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(
  value: number,
  options?: { signed?: boolean; decimals?: number }
): string {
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

export function getEffectiveTaxConfig(income: IncomeSource): PaycheckTaxConfig | undefined {
  if (income.taxConfig) return income.taxConfig;
  if (income.taxState || (income.taxPerPaycheck && income.taxPerPaycheck > 0)) {
    const legacyTax = Math.max(0, income.taxPerPaycheck ?? 0);
    return {
      enabled: legacyTax > 0 || Boolean(income.taxState),
      taxYear: 2026,
      stateCode: income.taxState ?? '',
      filingStatus: 'single',
      overrides:
        legacyTax > 0
          ? {
              federal: legacyTax,
              socialSecurity: 0,
              medicare: 0,
              state: 0,
              statePayroll: 0,
              local: 0,
            }
          : undefined,
    };
  }
  return undefined;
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

export function getIncomePaycheckBreakdown(
  income: IncomeSource,
  asOfDateIso?: string
): PaycheckBreakdown {
  const grossPaycheck = getIncomePaycheckGross(income);
  const paychecksPerYear = getIncomePaychecksPerYear(income);
  return calculatePaycheckBreakdown({
    grossPaycheck,
    paychecksPerYear,
    taxConfig: getEffectiveTaxConfig(income),
    deductions: income.deductions,
    asOfDateIso,
  });
}

export function getIncomePaycheckTax(income: IncomeSource, asOfDateIso?: string): number {
  return getIncomePaycheckBreakdown(income, asOfDateIso).taxes.total;
}

export function getIncomePaycheckDeductionsTotal(
  income: IncomeSource,
  asOfDateIso?: string
): number {
  const gross = getIncomePaycheckGross(income);
  const paychecksPerYear = getIncomePaychecksPerYear(income);
  return roundCurrency(
    (income.deductions ?? []).reduce(
      (sum, d) => sum + getDeductionPerPaycheckAmount(d, gross, paychecksPerYear, asOfDateIso),
      0
    )
  );
}

export function getIncomePaycheckAmount(income: IncomeSource, asOfDateIso?: string): number {
  return getIncomePaycheckBreakdown(income, asOfDateIso).finalNetPay;
}

export function getBonusOccurrencesPerYear(bonus: BonusItem): number {
  if (!bonus.isActive || bonus.kind !== 'recurring') return 0;
  switch (bonus.recurringFrequency) {
    case 'monthly':
      return 12;
    case 'quarterly':
      return 4;
    case 'annually':
    default:
      return 1;
  }
}

export function getIncomeRecurringBonusTotals(income: IncomeSource): {
  annualGross: number;
  annualTax: number;
  annualNet: number;
} {
  if (!income.isActive || !income.bonuses || income.bonuses.length === 0) {
    return { annualGross: 0, annualTax: 0, annualNet: 0 };
  }
  const annualBaseWages = getIncomePaycheckGross(income) * getIncomePaychecksPerYear(income);
  const taxConfig = getEffectiveTaxConfig(income);
  let annualGross = 0;
  let annualTax = 0;
  let annualNet = 0;

  for (const bonus of income.bonuses) {
    // CRITICAL: Never assume a one_time bonus repeats in recurring period calculations
    if (!bonus.isActive || bonus.kind !== 'recurring') continue;
    const freqCount = getBonusOccurrencesPerYear(bonus);
    const calc = calculateBonusNetAmount({ bonus, annualBaseWages, taxConfig });
    annualGross += calc.gross * freqCount;
    annualTax += calc.tax * freqCount;
    annualNet += calc.net * freqCount;
  }
  return {
    annualGross: roundCurrency(annualGross),
    annualTax: roundCurrency(annualTax),
    annualNet: roundCurrency(annualNet),
  };
}

export function getAnnualGrossIncomeAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  const base = getIncomePaycheckGross(income) * getIncomePaychecksPerYear(income);
  const bonus = getIncomeRecurringBonusTotals(income).annualGross;
  return base + bonus;
}

export function getAnnualTaxAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  const base = getIncomePaycheckTax(income) * getIncomePaychecksPerYear(income);
  const bonus = getIncomeRecurringBonusTotals(income).annualTax;
  return base + bonus;
}

export function getAnnualDeductionsAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  return getIncomePaycheckDeductionsTotal(income) * getIncomePaychecksPerYear(income);
}

export function getAnnualPaycheckNetOnly(income: IncomeSource): number {
  if (!income.isActive) return 0;
  return getIncomePaycheckAmount(income) * getIncomePaychecksPerYear(income);
}

export function getAnnualIncomeAmount(income: IncomeSource): number {
  if (!income.isActive) return 0;
  return getAnnualPaycheckNetOnly(income) + getIncomeRecurringBonusTotals(income).annualNet;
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

/**
 * Computes annual & per-payout yield for an AssetAccount, cleanly distinguishing APY vs APR
 * and compounding frequency, without ever mutating the asset's recorded balance.
 */
export function calculateAssetYieldMetrics(
  asset: AssetAccount,
  selectedPeriod: BalancePeriod = 'monthly',
  balanceOverride?: number
): {
  effectiveApyPercent: number;
  payoutPeriodicRate: number;
  perPayoutAmount: number;
  annualYieldAmount: number;
  periodYieldAmount: number;
} {
  const effectiveBalance = balanceOverride ?? asset.balance;
  const yc = asset.yieldConfig;
  if (!asset.isActive || !yc?.enabled || !(yc.annualRatePercent > 0) || !(effectiveBalance > 0)) {
    return {
      effectiveApyPercent: 0,
      payoutPeriodicRate: 0,
      perPayoutAmount: 0,
      annualYieldAmount: 0,
      periodYieldAmount: 0,
    };
  }

  const r = Math.max(0, yc.annualRatePercent) / 100;
  const n = COMPOUNDING_PERIODS_PER_YEAR[yc.compounding] ?? 12;
  const m = PAYOUT_PERIODS_PER_YEAR[yc.payoutFrequency] ?? 12;

  const effectiveApy = yc.rateType === 'apy' ? r : Math.pow(1 + r / n, n) - 1;
  const payoutPeriodicRate = Math.pow(1 + effectiveApy, 1 / m) - 1;
  const perPayoutAmount = roundCurrency(effectiveBalance * payoutPeriodicRate);

  const annualYieldAmount =
    yc.payoutMode === 'stays_in_account'
      ? roundCurrency(effectiveBalance * effectiveApy)
      : roundCurrency(perPayoutAmount * m);

  const periodYieldAmount = roundCurrency(
    annualYieldAmount / PERIOD_DIVISOR_FROM_ANNUAL[selectedPeriod]
  );

  return {
    effectiveApyPercent: roundCurrency(effectiveApy * 10000) / 100, // 2-decimal % e.g. 5.12
    payoutPeriodicRate,
    perPayoutAmount,
    annualYieldAmount,
    periodYieldAmount,
  };
}

export function deriveYieldEntries(
  assets: AssetAccount[],
  selectedPeriod: BalancePeriod,
  assetSnapshots?: Record<string, LiveAssetSnapshot>
): DerivedYieldEntry[] {
  const entries: DerivedYieldEntry[] = [];
  for (const asset of assets) {
    if (!asset.isActive || !asset.yieldConfig?.enabled) continue;
    const liveBal = assetSnapshots?.[asset.id]?.liveBalance ?? asset.balance;
    const metrics = calculateAssetYieldMetrics(asset, selectedPeriod, liveBal);
    if (metrics.annualYieldAmount <= 0 && liveBal <= 0) continue;
    entries.push({
      id: `yield-${asset.id}`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      payoutMode: asset.yieldConfig.payoutMode,
      effectiveApyPercent: metrics.effectiveApyPercent,
      annualYieldAmount: metrics.annualYieldAmount,
      periodYieldAmount: metrics.periodYieldAmount,
      payoutFrequency: asset.yieldConfig.payoutFrequency,
      payoutDayOfMonth: Math.min(31, Math.max(1, asset.yieldConfig.payoutDayOfMonth ?? 28)),
    });
  }
  return entries;
}

export function getAnnualTakeHomeAssetTransferAmount(
  asset: AssetAccount,
  totalAnnualPaycheckNet: number,
  annualPaycheckCount: number
): number {
  if (!asset.isActive || !asset.autoContributionEnabled) return 0;
  if (asset.contributionMethod === 'percentage') {
    const pct = Math.min(100, Math.max(0, asset.percentageValue)) / 100;
    return totalAnnualPaycheckNet * pct;
  }
  const fixed = Math.max(0, asset.fixedAmount);
  switch (asset.fixedCadence) {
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

export function getPeriodTakeHomeAssetTransferAmount(
  asset: AssetAccount,
  totalAnnualPaycheckNet: number,
  annualPaycheckCount: number,
  period: BalancePeriod
): number {
  const annual = getAnnualTakeHomeAssetTransferAmount(
    asset,
    totalAnnualPaycheckNet,
    annualPaycheckCount
  );
  return roundCurrency(annual / PERIOD_DIVISOR_FROM_ANNUAL[period]);
}

export function getAssetLinkedPayrollStats(
  assetId: string,
  incomes: IncomeSource[],
  period: BalancePeriod
): {
  periodEmployeePayroll: number;
  periodEmployerMatch: number;
  linkedSourceNames: string[];
} {
  let annualEmployee = 0;
  let annualMatch = 0;
  const linkedSourceNames: string[] = [];

  for (const inc of incomes) {
    if (!inc.isActive) continue;
    const paychecksPerYear = getIncomePaychecksPerYear(inc);
    const breakdown = getIncomePaycheckBreakdown(inc);
    let matchedThisIncome = false;

    for (const credit of breakdown.payrollAssetCredits) {
      if (credit.assetId === assetId) {
        annualEmployee += credit.amount * paychecksPerYear;
        matchedThisIncome = true;
      }
    }
    for (const match of breakdown.employerMatchCredits) {
      if (match.assetId === assetId) {
        annualMatch += match.amount * paychecksPerYear;
        matchedThisIncome = true;
      }
    }
    if (matchedThisIncome) {
      linkedSourceNames.push(inc.name);
    }
  }

  const divisor = PERIOD_DIVISOR_FROM_ANNUAL[period];
  return {
    periodEmployeePayroll: roundCurrency(annualEmployee / divisor),
    periodEmployerMatch: roundCurrency(annualMatch / divisor),
    linkedSourceNames,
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
  monthDays: number[],
  allowedMonths?: number[] // 1-12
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
    if (!allowedMonths || allowedMonths.includes(mo + 1)) {
      const maxD = daysInMonth(yr, mo);
      for (const day of uniqueDays) {
        const clampedDay = Math.min(day, maxD);
        const dt = new Date(yr, mo, clampedDay);
        if (dt >= startDate && dt <= endDate) {
          results.push(toISODate(dt));
        }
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

export function getIncomePayDates(income: IncomeSource, startDate: Date, endDate: Date): string[] {
  if (!income.isActive) return [];

  if (income.frequency === 'hourly') {
    const cadence = income.hourlyPayCadence ?? 'biweekly';
    if (cadence === 'weekly') {
      return getIntervalOccurrences(startDate, endDate, 7, income.anchorDate, income.dayOfWeek ?? 5);
    }
    if (cadence === 'biweekly') {
      return getIntervalOccurrences(startDate, endDate, 14, income.anchorDate, income.dayOfWeek ?? 5);
    }
    return getMonthDayOccurrences(startDate, endDate, [income.dayOfMonth ?? 1]);
  }

  if (income.frequency === 'daily') {
    const daysPerWeek = Math.min(7, Math.max(1, income.daysPerWeek ?? 5));
    const results: string[] = [];
    let cur = new Date(startDate.getTime());
    while (cur <= endDate) {
      const dow = cur.getDay();
      const include =
        daysPerWeek === 7 ||
        (daysPerWeek === 6 && dow !== 0) ||
        (daysPerWeek <= 5 && dow >= 1 && dow <= daysPerWeek);
      if (include) {
        results.push(toISODate(cur));
      }
      cur = addDays(cur, 1);
    }
    return results;
  }

  if (income.frequency === 'weekly') {
    return getIntervalOccurrences(startDate, endDate, 7, income.anchorDate, income.dayOfWeek ?? 5);
  }
  if (income.frequency === 'biweekly') {
    return getIntervalOccurrences(startDate, endDate, 14, income.anchorDate, income.dayOfWeek ?? 5);
  }
  if (income.frequency === 'monthly') {
    return getMonthDayOccurrences(startDate, endDate, [income.dayOfMonth ?? 1]);
  }
  if (income.customMode === 'monthDays') {
    const days =
      income.customMonthDays && income.customMonthDays.length > 0 ? income.customMonthDays : [1, 15];
    return getMonthDayOccurrences(startDate, endDate, days);
  }
  return getIntervalOccurrences(
    startDate,
    endDate,
    income.customIntervalDays ?? 30,
    income.anchorDate
  );
}

function getBonusOccurrences(bonus: BonusItem, startDate: Date, endDate: Date): string[] {
  if (!bonus.isActive || !bonus.date) return [];
  const anchor = parseISODate(bonus.date);

  if (bonus.kind === 'one_time') {
    if (anchor >= startDate && anchor <= endDate) {
      return [toISODate(anchor)];
    }
    return [];
  }

  const stepMonths =
    bonus.recurringFrequency === 'monthly' ? 1 : bonus.recurringFrequency === 'quarterly' ? 3 : 12;
  const targetDay = anchor.getDate();
  const results: string[] = [];
  let stepIdx = 0;

  while (stepIdx < 240) {
    const totalMonths = anchor.getFullYear() * 12 + anchor.getMonth() + stepIdx * stepMonths;
    const yr = Math.floor(totalMonths / 12);
    const mo = totalMonths % 12;
    const clampedDay = Math.min(targetDay, daysInMonth(yr, mo));
    const dt = new Date(yr, mo, clampedDay);
    if (dt > endDate) break;
    if (dt >= startDate && dt >= anchor) {
      results.push(toISODate(dt));
    }
    stepIdx += 1;
  }

  return results;
}

export function getExpenseOccurrences(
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

function getPaidOutYieldOccurrences(
  asset: AssetAccount,
  startDate: Date,
  endDate: Date
): string[] {
  const yc = asset.yieldConfig;
  if (!asset.isActive || !yc?.enabled || yc.payoutMode !== 'paid_out') return [];
  const day = Math.min(31, Math.max(1, yc.payoutDayOfMonth ?? 28));

  if (yc.payoutFrequency === 'monthly') {
    return getMonthDayOccurrences(startDate, endDate, [day]);
  }
  if (yc.payoutFrequency === 'quarterly') {
    return getMonthDayOccurrences(startDate, endDate, [day], [3, 6, 9, 12]);
  }
  const anchorMo = asset.balanceDate ? parseISODate(asset.balanceDate).getMonth() + 1 : 12;
  return getMonthDayOccurrences(startDate, endDate, [day], [anchorMo]);
}

function entryAppliesAfterAnchor(
  entry: HistoryEntry,
  anchorDate: string,
  anchorUpdatedAt?: string
): boolean {
  if (entry.date > anchorDate) return true;
  if (entry.date < anchorDate) return false;
  if (!anchorUpdatedAt) return true;
  return entry.createdAt > anchorUpdatedAt;
}

function compareEntriesChronological(a: HistoryEntry, b: HistoryEntry): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  return a.createdAt.localeCompare(b.createdAt);
}

/**
 * Computes principal, interest, escrow/fees breakdown for a loan payment on an active DebtAccount.
 * Automatically caps at exact remaining payoff balance (partial final payment) and flags missing APR/breakdown as estimate.
 */
export function computeLoanPaymentSplit(params: {
  debt: DebtAccount;
  currentDebtBalance: number;
  scheduledPaymentAmount: number;
  frequency: ExpenseItem['frequency'];
  escrowAmount?: number;
  insuranceAmount?: number;
  feesAmount?: number;
  principalOverride?: number;
  isMortgage?: boolean;
  breakdownProvided?: boolean;
}): {
  actualPayment: number;
  principal: number;
  interest: number;
  escrow: number;
  insurance: number;
  fees: number;
  isFinalPayoff: boolean;
  isEstimate: boolean;
} {
  const {
    debt,
    currentDebtBalance,
    scheduledPaymentAmount,
    frequency,
    escrowAmount = 0,
    insuranceAmount = 0,
    feesAmount = 0,
    principalOverride,
    isMortgage = false,
    breakdownProvided = false,
  } = params;

  const remaining = Math.max(0, roundCurrency(currentDebtBalance));
  if (remaining <= 0.004) {
    return {
      actualPayment: 0,
      principal: 0,
      interest: 0,
      escrow: 0,
      insurance: 0,
      fees: 0,
      isFinalPayoff: false,
      isEstimate: false,
    };
  }

  const escrow = Math.max(0, roundCurrency(escrowAmount));
  const insurance = Math.max(0, roundCurrency(insuranceAmount));
  const fees = Math.max(0, roundCurrency(feesAmount));
  const nonPrincipalExtras = roundCurrency(escrow + insurance + fees);

  const hasApr = typeof debt.apr === 'number' && Number.isFinite(debt.apr) && debt.apr >= 0;
  const periodsPerYear =
    frequency === 'weekly' ? 52 : frequency === 'biweekly' ? 26 : frequency === 'annually' ? 1 : 12;
  const interest = hasApr
    ? roundCurrency(remaining * ((debt.apr ?? 0) / 100 / periodsPerYear))
    : 0;

  const missingManualSplit = typeof principalOverride !== 'number';
  const isEstimate =
    missingManualSplit && (!hasApr || (isMortgage && !breakdownProvided));

  const exactPayoffTotal = roundCurrency(remaining + interest + nonPrincipalExtras);
  const fullScheduled = roundCurrency(Math.max(0, scheduledPaymentAmount));

  // Partial or exact final payment stops cleanly at $0 debt balance
  if (exactPayoffTotal <= fullScheduled + 0.004 && fullScheduled > 0) {
    return {
      actualPayment: exactPayoffTotal,
      principal: remaining,
      interest,
      escrow,
      insurance,
      fees,
      isFinalPayoff: true,
      isEstimate,
    };
  }

  let principal: number;
  if (typeof principalOverride === 'number' && Number.isFinite(principalOverride)) {
    principal = Math.min(remaining, Math.max(0, roundCurrency(principalOverride)));
  } else {
    const loanPortion = Math.max(0, roundCurrency(fullScheduled - nonPrincipalExtras));
    principal = Math.min(remaining, Math.max(0, roundCurrency(loanPortion - interest)));
  }

  return {
    actualPayment: fullScheduled,
    principal,
    interest,
    escrow,
    insurance,
    fees,
    isFinalPayoff: principal >= remaining - 0.004,
    isEstimate,
  };
}

/**
 * Computes current as-of-today balances for Cash/Checking, Assets, and Debts using each account's
 * anchor balance + balanceDate and active (non-skipped, <= asOfDateIso) History entries strictly after that anchor.
 */
export function computeNetWorthSummary(
  state: FinanceState,
  asOfDateIso: string = toISODate(new Date())
): NetWorthSummary {
  const activeEntries = (state.historyEntries ?? [])
    .filter((entry) => entry.status !== 'skipped' && entry.date <= asOfDateIso)
    .slice()
    .sort(compareEntriesChronological);

  // 1. Cash / Checking live balance
  const cashAnchor = state.cashAccount ?? {
    id: 'cash-checking',
    name: 'Cash / Checking',
    balance: state.startingBalance ?? 0,
    balanceDate: asOfDateIso,
  };
  let cashBalance = roundCurrency(cashAnchor.balance);
  for (const entry of activeEntries) {
    if (!entryAppliesAfterAnchor(entry, cashAnchor.balanceDate, cashAnchor.balanceUpdatedAt)) {
      continue;
    }
    if (entry.type === 'balance_correction' && entry.sourceId === cashAnchor.id) {
      cashBalance = roundCurrency(entry.newBalance ?? cashBalance);
    } else if (entry.cashDelta !== 0) {
      cashBalance = roundCurrency(cashBalance + entry.cashDelta);
    }
  }

  // 2. Asset live balances
  const assetSnapshots: Record<string, LiveAssetSnapshot> = {};
  let savingsInvestingOtherTotal = 0;
  let propertyAssetsTotal = 0;
  let retirementAssetsTotal = 0;

  for (const asset of state.assets) {
    let bal = roundCurrency(Math.max(0, asset.balance));
    for (const entry of activeEntries) {
      if (entry.linkedAssetId !== asset.id) continue;
      if (!entryAppliesAfterAnchor(entry, asset.balanceDate, asset.balanceUpdatedAt)) continue;
      if (entry.type === 'balance_correction') {
        bal = roundCurrency(Math.max(0, entry.newBalance ?? bal));
      } else if (entry.type === 'contribution') {
        const delta =
          typeof entry.assetDelta === 'number'
            ? entry.assetDelta
            : entry.subtitle?.toLowerCase().includes('withdrawal')
            ? -entry.amount
            : entry.amount + (entry.employerMatchAmount ?? 0);
        bal = roundCurrency(Math.max(0, bal + delta));
      }
    }

    assetSnapshots[asset.id] = {
      assetId: asset.id,
      liveBalance: bal,
      anchorBalance: asset.balance,
      balanceDate: asset.balanceDate,
    };

    if (!asset.isActive) continue;
    if (asset.type === 'retirement') {
      retirementAssetsTotal = roundCurrency(retirementAssetsTotal + bal);
    } else if (asset.type === 'property') {
      propertyAssetsTotal = roundCurrency(propertyAssetsTotal + bal);
    } else {
      savingsInvestingOtherTotal = roundCurrency(savingsInvestingOtherTotal + bal);
    }
  }

  // 3. Debt live balances
  const debtSnapshots: Record<string, LiveDebtSnapshot> = {};
  let totalDebts = 0;
  let hasEstimatedDebts = false;

  for (const debt of state.debts ?? []) {
    let bal = roundCurrency(Math.max(0, debt.balance));
    const hasMissingApr =
      debt.category !== 'credit_card' &&
      (debt.apr === undefined || debt.apr === null || Number.isNaN(debt.apr));
    let isEstimate = hasMissingApr;

    const linkedExpense = state.expenses.find((e) => e.isActive && e.linkedDebtId === debt.id);
    if (
      linkedExpense &&
      linkedExpense.housingMode === 'mortgage' &&
      !linkedExpense.breakdownProvided &&
      typeof linkedExpense.principalOverride !== 'number'
    ) {
      isEstimate = true;
    }

    for (const entry of activeEntries) {
      if (entry.linkedDebtId !== debt.id) continue;
      if (!entryAppliesAfterAnchor(entry, debt.balanceDate, debt.balanceUpdatedAt)) continue;
      if (entry.type === 'balance_correction') {
        bal = roundCurrency(Math.max(0, entry.newBalance ?? bal));
      } else if (entry.type === 'expense' && entry.isCreditCardPurchase) {
        bal = roundCurrency(bal + entry.amount);
      } else if (entry.type === 'debt_payment') {
        const principal =
          typeof entry.principalAmount === 'number' ? entry.principalAmount : entry.amount;
        bal = roundCurrency(Math.max(0, bal - principal));
        if (entry.isEstimated) isEstimate = true;
      }
    }

    const isPaidOff = bal <= 0.004;
    if (debt.isActive) {
      totalDebts = roundCurrency(totalDebts + bal);
      if (isEstimate && !isPaidOff) hasEstimatedDebts = true;
    }

    debtSnapshots[debt.id] = {
      debtId: debt.id,
      liveBalance: bal,
      anchorBalance: debt.balance,
      balanceDate: debt.balanceDate,
      isPaidOff,
      isEstimate: isEstimate && !isPaidOff,
    };
  }

  const accessibleAssetsTotal = roundCurrency(cashBalance + savingsInvestingOtherTotal);
  const totalAssets = roundCurrency(
    accessibleAssetsTotal + propertyAssetsTotal + retirementAssetsTotal
  );
  const netWorth = roundCurrency(totalAssets - totalDebts);

  return {
    asOfDate: asOfDateIso,
    cashBalance,
    savingsInvestingOtherTotal,
    accessibleAssetsTotal,
    propertyAssetsTotal,
    retirementAssetsTotal,
    totalAssets,
    totalDebts,
    netWorth,
    hasEstimatedDebts,
    assetSnapshots,
    debtSnapshots,
  };
}

/**
 * Materializes scheduled recurring entries strictly up through `asOfDateIso` WITHOUT ever
 * overwriting any already-recorded History entries (so editing recurring items never rewrites past history).
 */
export function syncHistoryEntries(
  state: FinanceState,
  asOfDateIso: string = toISODate(new Date())
): HistoryEntry[] {
  const existing = state.historyEntries ?? [];
  const existingKeys = new Set(existing.map((e) => e.occurrenceKey).filter(Boolean) as string[]);
  const assetById = new Map(state.assets.map((a) => [a.id, a]));
  const debtById = new Map((state.debts ?? []).map((d) => [d.id, d]));

  const endDate = parseISODate(asOfDateIso);
  const defaultFloor = state.cashAccount?.balanceDate || asOfDateIso;
  const newlyGenerated: HistoryEntry[] = [];
  const nowIso = new Date().toISOString();

  // 1. Income paychecks, payroll deductions linked to assets, and bonuses (<= asOfDateIso)
  const paycheckOccurrencesByIncome: { date: string; netPay: number; sourceName: string }[] = [];

  for (const inc of state.incomes) {
    if (!inc.isActive) continue;
    const startIso = inc.startDate || defaultFloor;
    if (startIso > asOfDateIso) continue;
    const startDate = parseISODate(startIso);
    const payDates = getIncomePayDates(inc, startDate, endDate);

    for (const date of payDates) {
      const breakdown = getIncomePaycheckBreakdown(inc, date);
      if (breakdown.finalNetPay > 0) {
        paycheckOccurrencesByIncome.push({
          date,
          netPay: breakdown.finalNetPay,
          sourceName: inc.name,
        });
      }

      const key = `inc:${inc.id}:${date}`;
      if (!existingKeys.has(key) && breakdown.finalNetPay > 0) {
        const dedCash = getIncomePaycheckDeductionsTotal(inc, date);
        const subtitle =
          breakdown.taxes.total > 0 || dedCash > 0
            ? `Net ${formatCurrency(breakdown.finalNetPay)} (Gross ${formatCurrency(
                breakdown.grossPay
              )}${breakdown.taxes.total > 0 ? ` − ${formatCurrency(breakdown.taxes.total)} tax` : ''}${
                dedCash > 0 ? ` − ${formatCurrency(dedCash)} ded.` : ''
              })`
            : inc.frequency === 'hourly'
            ? 'Hourly paycheck'
            : 'Paycheck';

        newlyGenerated.push({
          id: `hist-${key}`,
          occurrenceKey: key,
          date,
          type: 'paycheck',
          status: 'scheduled',
          title: inc.name,
          subtitle,
          amount: roundCurrency(breakdown.finalNetPay),
          cashDelta: roundCurrency(breakdown.finalNetPay),
          sourceType: 'income',
          sourceId: inc.id,
          createdAt: nowIso,
        });
        existingKeys.add(key);
      }

      // Payroll deductions linked to Assets -> record as Contributions marked "From paycheck" (cashDelta: 0)
      const gross = getIncomePaycheckGross(inc);
      const paychecksPerYear = getIncomePaychecksPerYear(inc);
      for (const ded of inc.deductions ?? []) {
        if (!ded.isActive || !ded.linkedAssetId) continue;
        const linkedAsset = assetById.get(ded.linkedAssetId);
        if (!linkedAsset) continue;
        const dedKey = `ded:${inc.id}:${ded.id}:${date}`;
        if (existingKeys.has(dedKey)) continue;

        const empAmt = getDeductionPerPaycheckAmount(ded, gross, paychecksPerYear, date);
        if (empAmt <= 0) continue;

        let matchAmt = 0;
        if (ded.employerMatchType === 'fixed' && (ded.employerMatchAmount ?? 0) > 0) {
          matchAmt = roundCurrency(ded.employerMatchAmount ?? 0);
        } else if (ded.employerMatchType === 'percentage' && (ded.employerMatchAmount ?? 0) > 0) {
          matchAmt = roundCurrency(gross * ((ded.employerMatchAmount ?? 0) / 100));
        }

        newlyGenerated.push({
          id: `hist-${dedKey}`,
          occurrenceKey: dedKey,
          date,
          type: 'contribution',
          status: 'scheduled',
          title: `${linkedAsset.name} (${ded.name})`,
          subtitle:
            matchAmt > 0
              ? `From paycheck (${inc.name}) · +${formatCurrency(matchAmt)} employer match`
              : `From paycheck (${inc.name})`,
          amount: empAmt,
          cashDelta: 0, // Already deducted from paycheck net pay — never subtracted twice
          employerMatchAmount: matchAmt,
          isFromPaycheck: true,
          sourceType: 'income',
          sourceId: inc.id,
          linkedAssetId: linkedAsset.id,
          createdAt: nowIso,
        });
        existingKeys.add(dedKey);
      }
    }

    // 1b. Bonuses (one-time & recurring, <= asOfDateIso)
    const annualBaseWages = getIncomePaycheckGross(inc) * getIncomePaychecksPerYear(inc);
    const taxConfig = getEffectiveTaxConfig(inc);
    for (const bonus of inc.bonuses ?? []) {
      const bonStart = bonus.date || startIso;
      if (bonStart > asOfDateIso) continue;
      const dates = getBonusOccurrences(bonus, parseISODate(bonStart), endDate);
      if (dates.length === 0) continue;
      const calc = calculateBonusNetAmount({ bonus, annualBaseWages, taxConfig });
      if (calc.net <= 0) continue;

      for (const date of dates) {
        const key = `bon:${bonus.id}:${date}`;
        if (existingKeys.has(key)) continue;
        newlyGenerated.push({
          id: `hist-${key}`,
          occurrenceKey: key,
          date,
          type: 'income',
          status: 'scheduled',
          title: `${bonus.name} (${inc.name})`,
          subtitle:
            calc.tax > 0
              ? `${bonus.kind === 'one_time' ? 'One-time' : 'Recurring'} bonus (${formatCurrency(
                  calc.gross
                )} − ${formatCurrency(calc.tax)} tax)`
              : `${bonus.kind === 'one_time' ? 'One-time' : 'Recurring'} bonus`,
          amount: calc.net,
          cashDelta: calc.net,
          sourceType: 'bonus',
          sourceId: inc.id,
          createdAt: nowIso,
        });
        existingKeys.add(key);
      }
    }
  }

  // 2. Paid-out Asset yield events (<= asOfDateIso, stays labeled Estimated)
  for (const asset of state.assets) {
    if (!asset.isActive || !asset.yieldConfig?.enabled || asset.yieldConfig.payoutMode !== 'paid_out') {
      continue;
    }
    const startIso = asset.startDate || asset.balanceDate || defaultFloor;
    if (startIso > asOfDateIso) continue;
    const metrics = calculateAssetYieldMetrics(asset, state.selectedPeriod);
    if (metrics.perPayoutAmount <= 0) continue;
    const dates = getPaidOutYieldOccurrences(asset, parseISODate(startIso), endDate);

    for (const date of dates) {
      const key = `yld:${asset.id}:${date}`;
      if (existingKeys.has(key)) continue;
      newlyGenerated.push({
        id: `hist-${key}`,
        occurrenceKey: key,
        date,
        type: 'income',
        status: 'scheduled',
        title: `${asset.name} Yield`,
        subtitle: `Estimated · ${metrics.effectiveApyPercent}% APY paid out`,
        amount: metrics.perPayoutAmount,
        cashDelta: metrics.perPayoutAmount,
        sourceType: 'yield',
        sourceId: asset.id,
        linkedAssetId: asset.id,
        isEstimated: true,
        createdAt: nowIso,
      });
      existingKeys.add(key);
    }
  }

  // 3. Expenses & Loan-linked Debt Payments (stops automatically at payoff!)
  // Initialize simulated debt balances cleanly to handle sequential payoff checks
  const simulatedDebtBal = new Map<string, number>();
  for (const debt of state.debts ?? []) {
    simulatedDebtBal.set(debt.id, roundCurrency(Math.max(0, debt.balance)));
  }

  // Replay already-recorded non-skipped entries affecting debt balances
  const sortedExisting = existing
    .filter((e) => e.status !== 'skipped' && e.date <= asOfDateIso)
    .slice()
    .sort(compareEntriesChronological);

  for (const entry of sortedExisting) {
    if (!entry.linkedDebtId) continue;
    const debt = debtById.get(entry.linkedDebtId);
    if (!debt) continue;
    if (!entryAppliesAfterAnchor(entry, debt.balanceDate, debt.balanceUpdatedAt)) continue;
    const cur = simulatedDebtBal.get(debt.id) ?? 0;
    if (entry.type === 'balance_correction') {
      simulatedDebtBal.set(debt.id, roundCurrency(Math.max(0, entry.newBalance ?? cur)));
    } else if (entry.type === 'expense' && entry.isCreditCardPurchase) {
      simulatedDebtBal.set(debt.id, roundCurrency(cur + entry.amount));
    } else if (entry.type === 'debt_payment') {
      const principal =
        typeof entry.principalAmount === 'number' ? entry.principalAmount : entry.amount;
      simulatedDebtBal.set(debt.id, roundCurrency(Math.max(0, cur - principal)));
    }
  }

  // Generate candidate expense occurrences sorted chronologically so loan payoffs happen accurately
  interface CandidateExpenseOcc {
    exp: ExpenseItem;
    date: string;
    amount: number;
  }
  const expenseCandidates: CandidateExpenseOcc[] = [];
  for (const exp of state.expenses) {
    if (!exp.isActive) continue;
    const startIso = exp.startDate || defaultFloor;
    if (startIso > asOfDateIso) continue;
    const occs = getExpenseOccurrences(exp, parseISODate(startIso), endDate);
    for (const occ of occs) {
      if (occ.amount > 0) {
        expenseCandidates.push({ exp, date: occ.date, amount: occ.amount });
      }
    }
  }
  expenseCandidates.sort((a, b) => a.date.localeCompare(b.date));

  for (const cand of expenseCandidates) {
    const { exp, date, amount } = cand;
    const key = `exp:${exp.id}:${date}`;
    if (existingKeys.has(key)) continue;

    // Case A: Credit Card purchase (counts as Expense, cashDelta: 0, increases CC Debt)
    if (exp.chargedToDebtId) {
      const card = debtById.get(exp.chargedToDebtId);
      if (card) {
        const cur = simulatedDebtBal.get(card.id) ?? card.balance;
        simulatedDebtBal.set(card.id, roundCurrency(cur + amount));
      }
      newlyGenerated.push({
        id: `hist-${key}`,
        occurrenceKey: key,
        date,
        type: 'expense',
        status: 'scheduled',
        title: exp.name,
        subtitle: card ? `Charged to ${card.name}` : 'Credit card purchase',
        amount,
        cashDelta: 0,
        sourceType: 'expense',
        sourceId: exp.id,
        linkedDebtId: exp.chargedToDebtId,
        isCreditCardPurchase: true,
        createdAt: nowIso,
      });
      existingKeys.add(key);
      continue;
    }

    // Case B: Linked Debt Payment (Mortgage, Auto Loan, Credit Card / Debt Payment)
    if (exp.linkedDebtId) {
      const debt = debtById.get(exp.linkedDebtId);
      if (debt) {
        const curBal = simulatedDebtBal.get(debt.id) ?? 0;
        // Stop scheduled payments once paid off!
        if (curBal <= 0.004) continue;

        const split = computeLoanPaymentSplit({
          debt,
          currentDebtBalance: curBal,
          scheduledPaymentAmount: amount,
          frequency: exp.frequency,
          escrowAmount: exp.escrowAmount,
          insuranceAmount: exp.insuranceAmount,
          feesAmount: exp.feesAmount,
          principalOverride: exp.principalOverride,
          isMortgage: exp.housingMode === 'mortgage' || debt.category === 'mortgage',
          breakdownProvided: exp.breakdownProvided,
        });
        if (split.actualPayment <= 0) continue;

        if (date >= debt.balanceDate) {
          simulatedDebtBal.set(debt.id, roundCurrency(Math.max(0, curBal - split.principal)));
        }

        const parts: string[] = [`Principal ${formatCurrency(split.principal)}`];
        if (split.interest > 0) parts.push(`Interest ${formatCurrency(split.interest)}`);
        if (split.escrow > 0) parts.push(`Escrow ${formatCurrency(split.escrow)}`);
        if (split.insurance > 0) parts.push(`Insurance ${formatCurrency(split.insurance)}`);
        if (split.fees > 0) parts.push(`Fees ${formatCurrency(split.fees)}`);
        if (split.isFinalPayoff) parts.push('Final payoff');

        newlyGenerated.push({
          id: `hist-${key}`,
          occurrenceKey: key,
          date,
          type: 'debt_payment',
          status: 'scheduled',
          title: exp.name,
          subtitle: parts.join(' · '),
          amount: split.actualPayment,
          cashDelta: -split.actualPayment,
          sourceType: 'expense',
          sourceId: exp.id,
          linkedDebtId: debt.id,
          principalAmount: split.principal,
          interestAmount: split.interest,
          escrowAmount: roundCurrency(split.escrow + split.insurance),
          feesAmount: split.fees,
          isEstimated: split.isEstimate,
          createdAt: nowIso,
        });
        existingKeys.add(key);
        continue;
      }
    }

    // Case C: Regular expense (Rent, Auto Lease, General bills)
    const subLabel =
      exp.housingMode === 'rent'
        ? 'Housing · Rent'
        : exp.autoMode === 'lease'
        ? 'Auto Lease'
        : exp.kind === 'fixed'
        ? 'Fixed bill'
        : 'Variable expense';

    newlyGenerated.push({
      id: `hist-${key}`,
      occurrenceKey: key,
      date,
      type: 'expense',
      status: 'scheduled',
      title: exp.name,
      subtitle: subLabel,
      amount,
      cashDelta: -amount,
      sourceType: 'expense',
      sourceId: exp.id,
      createdAt: nowIso,
    });
    existingKeys.add(key);
  }

  // 4. Take-home Asset Contributions (reduce Cash, credit Asset, appear in Expenses & History)
  for (const asset of state.assets) {
    if (!asset.isActive || !asset.autoContributionEnabled) continue;
    const assetStartIso = asset.startDate || defaultFloor;
    if (assetStartIso > asOfDateIso) continue;
    const assetStart = parseISODate(assetStartIso);

    if (asset.contributionMethod === 'percentage') {
      const pct = Math.min(100, Math.max(0, asset.percentageValue)) / 100;
      if (pct <= 0) continue;
      for (const incEv of paycheckOccurrencesByIncome) {
        if (incEv.date < assetStartIso || incEv.date > asOfDateIso) continue;
        const amt = roundCurrency(incEv.netPay * pct);
        if (amt <= 0) continue;
        const key = `trf:${asset.id}:${incEv.date}:${incEv.sourceName}`;
        if (existingKeys.has(key)) continue;

        newlyGenerated.push({
          id: `hist-${key}`,
          occurrenceKey: key,
          date: incEv.date,
          type: 'contribution',
          status: 'scheduled',
          title: `${asset.name} (${asset.percentageValue}%)`,
          subtitle: `Auto take-home transfer from ${incEv.sourceName}`,
          amount: amt,
          cashDelta: -amt,
          isFromPaycheck: false,
          sourceType: 'asset',
          sourceId: asset.id,
          linkedAssetId: asset.id,
          createdAt: nowIso,
        });
        existingKeys.add(key);
      }
    } else {
      const amt = roundCurrency(Math.max(0, asset.fixedAmount));
      if (amt <= 0) continue;

      if (asset.fixedCadence === 'per_paycheck') {
        for (const incEv of paycheckOccurrencesByIncome) {
          if (incEv.date < assetStartIso || incEv.date > asOfDateIso) continue;
          const key = `trf:${asset.id}:${incEv.date}:${incEv.sourceName}`;
          if (existingKeys.has(key)) continue;

          newlyGenerated.push({
            id: `hist-${key}`,
            occurrenceKey: key,
            date: incEv.date,
            type: 'contribution',
            status: 'scheduled',
            title: `${asset.name} Contribution`,
            subtitle: `Auto per paycheck (${incEv.sourceName})`,
            amount: amt,
            cashDelta: -amt,
            isFromPaycheck: false,
            sourceType: 'asset',
            sourceId: asset.id,
            linkedAssetId: asset.id,
            createdAt: nowIso,
          });
          existingKeys.add(key);
        }
      } else {
        let dates: string[] = [];
        if (asset.fixedCadence === 'weekly') {
          dates = getIntervalOccurrences(assetStart, endDate, 7, undefined, 5);
        } else if (asset.fixedCadence === 'biweekly') {
          dates = getIntervalOccurrences(assetStart, endDate, 14, undefined, 5);
        } else {
          dates = getMonthDayOccurrences(assetStart, endDate, [asset.transferDayOfMonth || 25]);
        }
        for (const date of dates) {
          const key = `trf:${asset.id}:${date}`;
          if (existingKeys.has(key)) continue;
          newlyGenerated.push({
            id: `hist-${key}`,
            occurrenceKey: key,
            date,
            type: 'contribution',
            status: 'scheduled',
            title: `${asset.name} Contribution`,
            subtitle: `Auto ${asset.fixedCadence} take-home transfer`,
            amount: amt,
            cashDelta: -amt,
            isFromPaycheck: false,
            sourceType: 'asset',
            sourceId: asset.id,
            linkedAssetId: asset.id,
            createdAt: nowIso,
          });
          existingKeys.add(key);
        }
      }
    }
  }

  return [...existing, ...newlyGenerated];
}

export function calculatePeriodSummary(
  state: FinanceState,
  asOfDateIso: string = toISODate(new Date())
): PeriodSummary {
  const period = state.selectedPeriod;
  const divisor = PERIOD_DIVISOR_FROM_ANNUAL[period];
  const debtById = new Map((state.debts ?? []).map((d) => [d.id, d]));

  const netWorthSummary = computeNetWorthSummary(state, asOfDateIso);

  const totalAnnualPaycheckNet = state.incomes.reduce(
    (sum, inc) => sum + getAnnualPaycheckNetOnly(inc),
    0
  );
  const annualPaychecks = getAnnualPaycheckCount(state.incomes);

  const totalGrossIncome = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getPeriodGrossIncomeAmount(inc, period), 0)
  );
  const totalTaxes = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getPeriodTaxAmount(inc, period), 0)
  );
  const totalPayrollDeductions = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getAnnualDeductionsAmount(inc), 0) / divisor
  );
  const totalNetPayIncome = roundCurrency(
    state.incomes.reduce((sum, inc) => sum + getPeriodIncomeAmount(inc, period), 0)
  );

  // Derived yields using live asset balances (stays_in_account excluded from income/cash flow)
  const derivedYields = deriveYieldEntries(state.assets, period, netWorthSummary.assetSnapshots);
  const totalPaidOutYield = roundCurrency(
    derivedYields
      .filter((y) => y.payoutMode === 'paid_out')
      .reduce((sum, y) => sum + y.periodYieldAmount, 0)
  );
  const totalReinvestedYield = roundCurrency(
    derivedYields
      .filter((y) => y.payoutMode === 'stays_in_account')
      .reduce((sum, y) => sum + y.periodYieldAmount, 0)
  );

  const totalIncome = roundCurrency(totalNetPayIncome + totalPaidOutYield);

  // Expenses (skipping any paid-off loan payment schedules & avoiding double counting CC payoff transfers)
  const activeOperatingExpenses = state.expenses.filter((e) => {
    if (!e.isActive) return false;
    if (e.linkedDebtId) {
      const snap = netWorthSummary.debtSnapshots[e.linkedDebtId];
      if (snap?.isPaidOff) return false;
      const debt = debtById.get(e.linkedDebtId);
      // Paying down a credit card is NOT a second expense (purchases were already counted as expenses)
      if (e.category === 'debt_payment' && debt?.category === 'credit_card') return false;
    }
    return true;
  });

  const fixedExpenses = roundCurrency(
    activeOperatingExpenses
      .filter((e) => e.kind === 'fixed')
      .reduce((sum, exp) => sum + getPeriodExpenseAmount(exp, period), 0)
  );
  const variableExpenses = roundCurrency(
    activeOperatingExpenses
      .filter((e) => e.kind === 'variable')
      .reduce((sum, exp) => sum + getPeriodExpenseAmount(exp, period), 0)
  );

  // Build auto-linked Savings & Investing items inside Expenses
  const savingsInvestingExpenseItems: DerivedSavingsExpenseItem[] = [];
  let totalTakeHomeAssetTransfers = 0;

  for (const asset of state.assets) {
    if (!asset.isActive || !asset.autoContributionEnabled) continue;
    const periodAmt = getPeriodTakeHomeAssetTransferAmount(
      asset,
      totalAnnualPaycheckNet,
      annualPaychecks,
      period
    );
    if (periodAmt <= 0) continue;
    totalTakeHomeAssetTransfers = roundCurrency(totalTakeHomeAssetTransfers + periodAmt);

    const scheduleDesc =
      asset.contributionMethod === 'percentage'
        ? `${asset.percentageValue}% of net paychecks`
        : asset.fixedCadence === 'per_paycheck'
        ? `${formatCurrency(asset.fixedAmount)} per paycheck`
        : `${formatCurrency(asset.fixedAmount)} ${asset.fixedCadence}`;

    savingsInvestingExpenseItems.push({
      id: `sav-exp-th-${asset.id}`,
      assetId: asset.id,
      assetName: asset.name,
      assetType: asset.type,
      sourceKind: 'take_home_transfer',
      isFromPaycheck: false,
      scheduleDescription: `${scheduleDesc} · From take-home pay`,
      periodAmount: periodAmt,
      employerMatchPeriodAmount: 0,
      isActive: asset.isActive,
    });
  }

  // Payroll deductions linked to assets appear under "Savings & Investing" marked "From paycheck"
  // and are NEVER subtracted from take-home pay again!
  let annualPayrollAssetContributions = 0;
  let annualEmployerMatches = 0;
  const assetById = new Map(state.assets.map((a) => [a.id, a]));

  for (const inc of state.incomes) {
    if (!inc.isActive) continue;
    const paychecksPerYear = getIncomePaychecksPerYear(inc);
    const gross = getIncomePaycheckGross(inc);

    for (const ded of inc.deductions ?? []) {
      if (!ded.isActive || !ded.linkedAssetId) continue;
      const linked = assetById.get(ded.linkedAssetId);
      if (!linked) continue;

      const empPerCheck = getDeductionPerPaycheckAmount(ded, gross, paychecksPerYear);
      let matchPerCheck = 0;
      if (ded.employerMatchType === 'fixed' && (ded.employerMatchAmount ?? 0) > 0) {
        matchPerCheck = roundCurrency(ded.employerMatchAmount ?? 0);
      } else if (ded.employerMatchType === 'percentage' && (ded.employerMatchAmount ?? 0) > 0) {
        matchPerCheck = roundCurrency(gross * ((ded.employerMatchAmount ?? 0) / 100));
      }

      annualPayrollAssetContributions += empPerCheck * paychecksPerYear;
      annualEmployerMatches += matchPerCheck * paychecksPerYear;

      const periodEmp = roundCurrency((empPerCheck * paychecksPerYear) / divisor);
      const periodMatch = roundCurrency((matchPerCheck * paychecksPerYear) / divisor);

      if (periodEmp > 0 || periodMatch > 0) {
        savingsInvestingExpenseItems.push({
          id: `sav-exp-pay-${inc.id}-${ded.id}`,
          assetId: linked.id,
          assetName: linked.name,
          assetType: linked.type,
          sourceKind: 'payroll_deduction',
          isFromPaycheck: true,
          sourceIncomeName: inc.name,
          scheduleDescription: `From paycheck (${inc.name}) · ${ded.name}`,
          periodAmount: periodEmp,
          employerMatchPeriodAmount: periodMatch,
          isActive: inc.isActive,
        });
      }
    }
  }

  const totalPayrollAssetContributions = roundCurrency(annualPayrollAssetContributions / divisor);
  const totalEmployerMatches = roundCurrency(annualEmployerMatches / divisor);

  // Total cash-flow expenses = Fixed + Variable + Take-Home Savings & Investing transfers
  // ("From paycheck" items are NOT added to cash-flow outflow because net pay already deducted them)
  const totalExpenses = roundCurrency(
    fixedExpenses + variableExpenses + totalTakeHomeAssetTransfers
  );

  // Cash flow for selected period = Income minus Expenses
  const overallBalance = roundCurrency(totalIncome - totalExpenses);

  return {
    period,
    totalGrossIncome,
    totalTaxes,
    totalPayrollDeductions,
    totalNetPayIncome,
    totalPaidOutYield,
    totalIncome,
    totalExpenses,
    fixedExpenses,
    variableExpenses,
    totalTakeHomeAssetTransfers,
    totalPayrollAssetContributions,
    totalEmployerMatches,
    totalReinvestedYield,
    overallBalance,
    accessibleAssetsTotal: netWorthSummary.accessibleAssetsTotal,
    propertyAssetsTotal: netWorthSummary.propertyAssetsTotal,
    retirementAssetsTotal: netWorthSummary.retirementAssetsTotal,
    totalAssetsAll: netWorthSummary.totalAssets,
    totalDebtsAll: netWorthSummary.totalDebts,
    netWorth: netWorthSummary.netWorth,
    derivedYields,
    savingsInvestingExpenseItems,
  };
}

export interface DuplicateYieldMatch {
  income: IncomeSource;
  asset: AssetAccount;
  derivedYield: DerivedYieldEntry;
  reason: string;
}

const YIELD_KEYWORDS = ['interest', 'dividend', 'yield', 'apy', 'hysa', 'savings return'];

export function findPotentialDuplicateYieldIncomes(state: FinanceState): DuplicateYieldMatch[] {
  const dismissed = new Set(state.dismissedDuplicateYieldIncomeIds ?? []);
  const derivedYields = deriveYieldEntries(state.assets, 'annually');
  const matches: DuplicateYieldMatch[] = [];

  for (const dy of derivedYields) {
    const asset = state.assets.find((a) => a.id === dy.assetId);
    if (!asset) continue;
    const assetNameLower = asset.name.toLowerCase();

    for (const inc of state.incomes) {
      if (!inc.isActive || dismissed.has(inc.id)) continue;
      const hasPayrollConfig =
        Boolean(inc.taxConfig?.enabled) || (inc.deductions && inc.deductions.length > 0);
      if (hasPayrollConfig) continue;

      const incNameLower = inc.name.toLowerCase();
      const incAnnual = getAnnualIncomeAmount(inc);
      if (!(incAnnual > 0)) continue;

      const mentionsKeyword = YIELD_KEYWORDS.some((kw) => incNameLower.includes(kw));
      const mentionsAssetName =
        assetNameLower.length >= 3 && incNameLower.includes(assetNameLower);
      const diffRatio =
        dy.annualYieldAmount > 0
          ? Math.abs(incAnnual - dy.annualYieldAmount) / dy.annualYieldAmount
          : 1;
      const closeAmount = diffRatio <= 0.15 || Math.abs(incAnnual - dy.annualYieldAmount) <= 15;

      if (mentionsAssetName || (mentionsKeyword && closeAmount) || mentionsKeyword) {
        matches.push({
          income: inc,
          asset,
          derivedYield: dy,
          reason: mentionsAssetName
            ? `"${inc.name}" references ${asset.name} while automatic yield is enabled`
            : `"${inc.name}" looks like interest/yield that may duplicate ${asset.name}'s automatic yield`,
        });
        break;
      }
    }
  }

  return matches;
}
