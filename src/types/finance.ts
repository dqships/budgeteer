export type IncomeFrequency =
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'custom';

export type HourlyPayCadence = 'weekly' | 'biweekly' | 'monthly';

export type CustomScheduleMode = 'interval' | 'monthDays';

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
  // Tax withholding (optional; blank or 0 = no tax deducted)
  taxState?: string; // '' or 2-letter US state code
  taxPerPaycheck?: number; // exact dollar amount withheld per payment/paycheck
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

export type SavingsContributionMethod = 'percentage' | 'fixed';
export type SavingsFixedCadence = 'per_paycheck' | 'weekly' | 'biweekly' | 'monthly';

export interface SavingsTransaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: 'deposit' | 'withdrawal';
  amount: number;
  note?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentSaved: number;
  targetDate?: string;
  autoEnabled: boolean; // true = automatic paycheck/schedule distributions; false = manual add/remove only
  contributionMethod: SavingsContributionMethod;
  percentageValue: number; // 0 - 100
  fixedAmount: number;
  fixedCadence: SavingsFixedCadence;
  transferDayOfMonth: number; // 1 - 31
  transactions: SavingsTransaction[];
  isActive: boolean;
}

export type BalancePeriod = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annually';

export type CashFlowHorizon = 'this_month' | 'next_30' | 'next_60' | 'next_90';

export interface FinanceState {
  startingBalance: number;
  selectedPeriod: BalancePeriod;
  cashFlowHorizon: CashFlowHorizon;
  incomes: IncomeSource[];
  expenses: ExpenseItem[];
  savingsGoals: SavingsGoal[];
  updatedAt: string;
}

export interface PeriodSummary {
  period: BalancePeriod;
  totalGrossIncome: number;
  totalTaxes: number;
  totalIncome: number; // net take-home income after taxes
  totalExpenses: number;
  fixedExpenses: number;
  variableExpenses: number;
  totalSavings: number;
  overallBalance: number;
  savingsBreakdown: {
    goalId: string;
    name: string;
    periodAmount: number;
  }[];
}

export type CashFlowEventType = 'income' | 'expense' | 'savings';

export interface CashFlowEvent {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  subtitle: string;
  type: CashFlowEventType;
  amount: number; // positive for net income, negative for expense/savings
  runningBalance: number;
  sourceId: string;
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
