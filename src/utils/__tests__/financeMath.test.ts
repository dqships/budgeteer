import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAssetYieldMetrics,
  calculatePeriodSummary,
  computeLoanPaymentSplit,
  computeNetWorthSummary,
  findPotentialDuplicateYieldIncomes,
  getIncomePaycheckAmount,
  getIncomePaycheckGross,
  getIncomePaychecksPerYear,
  syncHistoryEntries,
} from '../financeMath';
import { calculateBonusNetAmount, calculatePaycheckBreakdown } from '../taxEngine';
import { ALL_STATE_CODES_SORTED, STATE_TAX_TABLES } from '../taxTables';
import { migrateFinanceState } from '../storage';
import { createSampleFinanceState } from '../../data/sampleData';
import {
  AssetAccount,
  DebtAccount,
  FinanceState,
  IncomeSource,
  PayrollDeduction,
} from '../../types/finance';

function makeBaseState(overrides?: Partial<FinanceState>): FinanceState {
  const cashBal = overrides?.startingBalance ?? overrides?.cashAccount?.balance ?? 1000;
  return {
    schemaVersion: 3,
    startingBalance: cashBal,
    cashAccount: {
      id: 'cash-checking',
      name: 'Cash / Checking',
      balance: cashBal,
      balanceDate: '2026-03-01',
    },
    overviewView: 'net_worth',
    selectedPeriod: 'monthly',
    cashFlowHorizon: 'this_month',
    incomes: [],
    expenses: [],
    assets: [],
    debts: [],
    historyEntries: [],
    dismissedDuplicateYieldIncomeIds: [],
    updatedAt: '2026-03-01T00:00:00.000Z',
    ...overrides,
  };
}

test('Pay frequencies compute accurate paychecks/year and paycheck gross', () => {
  const hourly: IncomeSource = {
    id: 'inc-h',
    name: 'Hourly',
    frequency: 'hourly',
    amount: 0,
    hourlyRate: 30,
    hoursPerWeek: 40,
    hourlyPayCadence: 'biweekly',
    isActive: true,
  };
  assert.equal(getIncomePaychecksPerYear(hourly), 26);
  assert.equal(getIncomePaycheckGross(hourly), 2400);

  const daily: IncomeSource = {
    id: 'inc-d',
    name: 'Daily',
    frequency: 'daily',
    amount: 200,
    daysPerWeek: 5,
    isActive: true,
  };
  assert.equal(getIncomePaychecksPerYear(daily), 260);
  assert.equal(getIncomePaycheckGross(daily), 200);

  const semiMonthly: IncomeSource = {
    id: 'inc-c',
    name: 'Semi-Monthly',
    frequency: 'custom',
    amount: 2000,
    customMode: 'monthDays',
    customMonthDays: [1, 15],
    isActive: true,
  };
  assert.equal(getIncomePaychecksPerYear(semiMonthly), 24);
  assert.equal(getIncomePaycheckGross(semiMonthly), 2000);
});

test('Tax engine handles no-tax (TX, WA + PFML/Cares), flat (PA + 401k + Philly), graduated (CA/NY/NJ), and unknown state fallback (ZZ)', () => {
  const tx = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'TX',
      filingStatus: 'single',
    },
  });
  assert.equal(tx.stateSupportStatus, 'no_tax');
  assert.equal(tx.taxes.state, 0);
  assert.equal(tx.taxes.statePayroll, 0);
  assert.ok(tx.taxes.federal > 0);
  assert.equal(tx.taxes.socialSecurity, Math.round(4000 * 0.062 * 100) / 100);
  assert.equal(tx.taxes.medicare, Math.round(4000 * 0.0145 * 100) / 100);

  const waNoCares = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'WA',
      filingStatus: 'single',
      waCaresOptIn: false,
    },
  });
  const waWithCares = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'WA',
      filingStatus: 'single',
      waCaresOptIn: true,
    },
  });
  assert.equal(waNoCares.stateSupportStatus, 'no_tax');
  assert.equal(waNoCares.taxes.state, 0);
  assert.ok(waNoCares.taxes.statePayroll > 0);
  assert.ok(waWithCares.taxes.statePayroll > waNoCares.taxes.statePayroll);

  const pa401k: PayrollDeduction = {
    id: 'd-401k',
    name: 'Traditional 401(k)',
    category: 'retirement_traditional',
    amountType: 'fixed',
    amount: 500,
    frequency: 'per_paycheck',
    isActive: true,
  };
  const pa = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 24,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'PA',
      filingStatus: 'single',
      localCode: 'PHILA_RES',
    },
    deductions: [pa401k],
  });
  assert.equal(pa.preTaxFederalDeductions, 500);
  assert.equal(pa.preTaxStateDeductions, 0);
  assert.equal(pa.taxes.state, Math.round(5000 * 0.0307 * 100) / 100);
  assert.equal(pa.taxes.local, Math.round(5000 * 0.03735 * 100) / 100);

  const caHsa: PayrollDeduction = {
    id: 'd-hsa',
    name: 'HSA',
    category: 'hsa',
    amountType: 'fixed',
    amount: 200,
    frequency: 'per_paycheck',
    isActive: true,
  };
  const ca = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 24,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'CA',
      filingStatus: 'single',
    },
    deductions: [caHsa],
  });
  assert.equal(ca.stateSupportStatus, 'supported');
  assert.equal(ca.preTaxFederalDeductions, 200);
  assert.equal(ca.preTaxStateDeductions, 0);
  assert.equal(ca.preTaxFicaDeductions, 200);
  assert.equal(ca.taxes.statePayroll, Math.round(4800 * 0.013 * 100) / 100);

  const nyc = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 24,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'NY',
      filingStatus: 'single',
      localCode: 'NYC',
    },
  });
  assert.equal(nyc.stateSupportStatus, 'supported');
  assert.ok(nyc.taxes.state > 0);
  assert.ok(nyc.taxes.local > 0);
  assert.ok(nyc.taxes.statePayroll > 0);

  const nj = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'NJ',
      filingStatus: 'single',
    },
  });
  assert.equal(nj.taxes.statePayroll, Math.round(((43300 * 0.0042) / 26) * 100) / 100);

  const zz = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'ZZ',
      filingStatus: 'single',
    },
  });
  assert.equal(zz.stateSupportStatus, 'unsupported');
  assert.equal(zz.taxes.state, 0);
  assert.ok(zz.unsupportedReasons.length > 0);
});

