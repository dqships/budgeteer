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
  startDate?: string; // YYYY-MM-DD earliest auto-record date in History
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

export type ExpenseCategory =
  | 'general'
  | 'housing'
  | 'auto'
  | 'credit_card_purchase'
  | 'debt_payment';

export type HousingMode = 'rent' | 'mortgage';
export type AutoPaymentMode = 'loan' | 'lease';

export interface ExpenseItem {
  id: string;
  name: string;
  kind: ExpenseKind;
  category?: ExpenseCategory;
  housingMode?: HousingMode;
  autoMode?: AutoPaymentMode;
  amount: number;
  frequency: ExpenseFrequency;
  dayOfWeek?: number;
  dayOfMonth?: number;
  monthOfYear?: number; // 1 - 12 for annually
  anchorDate?: string; // YYYY-MM-DD
  startDate?: string; // YYYY-MM-DD earliest auto-record date in History
  customIntervalDays?: number;
  // Optional debt / property / credit card links (by ID)
  linkedDebtId?: string;
  linkedPropertyAssetId?: string;
  chargedToDebtId?: string; // Credit card expense: raises linked credit card debt instead of lowering Cash
  // Payment breakdown for loans/mortgages (payments lower principal, not interest/escrow/insurance/fees)
  escrowAmount?: number;
  insuranceAmount?: number;
  feesAmount?: number;
  principalOverride?: number;
  breakdownProvided?: boolean;
  isActive: boolean;
  notes?: string;
}

export type AssetType = 'savings' | 'retirement' | 'investing' | 'property' | 'other';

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
  balance: number; // anchor balance at balanceDate
  balanceDate: string; // YYYY-MM-DD
  balanceUpdatedAt?: string; // ISO timestamp for same-day sequencing
  linkedDebtId?: string; // optional mortgage / auto loan link for 'property' assets
  targetAmount?: number;
  targetDate?: string;
  // Take-home contributions (transfers from net pay, NOT payroll deductions)
  autoContributionEnabled: boolean;
  contributionMethod: SavingsContributionMethod;
  percentageValue: number; // 0 - 100 of net take-home
  fixedAmount: number;
  fixedCadence: SavingsFixedCadence;
  transferDayOfMonth: number; // 1 - 31
  startDate?: string; // YYYY-MM-DD
  yieldConfig?: AssetYieldConfig;
  transactions: AssetTransaction[];
  isActive: boolean;
}

export interface CashAccountConfig {
  id: string;
  name: string;
  balance: number; // anchor starting/corrected balance at balanceDate
  balanceDate: string; // YYYY-MM-DD
  balanceUpdatedAt?: string; // ISO timestamp for same-day sequencing
}

export type DebtCategory =
  | 'personal'
  | 'auto'
  | 'mortgage'
  | 'student'
  | 'credit_card'
  | 'medical'
  | 'other';

export interface DebtAccount {
  id: string;
  name: string;
  category: DebtCategory;
  balance: number; // stored >= 0; rendered as negative (-$X)
  balanceDate: string; // YYYY-MM-DD
  balanceUpdatedAt?: string;
  apr?: number; // optional annual percentage rate (%)
  minimumPayment?: number;
  dueDayOfMonth?: number; // 1 - 31
  linkedAssetId?: string; // optional Property asset ID (car / home)
  isActive: boolean;
  notes?: string;
}

export type HistoryEntryType =
  | 'paycheck'
  | 'income' // bonuses, paid yield, other income
  | 'expense'
  | 'contribution'
  | 'debt_payment'
  | 'new_debt'
  | 'balance_correction';

export type HistoryEntryStatus = 'scheduled' | 'confirmed' | 'edited' | 'skipped';

