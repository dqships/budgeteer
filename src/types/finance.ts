export type TaxYear = 2025 | 2026;

export type FilingStatus =
  | 'single'
  | 'married_jointly'
  | 'married_separately'
  | 'head_of_household';

export type IncomeFrequency =
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'custom';

export type HourlyPayCadence = 'weekly' | 'biweekly' | 'monthly';

export type CustomScheduleMode = 'interval' | 'monthDays';

export type DeductionCategory =
  | 'retirement_traditional'
  | 'retirement_roth'
  | 'health_insurance'
  | 'hsa'
  | 'fsa'
  | 'child_support'
  | 'garnishment'
  | 'union_dues'
  | 'custom';

export type DeductionFrequency =
  | 'per_paycheck'
  | 'weekly'
  | 'biweekly'
  | 'monthly';

export interface PayrollDeduction {
  id: string;
  name: string;
  category: DeductionCategory;
  amountType: 'fixed' | 'percentage';
  amount: number; // dollar amount or percentage (0-100)
  frequency: DeductionFrequency;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  linkedAssetId?: string; // if linked, credits this Asset account (no double-count as expense)
  employerMatchType?: 'none' | 'fixed' | 'percentage';
  employerMatchAmount?: number; // dollar per paycheck or % of paycheck gross
  // Custom tax flags (used only when category === 'custom')
  customPreTaxFederal?: boolean;
  customPreTaxState?: boolean;
  customPreTaxFica?: boolean;
  isActive: boolean;
}

export interface BonusItem {
  id: string;
  name: string;
  amount: number;
  kind: 'one_time' | 'recurring';
  date: string; // YYYY-MM-DD (payment date for one_time, or anchor date for recurring)
  recurringFrequency?: 'monthly' | 'quarterly' | 'annually';
  useSupplementalWithholding: boolean; // IRS 22% / 37% supplemental rate
  isActive: boolean;
}

export interface TaxOverrides {
  federal?: number;
  socialSecurity?: number;
  medicare?: number;
  state?: number;
  statePayroll?: number;
  local?: number;
  netPay?: number;
}

export interface PaycheckTaxConfig {
  enabled: boolean;
  taxYear: TaxYear;
  stateCode: string; // '' or 2-letter US state code
  filingStatus: FilingStatus;
  localCode?: string; // e.g., 'NYC', 'YONKERS', 'PHILA_RES', 'PHILA_NONRES', 'CUSTOM'
  customLocalRate?: number; // decimal e.g. 0.02 for 2%
  multipleJobsOrSpouseWorks?: boolean; // W-4 Step 2(c)
  dependentsCreditAnnual?: number; // W-4 Step 3 annual credit
  extraWithholdingPerPaycheck?: number; // W-4 Step 4(c)
  waCaresOptIn?: boolean; // Washington WA Cares 0.58%
  overrides?: TaxOverrides;
}

export interface IncomeSource {
  id: string;
  name: string;
  frequency: IncomeFrequency;
  amount: number;
  // Hourly fields
  hourlyRate?: number;
  hoursPerWeek?: number;
  hourlyPayCadence?: HourlyPayCadence;
  // Daily fields
  daysPerWeek?: number;
  // Schedule fields
  dayOfWeek?: number; // 0 (Sun) - 6 (Sat)
  dayOfMonth?: number; // 1 - 31
  anchorDate?: string; // YYYY-MM-DD
  customMode?: CustomScheduleMode;
  customIntervalDays?: number;
  customMonthDays?: number[]; // e.g. [1, 15]
  // Structured paycheck calculator fields
  taxConfig?: PaycheckTaxConfig;
  deductions?: PayrollDeduction[];
  bonuses?: BonusItem[];
  // Legacy fields retained only for backwards migration compatibility
  taxState?: string;
  taxPerPaycheck?: number;
  isActive: boolean;
  notes?: string;
}

export type ExpenseFrequency =
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'annually'
  | 'custom';

export type ExpenseKind = 'fixed' | 'variable';

export interface ExpenseItem {
  id: string;
  name: string;
  kind: ExpenseKind;
  amount: number;
  frequency: ExpenseFrequency;
  dayOfWeek?: number;
  dayOfMonth?: number;
  monthOfYear?: number; // 1 - 12 for annually
  anchorDate?: string; // YYYY-MM-DD
  customIntervalDays?: number;
  isActive: boolean;
  notes?: string;
}

export type AssetType = 'savings' | 'retirement' | 'investing' | 'other';

export type YieldRateType = 'apy' | 'apr';
export type YieldCompounding = 'daily' | 'monthly' | 'quarterly' | 'annually';
export type YieldPayoutMode = 'stays_in_account' | 'paid_out';