test('All 50 states + DC are fully supported across 2025 and 2026 with statutory rules (zero unsupported states)', () => {
  assert.equal(ALL_STATE_CODES_SORTED.length, 51);
  for (const year of [2025, 2026] as const) {
    for (const st of ALL_STATE_CODES_SORTED) {
      const rule = STATE_TAX_TABLES[year][st.code];
      assert.ok(rule, `Missing rule for ${st.code} in ${year}`);
      assert.notEqual(rule.supportStatus, 'unsupported', `${st.code} should not be unsupported in ${year}`);

      const res = calculatePaycheckBreakdown({
        grossPaycheck: 4000,
        paychecksPerYear: 26,
        taxConfig: {
          enabled: true,
          taxYear: year,
          stateCode: st.code,
          filingStatus: 'single',
        },
      });
      assert.equal(res.unsupportedReasons.length, 0, `${st.code} ${year} flagged unsupported`);
      if (rule.supportStatus === 'no_tax') {
        assert.equal(res.taxes.state, 0);
      } else {
        assert.ok(res.taxes.state > 0, `Expected positive state tax for ${st.code} in ${year} at $104k`);
      }
    }
  }
});

test('Special state rules: AL fed tax deduction, MD exemption phaseout + county base, UT credit, AR high-income table, SC/RI/ME/WV/VT year diffs', () => {
  const al = calculatePaycheckBreakdown({
    grossPaycheck: 2000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'AL', filingStatus: 'single' },
  });
  assert.equal(al.stateSupportStatus, 'supported');
  assert.ok(al.taxes.state < 85 && al.taxes.state > 75);

  const mdLow = calculatePaycheckBreakdown({
    grossPaycheck: 4500,
    paychecksPerYear: 24,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'MD',
      filingStatus: 'single',
      localCode: 'MD_320',
    },
  });
  assert.equal(mdLow.taxes.local, Math.round(((103000 * 0.032) / 24) * 100) / 100);

  const mdHigh = calculatePaycheckBreakdown({
    grossPaycheck: 8000,
    paychecksPerYear: 24,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'MD',
      filingStatus: 'single',
      localCode: 'MD_ANNE_ARUNDEL',
    },
  });
  assert.equal(
    mdHigh.taxes.local,
    Math.round(((50000 * 0.027 + 138600 * 0.0294) / 24) * 100) / 100
  );

  const utLow = calculatePaycheckBreakdown({
    grossPaycheck: 600,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'UT', filingStatus: 'single' },
  });
  assert.equal(utLow.taxes.state, 0);

  const ut2025 = calculatePaycheckBreakdown({
    grossPaycheck: 3000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'UT', filingStatus: 'single' },
  });
  const ut2026 = calculatePaycheckBreakdown({
    grossPaycheck: 3000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'UT', filingStatus: 'single' },
  });
  assert.ok(ut2026.taxes.state < ut2025.taxes.state);

  const arHigh2026 = calculatePaycheckBreakdown({
    grossPaycheck: 110000 / 12,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'AR', filingStatus: 'single' },
  });
  assert.equal(arHigh2026.taxes.state, Math.round((3869.71 / 12) * 100) / 100);

  const ri2025 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'RI', filingStatus: 'single' },
  });
  const ri2026 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'RI', filingStatus: 'single' },
  });
  assert.equal(ri2025.taxes.statePayroll, Math.round(((89200 * 0.013) / 26) * 100) / 100);
  assert.equal(ri2026.taxes.statePayroll, Math.round(((100000 * 0.011) / 26) * 100) / 100);

  const me2025 = calculatePaycheckBreakdown({
    grossPaycheck: 100000,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'ME', filingStatus: 'single' },
  });
  const me2026 = calculatePaycheckBreakdown({
    grossPaycheck: 100000,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'ME', filingStatus: 'single' },
  });
  assert.ok(me2026.taxes.state > me2025.taxes.state);

  const sc2025 = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'SC', filingStatus: 'single' },
  });
  const sc2026 = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'SC', filingStatus: 'single' },
  });
  assert.ok(sc2026.taxes.state < sc2025.taxes.state);

  const wv2025 = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'WV', filingStatus: 'single' },
  });
  const wv2026 = calculatePaycheckBreakdown({
    grossPaycheck: 5000,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'WV', filingStatus: 'single' },
  });
  assert.ok(wv2026.taxes.state < wv2025.taxes.state);
});

