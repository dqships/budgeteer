import {
  AssetAccount,
  BalancePeriod,
  BonusItem,
  CashFlowEvent,
  CashFlowHorizon,
  CashFlowResult,
  DerivedYieldEntry,
  ExpenseItem,
  FinanceState,
  IncomeSource,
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
  selectedPeriod: BalancePeriod = 'monthly'
): {
  effectiveApyPercent: number;
  payoutPeriodicRate: number;
  perPayoutAmount: number;
  annualYieldAmount: number;
  periodYieldAmount: number;
} {
  const yc = asset.yieldConfig;
  if (!asset.isActive || !yc?.enabled || !(yc.annualRatePercent > 0) || !(asset.balance > 0)) {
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
  const perPayoutAmount = roundCurrency(asset.balance * payoutPeriodicRate);

  const annualYieldAmount =
    yc.payoutMode === 'stays_in_account'
      ? roundCurrency(asset.balance * effectiveApy)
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
  selectedPeriod: BalancePeriod
): DerivedYieldEntry[] {
  const entries: DerivedYieldEntry[] = [];
  for (const asset of assets) {
    if (!asset.isActive || !asset.yieldConfig?.enabled) continue;
    const metrics = calculateAssetYieldMetrics(asset, selectedPeriod);
    if (metrics.annualYieldAmount <= 0 && asset.balance <= 0) continue;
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

export function calculatePeriodSummary(state: FinanceState): PeriodSummary {
  const period = state.selectedPeriod;
  const divisor = PERIOD_DIVISOR_FROM_ANNUAL[period];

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

  // Derived yields from Assets (never mutating balances; 'stays_in_account' excluded from income)
  const derivedYields = deriveYieldEntries(state.assets, period);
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

  // Expenses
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

  // Take-home asset transfers (reduce cash flow / overall balance, increase asset; NOT spending)
  const totalTakeHomeAssetTransfers = roundCurrency(
    state.assets.reduce(
      (sum, asset) =>
        sum +
        getPeriodTakeHomeAssetTransferAmount(
          asset,
          totalAnnualPaycheckNet,
          annualPaychecks,
          period
        ),
      0
    )
  );

  // Payroll-linked asset contributions & employer matches (reported separately; NEVER double-subtracted)
  let annualPayrollAssetContributions = 0;
  let annualEmployerMatches = 0;
  for (const inc of state.incomes) {
    if (!inc.isActive) continue;
    const paychecksPerYear = getIncomePaychecksPerYear(inc);
    const breakdown = getIncomePaycheckBreakdown(inc);
    for (const credit of breakdown.payrollAssetCredits) {
      annualPayrollAssetContributions += credit.amount * paychecksPerYear;
    }
    for (const match of breakdown.employerMatchCredits) {
      annualEmployerMatches += match.amount * paychecksPerYear;
    }
  }
  const totalPayrollAssetContributions = roundCurrency(annualPayrollAssetContributions / divisor);
  const totalEmployerMatches = roundCurrency(annualEmployerMatches / divisor);

  // Overall Balance: Recurring Income (Net Pay + Recurring Net Bonuses + Paid-Out Yield)
  // minus Expenses minus Take-Home Asset Transfers
  const overallBalance = roundCurrency(
    totalIncome - totalExpenses - totalTakeHomeAssetTransfers
  );

  // Accessible vs Retirement Assets
  const accessibleAssetsTotal = roundCurrency(
    state.assets
      .filter((a) => a.isActive && a.type !== 'retirement')
      .reduce((sum, a) => sum + Math.max(0, a.balance), 0)
  );
  const retirementAssetsTotal = roundCurrency(
    state.assets
      .filter((a) => a.isActive && a.type === 'retirement')
      .reduce((sum, a) => sum + Math.max(0, a.balance), 0)
  );
  const totalAssetsAll = roundCurrency(accessibleAssetsTotal + retirementAssetsTotal);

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
    accessibleAssetsTotal,
    retirementAssetsTotal,
    totalAssetsAll,
    derivedYields,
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
      // Skip paychecks with active taxes or payroll deductions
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

function getIncomePayDates(income: IncomeSource, startDate: Date, endDate: Date): string[] {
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

  // Step from anchor month forward so recurring bonuses start at anchor date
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

export function getHorizonRange(
  horizon: CashFlowHorizon,
  referenceDate?: Date
): { startDate: Date; endDate: Date } {
  const now = referenceDate ? new Date(referenceDate.getTime()) : new Date();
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

export function calculateCashFlow(
  state: FinanceState,
  referenceDate?: Date
): CashFlowResult {
  const { startDate, endDate } = getHorizonRange(state.cashFlowHorizon, referenceDate);
  const rawEvents: Omit<CashFlowEvent, 'runningBalance' | 'isNegativeBalance'>[] = [];

  // 1. Paycheck income events (evaluated per date so start/end dates on deductions work accurately)
  const paycheckEventsInRange: { date: string; amount: number; sourceName: string }[] = [];
  for (const inc of state.incomes) {
    if (!inc.isActive) continue;
    const payDates = getIncomePayDates(inc, startDate, endDate);
    for (const date of payDates) {
      const breakdown = getIncomePaycheckBreakdown(inc, date);
      if (breakdown.finalNetPay <= 0) continue;
      paycheckEventsInRange.push({
        date,
        amount: breakdown.finalNetPay,
        sourceName: inc.name,
      });

      const dedCash = getIncomePaycheckDeductionsTotal(inc, date);
      const subtitleParts: string[] = [];
      if (breakdown.taxes.total > 0 || dedCash > 0) {
        subtitleParts.push(
          `Net pay (${formatCurrency(breakdown.grossPay)} − ${formatCurrency(
            breakdown.taxes.total
          )} tax${dedCash > 0 ? ` − ${formatCurrency(dedCash)} ded.` : ''})`
        );
      } else {
        subtitleParts.push(inc.frequency === 'hourly' ? 'Hourly paycheck' : 'Income');
      }

      rawEvents.push({
        id: `cf-inc-${inc.id}-${date}-${rawEvents.length}`,
        date,
        description: inc.name,
        subtitle: subtitleParts.join(' · '),
        type: 'income',
        amount: roundCurrency(breakdown.finalNetPay),
        sourceId: inc.id,
      });
    }

    // 1b. Bonuses & commissions (one-time on exact date, recurring on schedule)
    const annualBaseWages = getIncomePaycheckGross(inc) * getIncomePaychecksPerYear(inc);
    const taxConfig = getEffectiveTaxConfig(inc);
    for (const bonus of inc.bonuses ?? []) {
      const dates = getBonusOccurrences(bonus, startDate, endDate);
      if (dates.length === 0) continue;
      const calc = calculateBonusNetAmount({ bonus, annualBaseWages, taxConfig });
      if (calc.net <= 0) continue;
      for (const date of dates) {
        rawEvents.push({
          id: `cf-bon-${bonus.id}-${date}-${rawEvents.length}`,
          date,
          description: `${bonus.name} (${inc.name})`,
          subtitle:
            calc.tax > 0
              ? `${bonus.kind === 'one_time' ? 'One-time' : 'Recurring'} bonus (${formatCurrency(
                  calc.gross
                )} − ${formatCurrency(calc.tax)} tax)`
              : `${bonus.kind === 'one_time' ? 'One-time' : 'Recurring'} bonus`,
          type: 'bonus',
          amount: calc.net,
          sourceId: inc.id,
        });
      }
    }
  }

  // 2. Paid-out Asset yield events (only when payoutMode === 'paid_out')
  for (const asset of state.assets) {
    if (!asset.isActive || !asset.yieldConfig?.enabled || asset.yieldConfig.payoutMode !== 'paid_out') {
      continue;
    }
    const metrics = calculateAssetYieldMetrics(asset, state.selectedPeriod);
    if (metrics.perPayoutAmount <= 0) continue;
    const dates = getPaidOutYieldOccurrences(asset, startDate, endDate);
    for (const date of dates) {
      rawEvents.push({
        id: `cf-yld-${asset.id}-${date}-${rawEvents.length}`,
        date,
        description: `${asset.name} Yield`,
        subtitle: `Est. ${metrics.effectiveApyPercent}% APY paid out`,
        type: 'yield',
        amount: metrics.perPayoutAmount,
        sourceId: asset.id,
        linkedAssetId: asset.id,
      });
    }
  }

  // 3. Expense events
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

  // 4. Take-home asset transfers (only assets with autoContributionEnabled === true)
  // Payroll-linked deductions are already subtracted from paycheck net pay above and NEVER repeated here.
  for (const asset of state.assets) {
    if (!asset.isActive || !asset.autoContributionEnabled) continue;

    if (asset.contributionMethod === 'percentage') {
      const pct = Math.min(100, Math.max(0, asset.percentageValue)) / 100;
      if (pct > 0) {
        for (const incEv of paycheckEventsInRange) {
          const amt = roundCurrency(incEv.amount * pct);
          if (amt <= 0) continue;
          rawEvents.push({
            id: `cf-trf-${asset.id}-${incEv.date}-${rawEvents.length}`,
            date: incEv.date,
            description: `${asset.name} (${asset.percentageValue}%)`,
            subtitle: `Transfer from ${incEv.sourceName}`,
            type: 'transfer',
            amount: -amt,
            sourceId: asset.id,
            linkedAssetId: asset.id,
          });
        }
      }
    } else {
      const amt = roundCurrency(Math.max(0, asset.fixedAmount));
      if (amt <= 0) continue;
      if (asset.fixedCadence === 'per_paycheck') {
        for (const incEv of paycheckEventsInRange) {
          rawEvents.push({
            id: `cf-trf-${asset.id}-${incEv.date}-${rawEvents.length}`,
            date: incEv.date,
            description: `${asset.name} Transfer`,
            subtitle: 'Auto per paycheck',
            type: 'transfer',
            amount: -amt,
            sourceId: asset.id,
            linkedAssetId: asset.id,
          });
        }
      } else {
        let dates: string[] = [];
        if (asset.fixedCadence === 'weekly') {
          dates = getIntervalOccurrences(startDate, endDate, 7, undefined, 5);
        } else if (asset.fixedCadence === 'biweekly') {
          dates = getIntervalOccurrences(startDate, endDate, 14, undefined, 5);
        } else {
          dates = getMonthDayOccurrences(startDate, endDate, [asset.transferDayOfMonth || 25]);
        }
        for (const date of dates) {
          rawEvents.push({
            id: `cf-trf-${asset.id}-${date}-${rawEvents.length}`,
            date,
            description: `${asset.name} Transfer`,
            subtitle: `Auto ${asset.fixedCadence}`,
            type: 'transfer',
            amount: -amt,
            sourceId: asset.id,
            linkedAssetId: asset.id,
          });
        }
      }
    }
  }

  const typePriority: Record<CashFlowEvent['type'], number> = {
    income: 0,
    bonus: 1,
    yield: 2,
    expense: 3,
    transfer: 4,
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
