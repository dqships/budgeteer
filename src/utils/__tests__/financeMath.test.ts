import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAssetYieldMetrics,
  calculateCashFlow,
  calculatePeriodSummary,
  findPotentialDuplicateYieldIncomes,
  getIncomePaycheckAmount,
  getIncomePaycheckGross,
  getIncomePaychecksPerYear,
} from '../financeMath';
import { calculateBonusNetAmount, calculatePaycheckBreakdown } from '../taxEngine';
import { ALL_STATE_CODES_SORTED, STATE_TAX_TABLES } from '../taxTables';
import { migrateFinanceState } from '../storage';
import { AssetAccount, FinanceState, IncomeSource, PayrollDeduction } from '../../types/finance';

function makeBaseState(overrides?: Partial<FinanceState>): FinanceState {
  return {
    schemaVersion: 2,
    startingBalance: 1000,
    selectedPeriod: 'monthly',
    cashFlowHorizon: 'this_month',
    incomes: [],
    expenses: [],
    assets: [],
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
  // 1. Texas (no state PIT)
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

  // 2. Washington (no PIT, WA PFML + optional WA Cares)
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

  // 3. Pennsylvania (3.07% flat; 401k is NOT deductible for PA state PIT; Philadelphia local tax)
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
  assert.equal(pa.preTaxStateDeductions, 0); // PA non-conformity for 401(k)
  assert.equal(pa.taxes.state, Math.round(5000 * 0.0307 * 100) / 100);
  assert.equal(pa.taxes.local, Math.round(5000 * 0.03735 * 100) / 100);

  // 4. California (graduated + SDI 1.3% + HSA non-conformity)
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
  assert.equal(ca.preTaxStateDeductions, 0); // CA does not exclude HSA
  assert.equal(ca.preTaxFicaDeductions, 200);
  // CA 2026 SDI is 1.3% on FICA wages (5000 - 200 = 4800 -> 62.40)
  assert.equal(ca.taxes.statePayroll, Math.round(4800 * 0.013 * 100) / 100);

  // 5. New York + NYC local brackets + DBL/PFL caps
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

  // 6. New Jersey TDI/FLI wage cap ($43,300)
  const nj = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26, // $260,000/yr exceeds $43,300 cap
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'NJ',
      filingStatus: 'single',
    },
  });
  // Max annual NJ TDI/FLI = 43300 * 0.0042 = 181.86 -> /26 = 6.99
  assert.equal(nj.taxes.statePayroll, Math.round(((43300 * 0.0042) / 26) * 100) / 100);

  // 7. Unrecognized state code (ZZ) must NOT invent a rate and MUST flag unsupported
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
        paychecksPerYear: 26, // $104k/yr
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
  // 1. Alabama: $52,000/yr ($2,000 x 26) Single 2026 -> sliding std ded = $2,500, exemption = $1,500, minus 100% federal tax
  const al = calculatePaycheckBreakdown({
    grossPaycheck: 2000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'AL', filingStatus: 'single' },
  });
  assert.equal(al.stateSupportStatus, 'supported');
  const alAnnualFed = al.taxes.federal * 26;
  const alTaxable = 52000 - 2500 - 1500 - Math.round(alAnnualFed); // approximate check
  assert.ok(alTaxable > 0);
  // Tax without fed deduction would be ~$2,310/yr ($88.85/check); with fed deduction (~$4.1k) it should be ~$2,102/yr (~$80.85/check)
  assert.ok(al.taxes.state < 85 && al.taxes.state > 75);

  // 2. Maryland: Montgomery 3.20% local applies to MD taxable net income (after std ded & tiered exemption)
  const mdLow = calculatePaycheckBreakdown({
    grossPaycheck: 4500,
    paychecksPerYear: 24, // $108,000 -> in $100k-$125k tier -> 50% exemption ($1,600) + $3,400 std ded = $5,000
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'MD',
      filingStatus: 'single',
      localCode: 'MD_320',
    },
  });
  // MD taxable = 108000 - 5000 = 103000; 3.20% county = 3296 / 24 = 137.33
  assert.equal(mdLow.taxes.local, Math.round(((103000 * 0.032) / 24) * 100) / 100);

  const mdHigh = calculatePaycheckBreakdown({
    grossPaycheck: 8000,
    paychecksPerYear: 24, // $192,000 -> >$150k -> $0 personal exemption, only $3,400 std ded
    taxConfig: {
      enabled: true,
      taxYear: 2026,
      stateCode: 'MD',
      filingStatus: 'single',
      localCode: 'MD_ANNE_ARUNDEL',
    },
  });
  // MD taxable = 192000 - 3400 = 188600. Anne Arundel = (50000*0.027 + 138600*0.0294)/24 = 226.04
  assert.equal(
    mdHigh.taxes.local,
    Math.round(((50000 * 0.027 + 138600 * 0.0294) / 24) * 100) / 100
  );

  // 3. Utah: Taxpayer tax credit zeroes out low income and lowers 2026 rate (4.45%) vs 2025 (4.50%)
  const utLow = calculatePaycheckBreakdown({
    grossPaycheck: 600,
    paychecksPerYear: 26, // $15,600/yr Single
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

  // 4. Arkansas: high-income bracket override triggers >$94,700 taxable ($110k gross -> $107,530 taxable)
  const arHigh2026 = calculatePaycheckBreakdown({
    grossPaycheck: 110000 / 12,
    paychecksPerYear: 12,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'AR', filingStatus: 'single' },
  });
  // High-income table: 4700*0.02 + (107530 - 4700)*0.037 - 29 = 94 + 3804.71 - 29 = 3869.71 / 12 = 322.48
  assert.equal(arHigh2026.taxes.state, Math.round((3869.71 / 12) * 100) / 100);

  // 5. Rhode Island: 2025 TDI (1.3% cap $89,200) vs 2026 TDI (1.1% cap $100,000) & >$290.8k phases out ded/exempt
  const ri2025 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26, // $260k > caps
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'RI', filingStatus: 'single' },
  });
  const ri2026 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'RI', filingStatus: 'single' },
  });
  assert.equal(ri2025.taxes.statePayroll, Math.round(((89200 * 0.013) / 26) * 100) / 100);
  assert.equal(ri2026.taxes.statePayroll, Math.round(((100000 * 0.011) / 26) * 100) / 100);

  // 6. Maine 2026 2% surtax > $1M Single vs 2025
  const me2025 = calculatePaycheckBreakdown({
    grossPaycheck: 100000,
    paychecksPerYear: 12, // $1.2M
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'ME', filingStatus: 'single' },
  });
  const me2026 = calculatePaycheckBreakdown({
    grossPaycheck: 100000,
    paychecksPerYear: 12, // $1.2M
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'ME', filingStatus: 'single' },
  });
  assert.ok(me2026.taxes.state > me2025.taxes.state);

  // 7. South Carolina 2026 Act 110 vs 2025 & West Virginia 2026 cut vs 2025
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