test('Social Security wage cap differs between 2025 and 2026, Additional Medicare applies above $200k, and overrides work', () => {
  const res2025 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'TX', filingStatus: 'single' },
  });
  const res2026 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'TX', filingStatus: 'single' },
  });

  assert.equal(res2025.taxes.socialSecurity, Math.round(((176100 * 0.062) / 26) * 100) / 100);
  assert.equal(res2026.taxes.socialSecurity, Math.round(((184500 * 0.062) / 26) * 100) / 100);
  const expectedMed = Math.round(((260000 * 0.0145 + 60000 * 0.009) / 26) * 100) / 100;
  assert.equal(res2026.taxes.medicare, expectedMed);

  const overriddenLine = calculatePaycheckBreakdown({
    grossPaycheck: 3000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'TX',
      filingStatus: 'single',
      overrides: { federal: 250 },
    },
  });
  assert.equal(overriddenLine.taxes.federal, 250);
  assert.equal(overriddenLine.wasOverridden, true);
  assert.equal(overriddenLine.isEstimate, true);

  const overriddenNet = calculatePaycheckBreakdown({
    grossPaycheck: 3000,
    paychecksPerYear: 26,
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'TX',
      filingStatus: 'single',
      overrides: { netPay: 2222.22 },
    },
  });
  assert.equal(overriddenNet.finalNetPay, 2222.22);
  assert.equal(overriddenNet.isEstimate, false);
});

test('All deduction categories apply exact pre/post-tax rules and start/end date gating', () => {
  const deductions: PayrollDeduction[] = [
    {
      id: 'd1',
      name: 'Trad 401k',
      category: 'retirement_traditional',
      amountType: 'fixed',
      amount: 300,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd2',
      name: 'Roth 401k',
      category: 'retirement_roth',
      amountType: 'fixed',
      amount: 100,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd3',
      name: 'Health',
      category: 'health_insurance',
      amountType: 'fixed',
      amount: 150,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd4',
      name: 'HSA',
      category: 'hsa',
      amountType: 'fixed',
      amount: 100,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd5',
      name: 'FSA',
      category: 'fsa',
      amountType: 'fixed',
      amount: 50,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd6',
      name: 'Child Support',
      category: 'child_support',
      amountType: 'fixed',
      amount: 200,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd7',
      name: 'Garnishment',
      category: 'garnishment',
      amountType: 'fixed',
      amount: 80,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd8',
      name: 'Union Dues',
      category: 'union_dues',
      amountType: 'fixed',
      amount: 40,
      frequency: 'per_paycheck',
      isActive: true,
    },
    {
      id: 'd9',
      name: 'Future Custom',
      category: 'custom',
      amountType: 'fixed',
      amount: 60,
      frequency: 'per_paycheck',
      startDate: '2026-06-01',
      customPreTaxFederal: true,
      customPreTaxState: false,
      customPreTaxFica: false,
      isActive: true,
    },
  ];

  const beforeJune = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'IL', filingStatus: 'single' },
    deductions,
    asOfDateIso: '2026-03-15',
  });
  assert.equal(beforeJune.preTaxFederalDeductions, 600);
  assert.equal(beforeJune.preTaxStateDeductions, 600);
  assert.equal(beforeJune.preTaxFicaDeductions, 300);
  assert.equal(beforeJune.postTaxDeductions, 420);

  const inJune = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'IL', filingStatus: 'single' },
    deductions,
    asOfDateIso: '2026-06-15',
  });
  assert.equal(inJune.preTaxFederalDeductions, 660);
  assert.equal(inJune.preTaxStateDeductions, 600);
});