export interface AssetYieldConfig {
  enabled: boolean;
  annualRatePercent: number; // e.g. 4.5 for 4.5%
  rateType: YieldRateType;
  compounding: YieldCompounding;
  payoutMode: YieldPayoutMode; // default: 'stays_in_account'
  payoutFrequency: 'monthly' | 'quarterly' | 'annually';
  payoutDayOfMonth?: number;
}

export type SavingsContributionMethod = 'percentage' | 'fixed';
export type SavingsFixedCadence = 'per_paycheck' | 'weekly' | 'biweekly' | 'monthly';

export interface AssetTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'deposit' | 'withdrawal' | 'correction';
  amount: number;
  note?: string;
}

export interface AssetAccount {
  id: string;
  name: string;
  type: AssetType;
  balance: number;
  balanceDate: string; // YYYY-MM-DD
  targetAmount?: number;
  targetDate?: string;
  // Take-home contributions (transfers from net pay, NOT payroll deductions)
  autoContributionEnabled: boolean;
  contributionMethod: SavingsContributionMethod;
  percentageValue: number; // 0 - 100 of net take-home
  fixedAmount: number;
  fixedCadence: SavingsFixedCadence;
  transferDayOfMonth: number; // 1 - 31
  yieldConfig?: AssetYieldConfig;
  transactions: AssetTransaction[];
  isActive: boolean;
}

export type BalancePeriod = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';

export type CashFlowHorizon = 'this_month' | 'next_30' | 'next_60' | 'next_90';

export interface FinanceState {
  schemaVersion: number;
  startingBalance: number;
  selectedPeriod: BalancePeriod;
  cashFlowHorizon: CashFlowHorizon;
  incomes: IncomeSource[];
  expenses: ExpenseItem[];
  assets: AssetAccount[];
  dismissedDuplicateYieldIncomeIds?: string[];
  updatedAt: string;
}

export interface PaycheckBreakdown {
  isEstimate: boolean;
  taxYear: TaxYear;
  stateSupportStatus: 'supported' | 'no_tax' | 'unsupported';
  unsupportedReasons: string[];
  grossPay: number;
  preTaxFederalDeductions: number;
  preTaxStateDeductions: number;
  preTaxFicaDeductions: number;
  postTaxDeductions: number;
  payrollAssetCredits: { assetId: string; amount: number; name: string }[];
  employerMatchCredits: { assetId: string; amount: number; name: string }[];
  taxes: {
    federal: number;
    socialSecurity: number;
    medicare: number;
    state: number;
    statePayroll: number;
    local: number;
    total: number;
  };
  calculatedNetPay: number;
  finalNetPay: number;
  wasOverridden: boolean;
}

export interface DerivedYieldEntry {
  id: string;
  assetId: string;
  assetName: string;
  assetType: AssetType;
  payoutMode: YieldPayoutMode;
  effectiveApyPercent: number;
  annualYieldAmount: number;
  periodYieldAmount: number;
  payoutFrequency: 'monthly' | 'quarterly' | 'annually';
  payoutDayOfMonth: number;
}

export interface PeriodSummary {
  period: BalancePeriod;
  totalGrossIncome: number;
  totalTaxes: number;
  totalPayrollDeductions: number;
  totalNetPayIncome: number; // net paychecks + recurring net bonuses
  totalPaidOutYield: number;
  totalIncome: number; // totalNetPayIncome + totalPaidOutYield
  totalExpenses: number;
  fixedExpenses: number;
  variableExpenses: number;
  totalTakeHomeAssetTransfers: number;
  totalPayrollAssetContributions: number;
  totalEmployerMatches: number;
  totalReinvestedYield: number;
  overallBalance: number; // totalIncome - totalExpenses - totalTakeHomeAssetTransfers
  accessibleAssetsTotal: number; // Savings + Investing + Other
  retirementAssetsTotal: number; // Retirement
  totalAssetsAll: number;
  derivedYields: DerivedYieldEntry[];
}

export type CashFlowEventType = 'income' | 'bonus' | 'yield' | 'expense' | 'transfer';

export interface CashFlowEvent {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  subtitle: string;
  type: CashFlowEventType;
  amount: number; // positive for cash inflows, negative for expenses and take-home transfers
  runningBalance: number;
  sourceId: string;
  linkedAssetId?: string;
  isNegativeBalance: boolean;
}

export interface CashFlowResult {
  startDate: string;
  endDate: string;
  startingBalance: number;
  endingBalance: number;
  lowestBalance: number;
  lowestBalanceDate: string | null;
  shortageEventCount: number;
  events: CashFlowEvent[];
}