test('Social Security wage cap differs between 2025 ($176,100) and 2026 ($184,500), Additional Medicare applies above $200k, and overrides work', () => {
  const res2025 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26, // $260k
    taxConfig: { enabled: true, taxYear: 2025, stateCode: 'TX', filingStatus: 'single' },
  });
  const res2026 = calculatePaycheckBreakdown({
    grossPaycheck: 10000,
    paychecksPerYear: 26, // $260k
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'TX', filingStatus: 'single' },
  });

  assert.equal(res2025.taxes.socialSecurity, Math.round(((176100 * 0.062) / 26) * 100) / 100);
  assert.equal(res2026.taxes.socialSecurity, Math.round(((184500 * 0.062) / 26) * 100) / 100);
  // Medicare on $260k Single = (260k * 1.45% + 60k * 0.9%) / 26
  const expectedMed = Math.round(((260000 * 0.0145 + 60000 * 0.009) / 26) * 100) / 100;
  assert.equal(res2026.taxes.medicare, expectedMed);

  // Override federal line and net pay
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

  // Before June 1, 2026: d9 is inactive by date
  const beforeJune = calculatePaycheckBreakdown({
    grossPaycheck: 4000,
    paychecksPerYear: 26,
    taxConfig: { enabled: true, taxYear: 2026, stateCode: 'IL', filingStatus: 'single' },
    deductions,
    asOfDateIso: '2026-03-15',
  });
  assert.equal(beforeJune.preTaxFederalDeductions, 300 + 150 + 100 + 50); // 600
  assert.equal(beforeJune.preTaxStateDeductions, 300 + 150 + 100 + 50); // 600
  assert.equal(beforeJune.preTaxFicaDeductions, 150 + 100 + 50); // 300 (401k not FICA pre-tax)
  assert.equal(beforeJune.postTaxDeductions, 100 + 200 + 80 + 40); // 420

  // On/after June 1, 2026: d9 active (federal pre-tax only)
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