test('Bonuses: one-time bonuses never repeat in PeriodSummary, appear once in History on exact date, and use supplemental rules', () => {
  const inc: IncomeSource = {
    id: 'inc-1',
    name: 'Job',
    frequency: 'monthly',
    amount: 5000,
    dayOfMonth: 1,
    startDate: '2026-03-01',
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'TX', filingStatus: 'single' },
    bonuses: [
      {
        id: 'bon-1',
        name: 'Signing Bonus',
        amount: 2000,
        kind: 'one_time',
        date: '2026-03-15',
        useSupplementalWithholding: true,
        isActive: true,
      },
      {
        id: 'bon-2',
        name: 'Monthly Commission',
        amount: 1000,
        kind: 'recurring',
        date: '2026-03-20',
        recurringFrequency: 'monthly',
        useSupplementalWithholding: true,
        isActive: true,
      },
    ],
    isActive: true,
  };

  const bonusCalc = calculateBonusNetAmount({
    bonus: inc.bonuses![0],
    annualBaseWages: 60000,
    taxConfig: inc.taxConfig,
  });
  assert.equal(bonusCalc.tax, 593);
  assert.equal(bonusCalc.net, 1407);

  const state = makeBaseState({ incomes: [inc] });
  const summary = calculatePeriodSummary(state, '2026-03-25');
  const paycheckNet = getIncomePaycheckAmount(inc);
  const recurringBonusNet = calculateBonusNetAmount({
    bonus: inc.bonuses![1],
    annualBaseWages: 60000,
    taxConfig: inc.taxConfig,
  }).net;

  // One-time bonus MUST NOT be in recurring monthly summary
  assert.equal(summary.totalNetPayIncome, Math.round((paycheckNet + recurringBonusNet) * 100) / 100);

  // Through 2026-03-25: both signing bonus (03-15) and commission (03-20) recorded once
  const marchEntries = syncHistoryEntries(state, '2026-03-25');
  const marchBonuses = marchEntries.filter((e) => e.sourceType === 'bonus');
  assert.equal(marchBonuses.length, 2);
  assert.equal(marchBonuses[0].date, '2026-03-15');
  assert.equal(marchBonuses[0].amount, 1407);

  // Sync through 2026-04-25: only recurring commission repeats in April, NEVER one-time signing bonus
  const aprilEntries = syncHistoryEntries(
    { ...state, historyEntries: marchEntries },
    '2026-04-25'
  );
  const aprilSigning = aprilEntries.filter((e) => e.occurrenceKey?.startsWith('bon:bon-1:'));
  const aprilComm = aprilEntries.filter((e) => e.occurrenceKey?.startsWith('bon:bon-2:'));
  assert.equal(aprilSigning.length, 1);
  assert.equal(aprilComm.length, 2);
});

test('Asset linking prevents double counting in Expenses & Cash, keeps employer match asset-only, and separates Accessible vs Retirement', () => {
  const retirementAsset: AssetAccount = {
    id: 'asset-401k',
    name: 'Employer 401(k)',
    type: 'retirement',
    balance: 25000,
    balanceDate: '2026-03-01',
    autoContributionEnabled: false,
    contributionMethod: 'fixed',
    percentageValue: 0,
    fixedAmount: 0,
    fixedCadence: 'per_paycheck',
    transferDayOfMonth: 25,
    transactions: [],
    isActive: true,
  };
  const savingsAsset: AssetAccount = {
    id: 'asset-sav',
    name: 'HYSA',
    type: 'savings',
    balance: 10000,
    balanceDate: '2026-03-01',
    autoContributionEnabled: true,
    contributionMethod: 'fixed',
    percentageValue: 0,
    fixedAmount: 300,
    fixedCadence: 'monthly',
    transferDayOfMonth: 25,
    startDate: '2026-03-01',
    transactions: [],
    isActive: true,
  };

  const inc: IncomeSource = {
    id: 'inc-job',
    name: 'Day Job',
    frequency: 'monthly',
    amount: 5000,
    dayOfMonth: 1,
    startDate: '2026-03-01',
    taxConfig: { enabled: false, taxYear: 2026, stateCode: '', filingStatus: 'single' },
    deductions: [
      {
        id: 'ded-401k',
        name: '401k',
        category: 'retirement_traditional',
        amountType: 'fixed',
        amount: 500,
        frequency: 'per_paycheck',
        linkedAssetId: 'asset-401k',
        employerMatchType: 'fixed',
        employerMatchAmount: 250,
        isActive: true,
      },
    ],
    isActive: true,
  };

  const state = makeBaseState({
    startingBalance: 1000,
    incomes: [inc],
    expenses: [
      {
        id: 'exp-rent',
        name: 'Housing',
        kind: 'fixed',
        category: 'housing',
        housingMode: 'rent',
        amount: 1500,
        frequency: 'monthly',
        dayOfMonth: 5,
        startDate: '2026-03-01',
        isActive: true,
      },
    ],
    assets: [retirementAsset, savingsAsset],
  });

  // Sync history up through 2026-03-31 (all March items occur cleanly on 03-01, 03-05, 03-25)
  const syncedState: FinanceState = {
    ...state,
    historyEntries: syncHistoryEntries(state, '2026-03-31'),
  };

  const summary = calculatePeriodSummary(syncedState, '2026-03-31');
  assert.equal(summary.totalNetPayIncome, 4500);
  assert.equal(summary.totalPayrollAssetContributions, 500);
  assert.equal(summary.totalEmployerMatches, 250);
  assert.equal(summary.totalTakeHomeAssetTransfers, 300);

  // Contributions in Expenses includes BOTH take-home transfer ($300) and "From paycheck" 401k ($500)
  assert.equal(summary.savingsInvestingExpenseItems.length, 2);
  const fromPaycheckItem = summary.savingsInvestingExpenseItems.find((i) => i.isFromPaycheck);
  const takeHomeItem = summary.savingsInvestingExpenseItems.find((i) => !i.isFromPaycheck);
  assert.equal(fromPaycheckItem?.periodAmount, 500);
  assert.equal(fromPaycheckItem?.employerMatchPeriodAmount, 250);
  assert.equal(takeHomeItem?.periodAmount, 300);

  // Period totalExpenses = 1500 rent + 300 take-home transfer = 1800 ("From paycheck" 500 NOT subtracted twice!)
  assert.equal(summary.totalExpenses, 1800);
  // Cash flow = 4500 income - 1800 expenses = 2700
  assert.equal(summary.overallBalance, 2700);

  // Live Cash Balance after March = 1000 + 4500 - 1500 - 300 = 3700
  const nw = computeNetWorthSummary(syncedState, '2026-03-31');
  assert.equal(nw.cashBalance, 3700);
  // HYSA received $300 -> 10,300; Accessible = Cash 3700 + HYSA 10300 = 14000
  assert.equal(nw.assetSnapshots['asset-sav'].liveBalance, 10300);
  assert.equal(nw.accessibleAssetsTotal, 14000);
  // 401k received $500 employee + $250 match -> 25,750
  assert.equal(nw.assetSnapshots['asset-401k'].liveBalance, 25750);
  assert.equal(nw.retirementAssetsTotal, 25750);
  // Raw anchor asset object never mutated directly by projections
  assert.equal(retirementAsset.balance, 25000);
});