export interface HistoryEntry {
  id: string;
  occurrenceKey?: string;
  date: string; // YYYY-MM-DD
  type: HistoryEntryType;
  status: HistoryEntryStatus;
  title: string;
  subtitle?: string;
  amount: number; // unsigned dollar magnitude for display
  cashDelta: number; // signed Cash/Checking movement (+ inflow, - outflow, 0 for payroll ded or CC purchase)
  assetDelta?: number; // optional explicit signed Asset balance change (+ deposit/match, - withdrawal)
  sourceType?: 'income' | 'bonus' | 'yield' | 'expense' | 'asset' | 'debt' | 'cash' | 'manual';
  sourceId?: string;
  linkedAssetId?: string;
  linkedDebtId?: string;
  employerMatchAmount?: number; // credited to linkedAssetId only
  isFromPaycheck?: boolean;
  isEstimated?: boolean; // estimated yield OR missing-APR/breakdown debt balance
  isCreditCardPurchase?: boolean; // raises linkedDebtId without reducing Cash/Checking
  principalAmount?: number;
  interestAmount?: number;
  escrowAmount?: number;
  feesAmount?: number;
  previousBalance?: number;
  newBalance?: number;
  createdAt: string; // ISO timestamp
}

export type BalancePeriod = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';
export type OverviewViewMode = 'net_worth' | 'cash_flow';
export type CashFlowHorizon = 'this_month' | 'next_30' | 'next_60' | 'next_90';

export interface FinanceState {
  schemaVersion: number;
  startingBalance: number; // retained in sync with cashAccount.balance for compatibility
  cashAccount: CashAccountConfig;
  overviewView: OverviewViewMode;
  selectedPeriod: BalancePeriod;
  cashFlowHorizon: CashFlowHorizon;
  incomes: IncomeSource[];
  expenses: ExpenseItem[];
  assets: AssetAccount[];
  debts: DebtAccount[];
  historyEntries: HistoryEntry[];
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

export interface DerivedSavingsExpenseItem {
  id: string;
  assetId: string;
  assetName: string;
  assetType: AssetType;
  sourceKind: 'take_home_transfer' | 'payroll_deduction';
  isFromPaycheck: boolean;
  sourceIncomeName?: string;
  scheduleDescription: string;
  periodAmount: number;
  employerMatchPeriodAmount: number;
  isActive: boolean;
}

export interface LiveAssetSnapshot {
  assetId: string;
  liveBalance: number;
  anchorBalance: number;
  balanceDate: string;
}

export interface LiveDebtSnapshot {
  debtId: string;
  liveBalance: number; // >= 0 (rendered negative in UI)
  anchorBalance: number;
  balanceDate: string;
  isPaidOff: boolean;
  isEstimate: boolean;
}

export interface NetWorthSummary {
  asOfDate: string;
  cashBalance: number;
  savingsInvestingOtherTotal: number;
  accessibleAssetsTotal: number; // Cash/Checking + Savings + Investing + Other
  propertyAssetsTotal: number; // Property
  retirementAssetsTotal: number; // Retirement (shown separately)
  totalAssets: number; // Accessible + Property + Retirement
  totalDebts: number; // >= 0 (displayed as negative)
  netWorth: number; // totalAssets - totalDebts
  hasEstimatedDebts: boolean;
  assetSnapshots: Record<string, LiveAssetSnapshot>;
  debtSnapshots: Record<string, LiveDebtSnapshot>;
}

export interface PeriodSummary {
  period: BalancePeriod;
  totalGrossIncome: number;
  totalTaxes: number;
  totalPayrollDeductions: number;
  totalNetPayIncome: number; // net paychecks + recurring net bonuses
  totalPaidOutYield: number;
  totalIncome: number; // totalNetPayIncome + totalPaidOutYield
  totalExpenses: number; // fixed + variable + take-home Savings & Investing transfers
  fixedExpenses: number;
  variableExpenses: number;
  totalTakeHomeAssetTransfers: number; // included inside totalExpenses under "Savings & Investing"
  totalPayrollAssetContributions: number; // shown in Savings & Investing marked "From paycheck", NOT subtracted again
  totalEmployerMatches: number; // adds to Asset only
  totalReinvestedYield: number;
  overallBalance: number; // totalIncome - totalExpenses
  accessibleAssetsTotal: number; // live Cash + Savings + Investing + Other
  propertyAssetsTotal: number;
  retirementAssetsTotal: number; // live Retirement
  totalAssetsAll: number;
  totalDebtsAll: number;
  netWorth: number;
  derivedYields: DerivedYieldEntry[];
  savingsInvestingExpenseItems: DerivedSavingsExpenseItem[];
}