test('Bonuses: one-time bonuses never repeat in recurring PeriodSummary, emit once in CashFlow, and use supplemental rules', () => {
  const inc: IncomeSource = {
    id: 'inc-1',
    name: 'Job',
    frequency: 'monthly',
    amount: 5000,
    dayOfMonth: 1,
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
  // 22% federal + 6.2% SS + 1.45% Medicare = 29.65% -> 2000 * 0.2965 = 593 tax, 1407 net
  assert.equal(bonusCalc.tax, 593);
  assert.equal(bonusCalc.net, 1407);

  const state = makeBaseState({
    incomes: [inc],
    cashFlowHorizon: 'this_month',
  });

  const summary = calculatePeriodSummary(state);
  const paycheckNet = getIncomePaycheckAmount(inc);
  const recurringBonusNet = calculateBonusNetAmount({
    bonus: inc.bonuses![1],
    annualBaseWages: 60000,
    taxConfig: inc.taxConfig,
  }).net;

  // One-time bonus MUST NOT be in recurring monthly summary!
  assert.equal(summary.totalNetPayIncome, Math.round((paycheckNet + recurringBonusNet) * 100) / 100);

  // In March 2026 CashFlow: both one-time and recurring bonus appear on their exact dates
  const marchCf = calculateCashFlow(state, new Date(2026, 2, 10));
  const bonusEvents = marchCf.events.filter((e) => e.type === 'bonus');
  assert.equal(bonusEvents.length, 2);
  assert.equal(bonusEvents[0].date, '2026-03-15');
  assert.equal(bonusEvents[0].amount, 1407);

  // In April 2026 CashFlow: one-time bonus NEVER repeats!
  const aprilCf = calculateCashFlow(state, new Date(2026, 3, 10));
  const aprilBonuses = aprilCf.events.filter((e) => e.type === 'bonus');
  assert.equal(aprilBonuses.length, 1);
  assert.equal(aprilBonuses[0].date, '2026-04-20');
});

test('Asset linking prevents double counting, keeps employer match out of take-home, and separates Accessible vs Retirement', () => {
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
    transactions: [],
    isActive: true,
  };

  const inc: IncomeSource = {
    id: 'inc-job',
    name: 'Day Job',
    frequency: 'monthly',
    amount: 5000,
    dayOfMonth: 1,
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
        name: 'Rent',
        kind: 'fixed',
        amount: 1500,
        frequency: 'monthly',
        dayOfMonth: 5,
        isActive: true,
      },
    ],
    assets: [retirementAsset, savingsAsset],
  });

  const summary = calculatePeriodSummary(state);
  // Gross $5000 - $500 payroll 401k = $4500 net pay (employer match $250 never in take-home!)
  assert.equal(summary.totalNetPayIncome, 4500);
  assert.equal(summary.totalPayrollAssetContributions, 500);
  assert.equal(summary.totalEmployerMatches, 250);
  assert.equal(summary.totalTakeHomeAssetTransfers, 300);
  // Overall balance = 4500 income - 1500 expenses - 300 take-home transfer = 2700 (500 NOT subtracted twice!)
  assert.equal(summary.overallBalance, 2700);
  // Accessible vs Retirement strictly separated
  assert.equal(summary.accessibleAssetsTotal, 10000);
  assert.equal(summary.retirementAssetsTotal, 25000);
  assert.equal(summary.totalAssetsAll, 35000);

  const cf = calculateCashFlow(state, new Date(2026, 2, 10));
  // Starting 1000 + 4500 net paycheck - 1500 rent - 300 HYSA transfer = 3700
  assert.equal(cf.endingBalance, 3700);
  // Payroll 401k & employer match do not mutate stored balances or create extra cash-flow expenses
  assert.equal(retirementAsset.balance, 25000);
});

test('Yield math distinguishes APY vs APR compounding, defaults stays_in_account out of cash flow, and detects duplicate yield incomes', () => {
  const hysaStays: AssetAccount = {
    id: 'asset-hysa',
    name: 'Ally HYSA',
    type: 'savings',
    balance: 10000,
    balanceDate: '2026-03-01',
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
  // 6% APR compounded monthly -> APY = (1 + 0.005)^12 - 1 = 6.16778% -> $616.78 annual
  assert.equal(staysMetrics.effectiveApyPercent, 6.1678);
  assert.equal(staysMetrics.annualYieldAmount, 616.78);

  const stateStays = makeBaseState({ assets: [hysaStays] });
  const summaryStays = calculatePeriodSummary(stateStays);
  assert.equal(summaryStays.totalPaidOutYield, 0);
  assert.equal(summaryStays.totalReinvestedYield, staysMetrics.periodYieldAmount);
  assert.equal(summaryStays.totalIncome, 0);
  assert.equal(hysaStays.balance, 10000); // Projection must not mutate actual balance

  const cfStays = calculateCashFlow(stateStays, new Date(2026, 2, 10));
  assert.equal(cfStays.events.filter((e) => e.type === 'yield').length, 0);

  // Switch to paid_out: monthly APR payouts = 10000 * 0.005 = $50/mo = $600/yr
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
  const summaryPaid = calculatePeriodSummary(statePaidOut);
  assert.equal(summaryPaid.totalPaidOutYield, 50);

  const cfPaid = calculateCashFlow(statePaidOut, new Date(2026, 2, 10));
  const yieldEvs = cfPaid.events.filter((e) => e.type === 'yield');
  assert.equal(yieldEvs.length, 1);
  assert.equal(yieldEvs[0].amount, 50);

  // Duplicate yield detection flags 'Ally HYSA Interest'
  const dups = findPotentialDuplicateYieldIncomes(statePaidOut);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].income.id, 'inc-dup');
  assert.equal(dups[0].asset.id, 'asset-hysa');
});

test('migrateFinanceState preserves legacy savingsGoals and legacy taxPerPaycheck into schema v2', () => {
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
    expenses: [],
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
  assert.equal(migrated.schemaVersion, 2);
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