test('Example check: $1,000 cash then $200 moved to savings leaves Net Worth at $1,000 and records $200 in Expenses & History', () => {
  const savings: AssetAccount = {
    id: 'asset-emerg',
    name: 'Emergency Fund',
    type: 'savings',
    balance: 0,
    balanceDate: '2026-03-01',
    autoContributionEnabled: true,
    contributionMethod: 'fixed',
    percentageValue: 0,
    fixedAmount: 200,
    fixedCadence: 'monthly',
    transferDayOfMonth: 15,
    startDate: '2026-03-01',
    transactions: [],
    isActive: true,
  };

  const state = makeBaseState({
    cashAccount: {
      id: 'cash-checking',
      name: 'Cash / Checking',
      balance: 1000,
      balanceDate: '2026-03-01',
    },
    assets: [savings],
  });

  const synced: FinanceState = {
    ...state,
    historyEntries: syncHistoryEntries(state, '2026-03-20'),
  };

  const nw = computeNetWorthSummary(synced, '2026-03-20');
  const summary = calculatePeriodSummary(synced, '2026-03-20');

  assert.equal(nw.cashBalance, 800);
  assert.equal(nw.assetSnapshots['asset-emerg'].liveBalance, 200);
  assert.equal(nw.totalDebts, 0);
  // Net worth stays $1,000!
  assert.equal(nw.netWorth, 1000);
  // Appears in Expenses ("Savings & Investing") and History
  assert.equal(summary.totalExpenses, 200);
  assert.equal(summary.savingsInvestingExpenseItems.length, 1);
  assert.equal(summary.savingsInvestingExpenseItems[0].periodAmount, 200);
  assert.equal(synced.historyEntries.length, 1);
  assert.equal(synced.historyEntries[0].type, 'contribution');
  assert.equal(synced.historyEntries[0].amount, 200);
});

test('Cash balanceDate cutoff ignores prior entries and Net Worth ignores pure cash-flow income/expenses totals', () => {
  const state = makeBaseState({
    cashAccount: {
      id: 'cash-checking',
      name: 'Cash / Checking',
      balance: 1000,
      balanceDate: '2026-03-10',
    },
    incomes: [
      {
        id: 'inc-1',
        name: 'Job',
        frequency: 'monthly',
        amount: 4000,
        dayOfMonth: 5, // Before March 10!
        startDate: '2026-03-01',
        isActive: true,
      },
    ],
    expenses: [
      {
        id: 'exp-1',
        name: 'Utilities',
        kind: 'fixed',
        amount: 200,
        frequency: 'monthly',
        dayOfMonth: 15, // After March 10!
        startDate: '2026-03-01',
        isActive: true,
      },
    ],
  });

  const synced: FinanceState = {
    ...state,
    historyEntries: syncHistoryEntries(state, '2026-03-20'),
  };

  const nw = computeNetWorthSummary(synced, '2026-03-20');
  // 03-05 paycheck ignored because 03-05 < balanceDate (03-10); 03-15 $200 expense reduces Cash to $800
  assert.equal(nw.cashBalance, 800);
  // Income ($4000) is NOT added directly on top of netWorth; netWorth is strictly totalAssets - totalDebts
  assert.equal(nw.netWorth, 800);

  const summary = calculatePeriodSummary(synced, '2026-03-20');
  assert.equal(summary.totalIncome, 4000);
  assert.equal(summary.totalExpenses, 200);
  assert.equal(summary.overallBalance, 3800);
  assert.equal(summary.netWorth, 800);
});

