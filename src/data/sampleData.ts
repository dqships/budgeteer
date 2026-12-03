import { FinanceState } from '../types/finance';

function getCurrentMonthAnchor(day: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(Math.min(day, 28)).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSampleFinanceState(): FinanceState {
  return {
    schemaVersion: 2,
    startingBalance: 0,
    selectedPeriod: 'monthly',
    cashFlowHorizon: 'this_month',
    incomes: [
      {
        id: 'inc-primary',
        name: 'Primary Job (1st & 15th)',
        frequency: 'custom',
        amount: 1500,
        customMode: 'monthDays',
        customMonthDays: [1, 15],
        taxConfig: {
          enabled: false,
          taxYear: 2026,
          stateCode: '',
          filingStatus: 'single',
        },
        deductions: [],
        bonuses: [],
        isActive: true,
        notes: 'Two $1,500 paychecks per month',
      },
    ],
    expenses: [
      {
        id: 'exp-rent',
        name: 'Rent',
        kind: 'fixed',
        amount: 1000,
        frequency: 'monthly',
        dayOfMonth: 2,
        isActive: true,
      },
      {
        id: 'exp-car',
        name: 'Car Payment',
        kind: 'fixed',
        amount: 350,
        frequency: 'monthly',
        dayOfMonth: 4,
        isActive: true,
      },
      {
        id: 'exp-insurance',
        name: 'Auto Insurance',
        kind: 'fixed',
        amount: 150,
        frequency: 'monthly',
        dayOfMonth: 6,
        isActive: true,
      },
      {
        id: 'exp-phone',
        name: 'Phone Bill',
        kind: 'fixed',
        amount: 100,
        frequency: 'monthly',
        dayOfMonth: 8,
        isActive: true,
      },
      {
        id: 'exp-gas',
        name: 'Gas & Transit',
        kind: 'variable',
        amount: 100,
        frequency: 'monthly',
        dayOfMonth: 10,
        isActive: true,
      },
      {
        id: 'exp-groceries',
        name: 'Groceries',
        kind: 'variable',
        amount: 200,
        frequency: 'monthly',
        dayOfMonth: 12,
        isActive: true,
      },
      {
        id: 'exp-utilities',
        name: 'Utilities & Essentials',
        kind: 'variable',
        amount: 300,
        frequency: 'monthly',
        dayOfMonth: 20,
        isActive: true,
      },
    ],
    assets: [
      {
        id: 'sav-emergency',
        name: 'Emergency Fund',
        type: 'savings',
        balance: 1200,
        balanceDate: getCurrentMonthAnchor(1),
        targetAmount: 6000,
        targetDate: '',
        autoContributionEnabled: true,
        contributionMethod: 'percentage',
        percentageValue: 10,
        fixedAmount: 150,
        fixedCadence: 'per_paycheck',
        transferDayOfMonth: 25,
        transactions: [],
        isActive: true,
      },
    ],
    dismissedDuplicateYieldIncomeIds: [],
    updatedAt: getCurrentMonthAnchor(1),
  };
}

export function createEmptyFinanceState(): FinanceState {
  return {
    schemaVersion: 2,
    startingBalance: 0,
    selectedPeriod: 'monthly',
    cashFlowHorizon: 'this_month',
    incomes: [],
    expenses: [],
    assets: [],
    dismissedDuplicateYieldIncomeIds: [],
    updatedAt: new Date().toISOString(),
  };
}