test('History hides future items, allows Confirm/Skip, and keeps recorded entries immutable when templates are edited', () => {
  const baseState = makeBaseState({
    cashAccount: {
      id: 'cash-checking',
      name: 'Cash / Checking',
      balance: 1000,
      balanceDate: '2026-03-01',
    },
    expenses: [
      {
        id: 'exp-phone',
        name: 'Phone Bill',
        kind: 'fixed',
        amount: 100,
        frequency: 'monthly',
        dayOfMonth: 10,
        startDate: '2026-03-01',
        isActive: true,
      },
      {
        id: 'exp-future',
        name: 'Insurance',
        kind: 'fixed',
        amount: 250,
        frequency: 'monthly',
        dayOfMonth: 28,
        startDate: '2026-03-01',
        isActive: true,
      },
    ],
  });

  // Sync as of March 15 -> only Phone Bill (March 10) materializes, Insurance (March 28) is future and hidden!
  const entries = syncHistoryEntries(baseState, '2026-03-15');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, 'Phone Bill');
  assert.equal(entries[0].status, 'scheduled');
  assert.equal(entries[0].amount, 100);

  const midState: FinanceState = { ...baseState, historyEntries: entries };
  assert.equal(computeNetWorthSummary(midState, '2026-03-15').cashBalance, 900);

  // Skip the March 10 bill -> cash returns to $1,000
  const skippedState: FinanceState = {
    ...midState,
    historyEntries: entries.map((e) => ({ ...e, status: 'skipped' })),
  };
  assert.equal(computeNetWorthSummary(skippedState, '2026-03-15').cashBalance, 1000);

  // Edit recurring Phone Bill template to $140 -> past March 10 entry MUST NOT rewrite to $140!
  const templateEditedState: FinanceState = {
    ...midState,
    expenses: midState.expenses.map((e) => (e.id === 'exp-phone' ? { ...e, amount: 140 } : e)),
  };
  const aprilEntries = syncHistoryEntries(templateEditedState, '2026-04-15');
  const marchPhone = aprilEntries.find((e) => e.occurrenceKey === 'exp:exp-phone:2026-03-10');
  const aprilPhone = aprilEntries.find((e) => e.occurrenceKey === 'exp:exp-phone:2026-04-10');
  assert.equal(marchPhone?.amount, 100);
  assert.equal(aprilPhone?.amount, 140);
});

test('Loans, Mortgages with Escrow/Insurance/Fees, Missing APR Estimates, Partial Final Payoff, and Auto-Stop', () => {
  // 1. Mortgage with escrow & insurance -> principal only reduces debt
  const mortgage: DebtAccount = {
    id: 'debt-mort',
    name: 'Home Mortgage',
    category: 'mortgage',
    balance: 240000,
    balanceDate: '2026-03-01',
    apr: 6, // 0.5%/month -> $1,200 first-month interest
    minimumPayment: 2000,
    isActive: true,
  };

  const mortSplit = computeLoanPaymentSplit({
    debt: mortgage,
    currentDebtBalance: 240000,
    scheduledPaymentAmount: 2000,
    frequency: 'monthly',
    escrowAmount: 350,
    insuranceAmount: 150,
    feesAmount: 50,
    isMortgage: true,
    breakdownProvided: true,
  });
  // Total = 2000; non-principal extras = 550 -> loan portion = 1450; interest = 1200 -> principal = 250
  assert.equal(mortSplit.interest, 1200);
  assert.equal(mortSplit.principal, 250);
  assert.equal(mortSplit.isEstimate, false);

  // Mortgage without breakdownProvided -> labeled Estimate
  const mortMissingBreakdown = computeLoanPaymentSplit({
    debt: mortgage,
    currentDebtBalance: 240000,
    scheduledPaymentAmount: 2000,
    frequency: 'monthly',
    isMortgage: true,
    breakdownProvided: false,
  });
  assert.equal(mortMissingBreakdown.isEstimate, true);

  // Loan with missing APR -> labeled Estimate
  const noAprLoan: DebtAccount = {
    id: 'debt-noapr',
    name: 'Personal Loan',
    category: 'personal',
    balance: 5000,
    balanceDate: '2026-03-01',
    isActive: true,
  };
  const noAprSplit = computeLoanPaymentSplit({
    debt: noAprLoan,
    currentDebtBalance: 5000,
    scheduledPaymentAmount: 400,
    frequency: 'monthly',
  });
  assert.equal(noAprSplit.isEstimate, true);

  // 2. Partial final payoff & automatic stop at $0
  const smallLoan: DebtAccount = {
    id: 'debt-car',
    name: 'Auto Loan',
    category: 'auto',
    balance: 300,
    balanceDate: '2026-03-01',
    apr: 0,
    minimumPayment: 450,
    isActive: true,
  };
  const loanState = makeBaseState({
    cashAccount: {
      id: 'cash-checking',
      name: 'Cash / Checking',
      balance: 2000,
      balanceDate: '2026-03-01',
    },
    debts: [smallLoan],
    expenses: [
      {
        id: 'exp-car',
        name: 'Car Payment',
        kind: 'fixed',
        category: 'auto',
        autoMode: 'loan',
        amount: 450,
        frequency: 'monthly',
        dayOfMonth: 15,
        startDate: '2026-03-01',
        linkedDebtId: 'debt-car',
        isActive: true,
      },
    ],
  });

  // Across March & April & May, balance starts at $300 and monthly payment is $450 -> ONLY March pays $300! April/May MUST stop!
  const entries = syncHistoryEntries(loanState, '2026-05-20');
  const carPayments = entries.filter((e) => e.linkedDebtId === 'debt-car');
  assert.equal(carPayments.length, 1);
  assert.equal(carPayments[0].amount, 300);
  assert.equal(carPayments[0].principalAmount, 300);
  assert.equal(carPayments[0].cashDelta, -300);

  const syncedLoanState: FinanceState = { ...loanState, historyEntries: entries };
  const nw = computeNetWorthSummary(syncedLoanState, '2026-05-20');
  assert.equal(nw.debtSnapshots['debt-car'].liveBalance, 0);
  assert.equal(nw.debtSnapshots['debt-car'].isPaidOff, true);
  assert.equal(nw.cashBalance, 1700);
});

test('Credit Cards: purchase is an expense that raises debt without changing Cash; card payment lowers Cash & debt without counting as 2nd expense', () => {
  const card: DebtAccount = {
    id: 'debt-cc',
    name: 'Visa Card',
    category: 'credit_card',
    balance: 200,
    balanceDate: '2026-03-01',
    apr: 20,
    isActive: true,
  };

  const state = makeBaseState({
    cashAccount: {
      id: 'cash-checking',
      name: 'Cash / Checking',
      balance: 1500,
      balanceDate: '2026-03-01',
    },
    debts: [card],
    expenses: [
      {
        id: 'exp-groceries',
        name: 'Groceries',
        kind: 'variable',
        category: 'general',
        amount: 150,
        frequency: 'monthly',
        dayOfMonth: 10,
        startDate: '2026-03-01',
        chargedToDebtId: 'debt-cc',
        isActive: true,
      },
      {
        id: 'exp-cc-pay',
        name: 'Visa Payment',
        kind: 'fixed',
        category: 'debt_payment',
        amount: 250,
        frequency: 'monthly',
        dayOfMonth: 20,
        startDate: '2026-03-01',
        linkedDebtId: 'debt-cc',
        isActive: true,
      },
    ],
  });

  const entries = syncHistoryEntries(state, '2026-03-25');
  const synced: FinanceState = { ...state, historyEntries: entries };

  const purchase = entries.find((e) => e.sourceId === 'exp-groceries');
  assert.equal(purchase?.type, 'expense');
  assert.equal(purchase?.isCreditCardPurchase, true);
  assert.equal(purchase?.cashDelta, 0);

  const cardPayment = entries.find((e) => e.sourceId === 'exp-cc-pay');
  assert.equal(cardPayment?.type, 'debt_payment');
  assert.equal(cardPayment?.cashDelta, -250);

  const nw = computeNetWorthSummary(synced, '2026-03-25');
  // Cash: 1500 - 250 payment = 1250
  assert.equal(nw.cashBalance, 1250);
  // Card debt: started 200 + 150 purchase - ~244.17 principal (250 - 5.83 interest at 20%/12 on 350) = 105.83
  assert.ok(nw.debtSnapshots['debt-cc'].liveBalance > 100 && nw.debtSnapshots['debt-cc'].liveBalance < 110);

  // Operating Expenses excludes the Visa Payment transfer so Groceries + Payment never double count!
  const summary = calculatePeriodSummary(synced, '2026-03-25');
  assert.equal(summary.variableExpenses, 150);
  assert.equal(summary.fixedExpenses, 0);
  assert.equal(summary.totalExpenses, 150);
});

test('Yield math distinguishes APY vs APR compounding, defaults stays_in_account out of cash flow, and detects duplicate yield incomes', () => {
  const hysaStays: AssetAccount = {
    id: 'asset-hysa',
    name: 'Ally HYSA',
    type: 'savings',
    balance: 10000,
    balanceDate: '2026-03-01',
    startDate: '2026-03-01',
    autoContributionEnabled: false,
    contributionMethod: 'percentage',
    percentageValue: 0,
    fixedAmount: 0,
    fixedCadence: 'per_paycheck',
    transferDayOfMonth: 25,
    yieldConfig: {
      enabled: true,
      annualRatePercent: 6,
      rateType: 'apr',
      compounding: 'monthly',
      payoutMode: 'stays_in_account',
      payoutFrequency: 'monthly',
      payoutDayOfMonth: 28,
    },
    transactions: [],
    isActive: true,
  };

  const staysMetrics = calculateAssetYieldMetrics(hysaStays, 'monthly');
  assert.equal(staysMetrics.effectiveApyPercent, 6.1678);
  assert.equal(staysMetrics.annualYieldAmount, 616.78);

  const stateStays = makeBaseState({ assets: [hysaStays] });
  const summaryStays = calculatePeriodSummary(stateStays, '2026-03-31');
  assert.equal(summaryStays.totalPaidOutYield, 0);
  assert.equal(summaryStays.totalReinvestedYield, staysMetrics.periodYieldAmount);
  assert.equal(summaryStays.totalIncome, 0);
  assert.equal(hysaStays.balance, 10000);

  assert.equal(syncHistoryEntries(stateStays, '2026-03-31').length, 0);

  const hysaPaidOut: AssetAccount = {
    ...hysaStays,
    yieldConfig: {
      ...hysaStays.yieldConfig!,
      payoutMode: 'paid_out',
    },
  };
  const paidMetrics = calculateAssetYieldMetrics(hysaPaidOut, 'monthly');
  assert.equal(paidMetrics.perPayoutAmount, 50);
  assert.equal(paidMetrics.annualYieldAmount, 600);

  const statePaidOut = makeBaseState({
    startingBalance: 1000,
    assets: [hysaPaidOut],
    incomes: [
      {
        id: 'inc-dup',
        name: 'Ally HYSA Interest',
        frequency: 'monthly',
        amount: 50,
        dayOfMonth: 28,
        isActive: true,
      },
    ],
  });
  const summaryPaid = calculatePeriodSummary(statePaidOut, '2026-03-31');
  assert.equal(summaryPaid.totalPaidOutYield, 50);

  const yieldHist = syncHistoryEntries(statePaidOut, '2026-03-31').filter(
    (e) => e.sourceType === 'yield'
  );
  assert.equal(yieldHist.length, 1);
  assert.equal(yieldHist[0].amount, 50);
  assert.equal(yieldHist[0].isEstimated, true);

  const dups = findPotentialDuplicateYieldIncomes(statePaidOut);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].income.id, 'inc-dup');
  assert.equal(dups[0].asset.id, 'asset-hysa');
});

test('migrateFinanceState migrates legacy v1/v2 data to schema v3 preserving Cash Account, Assets, Incomes, and Expenses', () => {
  const legacyRaw = {
    startingBalance: 500,
    selectedPeriod: 'biweekly',
    cashFlowHorizon: 'next_30',
    incomes: [
      {
        id: 'inc-old',
        name: 'Old Job',
        frequency: 'biweekly',
        amount: 2000,
        taxState: 'CA',
        taxPerPaycheck: 350,
        isActive: true,
      },
    ],
    expenses: [
      {
        id: 'exp-rent-old',
        name: 'Rent',
        kind: 'fixed',
        amount: 1400,
        frequency: 'monthly',
        dayOfMonth: 1,
        isActive: true,
      },
    ],
    savingsGoals: [
      {
        id: 'sav-old',
        name: 'Emergency Fund',
        targetAmount: 5000,
        currentSaved: 1250,
        autoEnabled: false,
        contributionMethod: 'fixed',
        percentageValue: 0,
        fixedAmount: 100,
        fixedCadence: 'per_paycheck',
        transferDayOfMonth: 15,
        transactions: [{ id: 't1', date: '2026-02-01', type: 'deposit', amount: 250 }],
        isActive: true,
      },
    ],
  };

  const migrated = migrateFinanceState(legacyRaw);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 3);
  assert.equal(migrated.cashAccount.balance, 500);
  assert.equal(migrated.overviewView, 'net_worth');
  assert.deepEqual(migrated.debts, []);
  assert.deepEqual(migrated.historyEntries, []);
  assert.equal(migrated.assets.length, 1);
  assert.equal(migrated.assets[0].name, 'Emergency Fund');
  assert.equal(migrated.assets[0].balance, 1250);
  assert.equal(migrated.assets[0].type, 'savings');
  assert.equal(migrated.assets[0].autoContributionEnabled, false);
  assert.equal(migrated.assets[0].transactions.length, 1);

  assert.equal(migrated.incomes[0].taxConfig?.stateCode, 'CA');
  assert.equal(migrated.incomes[0].taxConfig?.overrides?.federal, 350);
  assert.equal(getIncomePaycheckAmount(migrated.incomes[0]), 1650);
});

test('Enriched sample state covers all asset/debt categories and computes valid Net Worth, Cash Flow, and History', () => {
  const sample = createSampleFinanceState();
  const assetTypes = new Set(sample.assets.map((a) => a.type));
  assert.equal(assetTypes.size, 5); // savings, retirement, investing, property, other
  const debtCategories = new Set(sample.debts.map((d) => d.category));
  assert.equal(debtCategories.size, 7); // mortgage, auto, credit_card, student, medical, personal, other

  const synced: FinanceState = {
    ...sample,
    historyEntries: syncHistoryEntries(sample, sample.cashAccount.balanceDate),
  };
  const nw = computeNetWorthSummary(synced, sample.cashAccount.balanceDate);
  const summary = calculatePeriodSummary(synced, sample.cashAccount.balanceDate);
  assert.ok(nw.netWorth > 0);
  assert.ok(nw.hasEstimatedDebts); // Family Personal Loan has no APR -> estimated
  assert.ok(summary.overallBalance > 0);
  assert.ok(summary.savingsInvestingExpenseItems.some((s) => s.isFromPaycheck));
  assert.ok(summary.savingsInvestingExpenseItems.some((s) => !s.isFromPaycheck));
  assert.ok(synced.historyEntries.length > 0);
});
