import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssetAccount,
  AssetType,
  AutoPaymentMode,
  BonusItem,
  CustomScheduleMode,
  DebtAccount,
  DebtCategory,
  DeductionCategory,
  DeductionFrequency,
  ExpenseCategory,
  ExpenseFrequency,
  ExpenseItem,
  ExpenseKind,
  FilingStatus,
  HourlyPayCadence,
  HousingMode,
  IncomeFrequency,
  IncomeSource,
  PaycheckTaxConfig,
  PayrollDeduction,
  SavingsContributionMethod,
  SavingsFixedCadence,
  TaxOverrides,
  TaxYear,
  YieldCompounding,
  YieldPayoutMode,
  YieldRateType,
} from '../types/finance';
import {
  calculateAssetYieldMetrics,
  formatCurrency,
  getEffectiveTaxConfig,
  toISODate,
} from '../utils/financeMath';
import { getStateRuleSet, US_STATES } from '../utils/statesTax';
import { calculateBonusNetAmount, calculatePaycheckBreakdown } from '../utils/taxEngine';

export type ModalTarget =
  | { type: 'income'; item?: IncomeSource }
  | { type: 'expense'; item?: ExpenseItem }
  | { type: 'asset'; item?: AssetAccount }
  | { type: 'debt'; item?: DebtAccount };

interface ItemFormModalProps {
  target: ModalTarget | null;
  assets: AssetAccount[];
  debts: DebtAccount[];
  onClose: () => void;
  onSaveIncome: (income: IncomeSource) => void;
  onSaveExpense: (expense: ExpenseItem) => void;
  onSaveAsset: (asset: AssetAccount) => void;
  onSaveDebt: (debt: DebtAccount) => void;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const ASSET_PRESETS: { name: string; type: AssetType }[] = [
  { name: 'Emergency Fund', type: 'savings' },
  { name: 'High-Yield Savings', type: 'savings' },
  { name: '401(k)', type: 'retirement' },
  { name: 'Roth IRA', type: 'retirement' },
  { name: 'Brokerage Account', type: 'investing' },
  { name: 'Primary Home', type: 'property' },
  { name: 'Vehicle', type: 'property' },
];

const EXPENSE_PRESETS = ['Housing', 'Car Payment', 'Insurance', 'Phone Bill', 'Groceries', 'Gas'];
const INCOME_PRESETS = ['Primary Job', 'Side Hustle', 'Freelance Work', 'Part-Time Shifts'];
const DEBT_PRESETS: { name: string; category: DebtCategory }[] = [
  { name: 'Credit Card', category: 'credit_card' },
  { name: 'Auto Loan', category: 'auto' },
  { name: 'Mortgage', category: 'mortgage' },
  { name: 'Student Loan', category: 'student' },
  { name: 'Personal Loan', category: 'personal' },
  { name: 'Medical Bill', category: 'medical' },
];

const DEDUCTION_CATEGORY_LABELS: Record<DeductionCategory, string> = {
  retirement_traditional: 'Traditional 401(k) / 403(b)',
  retirement_roth: 'Roth 401(k) / 403(b)',
  health_insurance: 'Health / Dental / Vision Insurance',
  hsa: 'HSA (Health Savings Account)',
  fsa: 'FSA (Flexible Spending)',
  child_support: 'Child Support',
  garnishment: 'Wage Garnishment',
  union_dues: 'Union Dues',
  custom: 'Custom Deduction',
};

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function parseOptionalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  const num = Number(trimmed);
  if (Number.isNaN(num) || !Number.isFinite(num) || num < 0) return undefined;
  return num;
}

export const ItemFormModal: React.FC<ItemFormModalProps> = ({
  target,
  assets,
  debts,
  onClose,
  onSaveIncome,
  onSaveExpense,
  onSaveAsset,
  onSaveDebt,
}) => {
  const todayIso = toISODate(new Date());

  // Income schedule state
  const [incName, setIncName] = useState('');
  const [incFreq, setIncFreq] = useState<IncomeFrequency>('biweekly');
  const [incAmount, setIncAmount] = useState('1500');
  const [incHourlyRate, setIncHourlyRate] = useState('25');
  const [incHoursPerWeek, setIncHoursPerWeek] = useState('40');
  const [incHourlyCadence, setIncHourlyCadence] = useState<HourlyPayCadence>('biweekly');
  const [incDaysPerWeek, setIncDaysPerWeek] = useState('5');
  const [incDayOfWeek, setIncDayOfWeek] = useState(5);
  const [incDayOfMonth, setIncDayOfMonth] = useState('1');
  const [incAnchorDate, setIncAnchorDate] = useState(todayIso);
  const [incCustomMode, setIncCustomMode] = useState<CustomScheduleMode>('monthDays');
  const [incCustomInterval, setIncCustomInterval] = useState('10');
  const [incCustomMonthDays, setIncCustomMonthDays] = useState('1, 15');

  // Paycheck calculator state
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxYear, setTaxYear] = useState<TaxYear>(2026);
  const [taxStateCode, setTaxStateCode] = useState('');
  const [taxFilingStatus, setTaxFilingStatus] = useState<FilingStatus>('single');
  const [taxLocalCode, setTaxLocalCode] = useState('');
  const [taxCustomLocalRatePct, setTaxCustomLocalRatePct] = useState('');
  const [taxMultJobs, setTaxMultJobs] = useState(false);
  const [taxDependentsCredit, setTaxDependentsCredit] = useState('');
  const [taxExtraWithholding, setTaxExtraWithholding] = useState('');
  const [taxWaCares, setTaxWaCares] = useState(false);

  // Per-line & net pay overrides (strings so empty = automatic estimate)
  const [ovFederal, setOvFederal] = useState('');
  const [ovSocialSecurity, setOvSocialSecurity] = useState('');
  const [ovMedicare, setOvMedicare] = useState('');
  const [ovState, setOvState] = useState('');
  const [ovStatePayroll, setOvStatePayroll] = useState('');
  const [ovLocal, setOvLocal] = useState('');
  const [ovNetPay, setOvNetPay] = useState('');

  // Collapsed Advanced Options: Deductions & Bonuses
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [deductions, setDeductions] = useState<PayrollDeduction[]>([]);
  const [bonuses, setBonuses] = useState<BonusItem[]>([]);

  // Inline new-deduction draft
  const [showAddDed, setShowAddDed] = useState(false);
  const [dedName, setDedName] = useState('');
  const [dedCategory, setDedCategory] = useState<DeductionCategory>('retirement_traditional');
  const [dedAmountType, setDedAmountType] = useState<'fixed' | 'percentage'>('percentage');
  const [dedAmount, setDedAmount] = useState('5');
  const [dedFreq, setDedFreq] = useState<DeductionFrequency>('per_paycheck');
  const [dedStartDate, setDedStartDate] = useState('');
  const [dedEndDate, setDedEndDate] = useState('');
  const [dedLinkedAssetId, setDedLinkedAssetId] = useState('');
  const [dedMatchType, setDedMatchType] = useState<'none' | 'fixed' | 'percentage'>('none');
  const [dedMatchAmount, setDedMatchAmount] = useState('3');
  const [dedCustomFed, setDedCustomFed] = useState(false);
  const [dedCustomState, setDedCustomState] = useState(false);
  const [dedCustomFica, setDedCustomFica] = useState(false);

  // Inline create-asset inside deduction builder
  const [showInlineAssetCreator, setShowInlineAssetCreator] = useState(false);
  const [inlineAssetName, setInlineAssetName] = useState('');
  const [inlineAssetType, setInlineAssetType] = useState<AssetType>('retirement');

  // Inline new-bonus draft
  const [showAddBonus, setShowAddBonus] = useState(false);
  const [bonName, setBonName] = useState('');
  const [bonAmount, setBonAmount] = useState('1000');
  const [bonKind, setBonKind] = useState<'one_time' | 'recurring'>('one_time');
  const [bonDate, setBonDate] = useState(todayIso);
  const [bonRecFreq, setBonRecFreq] = useState<'monthly' | 'quarterly' | 'annually'>('annually');
  const [bonSupplemental, setBonSupplemental] = useState(true);

  // Expense state
  const [expName, setExpName] = useState('');
  const [expKind, setExpKind] = useState<ExpenseKind>('fixed');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('general');
  const [expHousingMode, setExpHousingMode] = useState<HousingMode>('rent');
  const [expAutoMode, setExpAutoMode] = useState<AutoPaymentMode>('loan');
  const [expAmount, setExpAmount] = useState('');
  const [expFreq, setExpFreq] = useState<ExpenseFrequency>('monthly');
  const [expDayOfMonth, setExpDayOfMonth] = useState('1');
  const [expMonthOfYear, setExpMonthOfYear] = useState(1);
  const [expDayOfWeek, setExpDayOfWeek] = useState(1);
  const [expAnchorDate, setExpAnchorDate] = useState(todayIso);
  const [expCustomInterval, setExpCustomInterval] = useState('14');
  const [expChargedCardId, setExpChargedCardId] = useState('');
  // Expense linked loan & breakdown
  const [expLoanLinkMode, setExpLoanLinkMode] = useState<'none' | 'existing' | 'new'>('none');
  const [expLinkedDebtId, setExpLinkedDebtId] = useState('');
  const [newLoanBalance, setNewLoanBalance] = useState('');
  const [newLoanApr, setNewLoanApr] = useState('');
  const [expEscrow, setExpEscrow] = useState('');
  const [expInsurance, setExpInsurance] = useState('');
  const [expFees, setExpFees] = useState('');
  const [expBreakdownProvided, setExpBreakdownProvided] = useState(false);
  // Optional linked property value for Home / Car
  const [expPropertyMode, setExpPropertyMode] = useState<'none' | 'existing' | 'new'>('none');
  const [expLinkedPropertyId, setExpLinkedPropertyId] = useState('');
  const [newPropertyName, setNewPropertyName] = useState('');
  const [newPropertyValue, setNewPropertyValue] = useState('');

  // Asset state
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('savings');
  const [assetBalance, setAssetBalance] = useState('0');
  const [assetBalanceDate, setAssetBalanceDate] = useState(todayIso);
  const [assetLinkedDebtId, setAssetLinkedDebtId] = useState('');
  const [assetTarget, setAssetTarget] = useState('');
  const [assetTargetDate, setAssetTargetDate] = useState('');
  const [assetAutoEnabled, setAssetAutoEnabled] = useState(false);
  const [assetMethod, setAssetMethod] = useState<SavingsContributionMethod>('percentage');
  const [assetPct, setAssetPct] = useState('10');
  const [assetFixedAmt, setAssetFixedAmt] = useState('150');
  const [assetFixedCadence, setAssetFixedCadence] = useState<SavingsFixedCadence>('per_paycheck');
  const [assetTransferDay, setAssetTransferDay] = useState('25');

  // Asset Yield state
  const [yieldEnabled, setYieldEnabled] = useState(false);
  const [yieldRatePct, setYieldRatePct] = useState('4.5');
  const [yieldRateType, setYieldRateType] = useState<YieldRateType>('apy');
  const [yieldCompounding, setYieldCompounding] = useState<YieldCompounding>('monthly');
  const [yieldPayoutMode, setYieldPayoutMode] = useState<YieldPayoutMode>('stays_in_account');
  const [yieldPayoutFreq, setYieldPayoutFreq] = useState<'monthly' | 'quarterly' | 'annually'>(
    'monthly'
  );
  const [yieldPayoutDay, setYieldPayoutDay] = useState('28');

  // Debt state
  const [debtName, setDebtName] = useState('');
  const [debtCategory, setDebtCategory] = useState<DebtCategory>('credit_card');
  const [debtBalance, setDebtBalance] = useState('');
  const [debtBalanceDate, setDebtBalanceDate] = useState(todayIso);
  const [debtApr, setDebtApr] = useState('');
  const [debtMinPay, setDebtMinPay] = useState('');
  const [debtDueDay, setDebtDueDay] = useState('');
  const [debtLinkedAssetId, setDebtLinkedAssetId] = useState('');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setError(null);
    setShowAdvanced(false);
    setShowAddDed(false);
    setShowAddBonus(false);
    setShowInlineAssetCreator(false);

    if (target.type === 'income') {
      const item = target.item;
      if (item) {
        setIncName(item.name);
        setIncFreq(item.frequency);
        setIncAmount(String(item.amount || ''));
        setIncHourlyRate(String(item.hourlyRate ?? 25));
        setIncHoursPerWeek(String(item.hoursPerWeek ?? 40));
        setIncHourlyCadence(item.hourlyPayCadence ?? 'biweekly');
        setIncDaysPerWeek(String(item.daysPerWeek ?? 5));
        setIncDayOfWeek(item.dayOfWeek ?? 5);
        setIncDayOfMonth(String(item.dayOfMonth ?? 1));
        setIncAnchorDate(item.anchorDate || todayIso);
        setIncCustomMode(item.customMode ?? 'monthDays');
        setIncCustomInterval(String(item.customIntervalDays ?? 10));
        setIncCustomMonthDays((item.customMonthDays ?? [1, 15]).join(', '));

        const tc = getEffectiveTaxConfig(item);
        setTaxEnabled(Boolean(tc?.enabled));
        setTaxYear(tc?.taxYear ?? 2026);
        setTaxStateCode(tc?.stateCode ?? '');
        setTaxFilingStatus(tc?.filingStatus ?? 'single');
        setTaxLocalCode(tc?.localCode ?? '');
        setTaxCustomLocalRatePct(
          typeof tc?.customLocalRate === 'number' && tc.customLocalRate > 0
            ? String(Math.round(tc.customLocalRate * 10000) / 100)
            : ''
        );
        setTaxMultJobs(Boolean(tc?.multipleJobsOrSpouseWorks));
        setTaxDependentsCredit(
          tc?.dependentsCreditAnnual ? String(tc.dependentsCreditAnnual) : ''
        );
        setTaxExtraWithholding(
          tc?.extraWithholdingPerPaycheck ? String(tc.extraWithholdingPerPaycheck) : ''
        );
        setTaxWaCares(Boolean(tc?.waCaresOptIn));

        const ov = tc?.overrides;
        setOvFederal(typeof ov?.federal === 'number' ? String(ov.federal) : '');
        setOvSocialSecurity(
          typeof ov?.socialSecurity === 'number' ? String(ov.socialSecurity) : ''
        );
        setOvMedicare(typeof ov?.medicare === 'number' ? String(ov.medicare) : '');
        setOvState(typeof ov?.state === 'number' ? String(ov.state) : '');
        setOvStatePayroll(
          typeof ov?.statePayroll === 'number' ? String(ov.statePayroll) : ''
        );
        setOvLocal(typeof ov?.local === 'number' ? String(ov.local) : '');
        setOvNetPay(typeof ov?.netPay === 'number' ? String(ov.netPay) : '');

        setDeductions(item.deductions ?? []);
        setBonuses(item.bonuses ?? []);
      } else {
        setIncName('');
        setIncFreq('biweekly');
        setIncAmount('');
        setIncHourlyRate('25');
        setIncHoursPerWeek('40');
        setIncHourlyCadence('biweekly');
        setIncDaysPerWeek('5');
        setIncDayOfWeek(5);
        setIncDayOfMonth('1');
        setIncAnchorDate(todayIso);
        setIncCustomMode('monthDays');
        setIncCustomInterval('10');
        setIncCustomMonthDays('1, 15');

        setTaxEnabled(false);
        setTaxYear(2026);
        setTaxStateCode('');
        setTaxFilingStatus('single');
        setTaxLocalCode('');
        setTaxCustomLocalRatePct('');
        setTaxMultJobs(false);
        setTaxDependentsCredit('');
        setTaxExtraWithholding('');
        setTaxWaCares(false);
        setOvFederal('');
        setOvSocialSecurity('');
        setOvMedicare('');
        setOvState('');
        setOvStatePayroll('');
        setOvLocal('');
        setOvNetPay('');
        setDeductions([]);
        setBonuses([]);
      }
    } else if (target.type === 'expense') {
      const item = target.item;
      if (item) {
        setExpName(item.name);
        setExpKind(item.kind);
        setExpCategory(item.category ?? 'general');
        setExpHousingMode(item.housingMode ?? 'rent');
        setExpAutoMode(item.autoMode ?? 'loan');
        setExpAmount(String(item.amount || ''));
        setExpFreq(item.frequency);
        setExpDayOfMonth(String(item.dayOfMonth ?? 1));
        setExpMonthOfYear(item.monthOfYear ?? 1);
        setExpDayOfWeek(item.dayOfWeek ?? 1);
        setExpAnchorDate(item.anchorDate || todayIso);
        setExpCustomInterval(String(item.customIntervalDays ?? 14));
        setExpChargedCardId(item.chargedToDebtId ?? '');
        setExpLinkedDebtId(item.linkedDebtId ?? '');
        setExpLoanLinkMode(item.linkedDebtId ? 'existing' : 'none');
        setNewLoanBalance('');
        setNewLoanApr('');
        setExpEscrow(item.escrowAmount ? String(item.escrowAmount) : '');
        setExpInsurance(item.insuranceAmount ? String(item.insuranceAmount) : '');
        setExpFees(item.feesAmount ? String(item.feesAmount) : '');
        setExpBreakdownProvided(Boolean(item.breakdownProvided));
        setExpLinkedPropertyId(item.linkedPropertyAssetId ?? '');
        setExpPropertyMode(item.linkedPropertyAssetId ? 'existing' : 'none');
        setNewPropertyName('');
        setNewPropertyValue('');
      } else {
        setExpName('');
        setExpKind('fixed');
        setExpCategory('general');
        setExpHousingMode('rent');
        setExpAutoMode('loan');
        setExpAmount('');
        setExpFreq('monthly');
        setExpDayOfMonth('1');
        setExpMonthOfYear(1);
        setExpDayOfWeek(1);
        setExpAnchorDate(todayIso);
        setExpCustomInterval('14');
        setExpChargedCardId('');
        setExpLinkedDebtId('');
        setExpLoanLinkMode('none');
        setNewLoanBalance('');
        setNewLoanApr('');
        setExpEscrow('');
        setExpInsurance('');
        setExpFees('');
        setExpBreakdownProvided(false);
        setExpLinkedPropertyId('');
        setExpPropertyMode('none');
        setNewPropertyName('');
        setNewPropertyValue('');
      }
    } else if (target.type === 'asset') {
      const item = target.item;
      if (item) {
        setAssetName(item.name);
        setAssetType(item.type);
        setAssetBalance(String(item.balance ?? 0));
        setAssetBalanceDate(item.balanceDate || todayIso);
        setAssetLinkedDebtId(item.linkedDebtId ?? '');
        setAssetTarget(item.targetAmount ? String(item.targetAmount) : '');
        setAssetTargetDate(item.targetDate || '');
        setAssetAutoEnabled(item.autoContributionEnabled);
        setAssetMethod(item.contributionMethod);
        setAssetPct(String(item.percentageValue || 0));
        setAssetFixedAmt(String(item.fixedAmount || 0));
        setAssetFixedCadence(item.fixedCadence);
        setAssetTransferDay(String(item.transferDayOfMonth || 25));

        const yc = item.yieldConfig;
        setYieldEnabled(Boolean(yc?.enabled));
        setYieldRatePct(yc?.annualRatePercent ? String(yc.annualRatePercent) : '4.5');
        setYieldRateType(yc?.rateType ?? 'apy');
        setYieldCompounding(yc?.compounding ?? 'monthly');
        setYieldPayoutMode(yc?.payoutMode ?? 'stays_in_account');
        setYieldPayoutFreq(yc?.payoutFrequency ?? 'monthly');
        setYieldPayoutDay(String(yc?.payoutDayOfMonth ?? 28));
      } else {
        setAssetName('');
        setAssetType('savings');
        setAssetBalance('0');
        setAssetBalanceDate(todayIso);
        setAssetLinkedDebtId('');
        setAssetTarget('');
        setAssetTargetDate('');
        setAssetAutoEnabled(false);
        setAssetMethod('percentage');
        setAssetPct('10');
        setAssetFixedAmt('150');
        setAssetFixedCadence('per_paycheck');
        setAssetTransferDay('25');

        setYieldEnabled(false);
        setYieldRatePct('4.5');
        setYieldRateType('apy');
        setYieldCompounding('monthly');
        setYieldPayoutMode('stays_in_account');
        setYieldPayoutFreq('monthly');
        setYieldPayoutDay('28');
      }
    } else if (target.type === 'debt') {
      const item = target.item;
      if (item) {
        setDebtName(item.name);
        setDebtCategory(item.category);
        setDebtBalance(String(item.balance ?? 0));
        setDebtBalanceDate(item.balanceDate || todayIso);
        setDebtApr(typeof item.apr === 'number' ? String(item.apr) : '');
        setDebtMinPay(typeof item.minimumPayment === 'number' ? String(item.minimumPayment) : '');
        setDebtDueDay(typeof item.dueDayOfMonth === 'number' ? String(item.dueDayOfMonth) : '');
        setDebtLinkedAssetId(item.linkedAssetId ?? '');
      } else {
        setDebtName('');
        setDebtCategory('credit_card');
        setDebtBalance('');
        setDebtBalanceDate(todayIso);
        setDebtApr('');
        setDebtMinPay('');
        setDebtDueDay('');
        setDebtLinkedAssetId('');
      }
    }
  }, [target, todayIso]);

  const grossAndCount = useMemo(() => {
    if (incFreq === 'hourly') {
      const r = Number(incHourlyRate) || 0;
      const h = Number(incHoursPerWeek) || 0;
      if (incHourlyCadence === 'weekly') return { gross: r * h, paychecksPerYear: 52 };
      if (incHourlyCadence === 'biweekly') return { gross: r * h * 2, paychecksPerYear: 26 };
      return { gross: (r * h * 52) / 12, paychecksPerYear: 12 };
    }
    const amt = Number(incAmount) || 0;
    if (incFreq === 'daily') {
      const days = Math.min(7, Math.max(1, Number(incDaysPerWeek) || 5));
      return { gross: amt, paychecksPerYear: days * 52 };
    }
    if (incFreq === 'weekly') return { gross: amt, paychecksPerYear: 52 };
    if (incFreq === 'biweekly') return { gross: amt, paychecksPerYear: 26 };
    if (incFreq === 'monthly') return { gross: amt, paychecksPerYear: 12 };
    if (incCustomMode === 'monthDays') {
      const daysCount = Math.max(
        1,
        incCustomMonthDays
          .split(',')
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 31).length
      );
      return { gross: amt, paychecksPerYear: daysCount * 12 };
    }
    const interval = Math.max(1, Number(incCustomInterval) || 30);
    return { gross: amt, paychecksPerYear: 365 / interval };
  }, [
    incFreq,
    incHourlyRate,
    incHoursPerWeek,
    incHourlyCadence,
    incAmount,
    incDaysPerWeek,
    incCustomMode,
    incCustomMonthDays,
    incCustomInterval,
  ]);

  const currentTaxConfig: PaycheckTaxConfig = useMemo(() => {
    const overrides: TaxOverrides = {
      federal: parseOptionalNumber(ovFederal),
      socialSecurity: parseOptionalNumber(ovSocialSecurity),
      medicare: parseOptionalNumber(ovMedicare),
      state: parseOptionalNumber(ovState),
      statePayroll: parseOptionalNumber(ovStatePayroll),
      local: parseOptionalNumber(ovLocal),
      netPay: parseOptionalNumber(ovNetPay),
    };
    const hasAnyOverride = Object.values(overrides).some((v) => typeof v === 'number');
    return {
      enabled: taxEnabled,
      taxYear,
      stateCode: taxStateCode,
      filingStatus: taxFilingStatus,
      localCode: taxLocalCode || undefined,
      customLocalRate:
        taxLocalCode === 'CUSTOM'
          ? Math.max(0, (Number(taxCustomLocalRatePct) || 0) / 100)
          : undefined,
      multipleJobsOrSpouseWorks: taxMultJobs,
      dependentsCreditAnnual: Math.max(0, Number(taxDependentsCredit) || 0),
      extraWithholdingPerPaycheck: Math.max(0, Number(taxExtraWithholding) || 0),
      waCaresOptIn: taxWaCares,
      overrides: hasAnyOverride ? overrides : undefined,
    };
  }, [
    taxEnabled,
    taxYear,
    taxStateCode,
    taxFilingStatus,
    taxLocalCode,
    taxCustomLocalRatePct,
    taxMultJobs,
    taxDependentsCredit,
    taxExtraWithholding,
    taxWaCares,
    ovFederal,
    ovSocialSecurity,
    ovMedicare,
    ovState,
    ovStatePayroll,
    ovLocal,
    ovNetPay,
  ]);

  const paycheckPreview = useMemo(
    () =>
      calculatePaycheckBreakdown({
        grossPaycheck: grossAndCount.gross,
        paychecksPerYear: grossAndCount.paychecksPerYear,
        taxConfig: currentTaxConfig,
        deductions,
      }),
    [grossAndCount, currentTaxConfig, deductions]
  );

  const selectedStateRules = useMemo(
    () => (taxStateCode ? getStateRuleSet(taxStateCode, taxYear) : undefined),
    [taxYear, taxStateCode]
  );

  // Asset Yield Live Preview
  const yieldPreview = useMemo(() => {
    const mockAsset: AssetAccount = {
      id: 'preview',
      name: assetName || 'Preview',
      type: assetType,
      balance: Math.max(0, Number(assetBalance) || 0),
      balanceDate: assetBalanceDate || todayIso,
      autoContributionEnabled: false,
      contributionMethod: 'percentage',
      percentageValue: 0,
      fixedAmount: 0,
      fixedCadence: 'per_paycheck',
      transferDayOfMonth: 25,
      yieldConfig: yieldEnabled
        ? {
            enabled: true,
            annualRatePercent: Math.max(0, Number(yieldRatePct) || 0),
            rateType: yieldRateType,
            compounding: yieldCompounding,
            payoutMode: yieldPayoutMode,
            payoutFrequency: yieldPayoutFreq,
            payoutDayOfMonth: Math.min(31, Math.max(1, Number(yieldPayoutDay) || 28)),
          }
        : undefined,
      transactions: [],
      isActive: true,
    };
    return calculateAssetYieldMetrics(mockAsset, 'monthly');
  }, [
    assetName,
    assetType,
    assetBalance,
    assetBalanceDate,
    todayIso,
    yieldEnabled,
    yieldRatePct,
    yieldRateType,
    yieldCompounding,
    yieldPayoutMode,
    yieldPayoutFreq,
    yieldPayoutDay,
  ]);

  if (!target) return null;

  const clearOverrides = () => {
    setOvFederal('');
    setOvSocialSecurity('');
    setOvMedicare('');
    setOvState('');
    setOvStatePayroll('');
    setOvLocal('');
    setOvNetPay('');
  };

  const handleCreateInlineAsset = () => {
    const trimmed = inlineAssetName.trim();
    if (!trimmed) return;
    const created: AssetAccount = {
      id: generateId('asset'),
      name: trimmed,
      type: inlineAssetType,
      balance: 0,
      balanceDate: todayIso,
      autoContributionEnabled: false,
      contributionMethod: 'percentage',
      percentageValue: 0,
      fixedAmount: 0,
      fixedCadence: 'per_paycheck',
      transferDayOfMonth: 25,
      transactions: [],
      isActive: true,
    };
    onSaveAsset(created);
    setDedLinkedAssetId(created.id);
    setInlineAssetName('');
    setShowInlineAssetCreator(false);
  };

  const handleAddDeduction = () => {
    const amt = Number(dedAmount);
    if (!(amt > 0)) return;
    const label = dedName.trim() || DEDUCTION_CATEGORY_LABELS[dedCategory];
    const next: PayrollDeduction = {
      id: generateId('ded'),
      name: label,
      category: dedCategory,
      amountType: dedAmountType,
      amount: amt,
      frequency: dedAmountType === 'percentage' ? 'per_paycheck' : dedFreq,
      startDate: dedStartDate || undefined,
      endDate: dedEndDate || undefined,
      linkedAssetId: dedLinkedAssetId || undefined,
      employerMatchType: dedLinkedAssetId ? dedMatchType : 'none',
      employerMatchAmount:
        dedLinkedAssetId && dedMatchType !== 'none'
          ? Math.max(0, Number(dedMatchAmount) || 0)
          : undefined,
      customPreTaxFederal: dedCategory === 'custom' ? dedCustomFed : undefined,
      customPreTaxState: dedCategory === 'custom' ? dedCustomState : undefined,
      customPreTaxFica: dedCategory === 'custom' ? dedCustomFica : undefined,
      isActive: true,
    };
    setDeductions((prev) => [...prev, next]);
    setDedName('');
    setDedStartDate('');
    setDedEndDate('');
    setShowAddDed(false);
  };

  const handleAddBonus = () => {
    const amt = Number(bonAmount);
    if (!(amt > 0)) return;
    const next: BonusItem = {
      id: generateId('bon'),
      name: bonName.trim() || (bonKind === 'one_time' ? 'One-Time Bonus' : 'Commission'),
      amount: amt,
      kind: bonKind,
      date: bonDate || todayIso,
      recurringFrequency: bonKind === 'recurring' ? bonRecFreq : undefined,
      useSupplementalWithholding: bonSupplemental,
      isActive: true,
    };
    setBonuses((prev) => [...prev, next]);
    setBonName('');
    setShowAddBonus(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (target.type === 'income') {
      const name = incName.trim();
      if (!name) {
        setError('Please enter a name for this income source.');
        return;
      }

      if (incFreq === 'hourly') {
        const rate = Number(incHourlyRate);
        const hours = Number(incHoursPerWeek);
        if (!(rate > 0) || !(hours > 0)) {
          setError('Please enter a valid hourly rate and typical weekly hours.');
          return;
        }
        onSaveIncome({
          id: target.item?.id ?? generateId('inc'),
          name,
          frequency: 'hourly',
          amount: 0,
          hourlyRate: rate,
          hoursPerWeek: hours,
          hourlyPayCadence: incHourlyCadence,
          dayOfWeek: incDayOfWeek,
          dayOfMonth: Math.min(31, Math.max(1, Number(incDayOfMonth) || 1)),
          anchorDate: incAnchorDate || todayIso,
          taxConfig: currentTaxConfig,
          deductions,
          bonuses,
          isActive: target.item?.isActive ?? true,
        });
        onClose();
        return;
      }

      const amount = Number(incAmount);
      if (!(amount > 0)) {
        setError('Please enter an amount greater than $0.');
        return;
      }

      const parsedMonthDays = incCustomMonthDays
        .split(',')
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 31);

      if (incFreq === 'custom' && incCustomMode === 'monthDays' && parsedMonthDays.length === 0) {
        setError('Enter at least one payment day between 1 and 31 (e.g. 1, 15).');
        return;
      }

      onSaveIncome({
        id: target.item?.id ?? generateId('inc'),
        name,
        frequency: incFreq,
        amount,
        daysPerWeek: Math.min(7, Math.max(1, Number(incDaysPerWeek) || 5)),
        dayOfWeek: incDayOfWeek,
        dayOfMonth: Math.min(31, Math.max(1, Number(incDayOfMonth) || 1)),
        anchorDate: incAnchorDate || todayIso,
        customMode: incCustomMode,
        customIntervalDays: Math.max(1, Number(incCustomInterval) || 14),
        customMonthDays: parsedMonthDays.length > 0 ? parsedMonthDays : [1, 15],
        taxConfig: currentTaxConfig,
        deductions,
        bonuses,
        isActive: target.item?.isActive ?? true,
      });
      onClose();
      return;
    }

    if (target.type === 'expense') {
      const name = expName.trim();
      const amount = Number(expAmount);
      if (!name) {
        setError('Please enter a name for this bill or expense.');
        return;
      }
      if (!(amount > 0)) {
        setError('Please enter an amount greater than $0.');
        return;
      }

      const isFinancedObligation =
        (expCategory === 'housing' && expHousingMode === 'mortgage') ||
        (expCategory === 'auto' && expAutoMode === 'loan') ||
        expCategory === 'debt_payment';

      let resolvedDebtId: string | undefined = undefined;
      if (isFinancedObligation) {
        if (expLoanLinkMode === 'existing' && expLinkedDebtId) {
          resolvedDebtId = expLinkedDebtId;
        } else if (expLoanLinkMode === 'new') {
          const owed = Number(newLoanBalance);
          if (!(owed > 0)) {
            setError('Enter the current loan amount owed or choose an existing debt.');
            return;
          }
          const createdDebtId = generateId('debt');
          const aprNum = parseOptionalNumber(newLoanApr);
          const createdDebt: DebtAccount = {
            id: createdDebtId,
            name: expCategory === 'housing' ? `${name} Mortgage` : `${name} Loan`,
            category: expCategory === 'housing' ? 'mortgage' : 'auto',
            balance: owed,
            balanceDate: todayIso,
            balanceUpdatedAt: new Date().toISOString(),
            apr: aprNum,
            minimumPayment: amount,
            dueDayOfMonth: Math.min(31, Math.max(1, Number(expDayOfMonth) || 1)),
            isActive: true,
          };
          onSaveDebt(createdDebt);
          resolvedDebtId = createdDebtId;
        }
      }

      let resolvedPropertyId: string | undefined = undefined;
      const supportsProperty = expCategory === 'housing' || expCategory === 'auto';
      if (supportsProperty) {
        if (expPropertyMode === 'existing' && expLinkedPropertyId) {
          resolvedPropertyId = expLinkedPropertyId;
        } else if (expPropertyMode === 'new') {
          const propVal = Number(newPropertyValue);
          if (!(propVal > 0)) {
            setError('Enter the current property value or turn off property tracking.');
            return;
          }
          const createdPropId = generateId('asset');
          onSaveAsset({
            id: createdPropId,
            name:
              newPropertyName.trim() ||
              (expCategory === 'housing' ? 'Primary Home' : 'Vehicle Value'),
            type: 'property',
            balance: propVal,
            balanceDate: todayIso,
            balanceUpdatedAt: new Date().toISOString(),
            linkedDebtId: resolvedDebtId,
            autoContributionEnabled: false,
            contributionMethod: 'fixed',
            percentageValue: 0,
            fixedAmount: 0,
            fixedCadence: 'monthly',
            transferDayOfMonth: 25,
            transactions: [],
            isActive: true,
          });
          resolvedPropertyId = createdPropId;
        }
      }

      onSaveExpense({
        id: target.item?.id ?? generateId('exp'),
        name,
        kind: expKind,
        category: expCategory,
        housingMode: expCategory === 'housing' ? expHousingMode : undefined,
        autoMode: expCategory === 'auto' ? expAutoMode : undefined,
        amount,
        frequency: expFreq,
        dayOfMonth: Math.min(31, Math.max(1, Number(expDayOfMonth) || 1)),
        monthOfYear: expMonthOfYear,
        dayOfWeek: expDayOfWeek,
        anchorDate: expAnchorDate || todayIso,
        startDate: target.item?.startDate || todayIso,
        customIntervalDays: Math.max(1, Number(expCustomInterval) || 14),
        linkedDebtId: resolvedDebtId,
        linkedPropertyAssetId: resolvedPropertyId,
        chargedToDebtId: !isFinancedObligation && expChargedCardId ? expChargedCardId : undefined,
        escrowAmount: isFinancedObligation ? parseOptionalNumber(expEscrow) : undefined,
        insuranceAmount: isFinancedObligation ? parseOptionalNumber(expInsurance) : undefined,
        feesAmount: isFinancedObligation ? parseOptionalNumber(expFees) : undefined,
        breakdownProvided: isFinancedObligation ? expBreakdownProvided : undefined,
        isActive: target.item?.isActive ?? true,
      });
      onClose();
      return;
    }

    if (target.type === 'debt') {
      const name = debtName.trim();
      const bal = Number(debtBalance);
      if (!name) {
        setError('Please enter a name for this debt.');
        return;
      }
      if (Number.isNaN(bal) || bal < 0) {
        setError('Please enter a valid balance ($0 or greater).');
        return;
      }

      onSaveDebt({
        id: target.item?.id ?? generateId('debt'),
        name,
        category: debtCategory,
        balance: bal,
        balanceDate: debtBalanceDate || todayIso,
        balanceUpdatedAt: target.item?.balanceUpdatedAt || new Date().toISOString(),
        apr: parseOptionalNumber(debtApr),
        minimumPayment: parseOptionalNumber(debtMinPay),
        dueDayOfMonth: debtDueDay
          ? Math.min(31, Math.max(1, Math.round(Number(debtDueDay) || 1)))
          : undefined,
        linkedAssetId: debtLinkedAssetId || undefined,
        isActive: target.item?.isActive ?? true,
      });
      onClose();
      return;
    }

    // Asset
    const name = assetName.trim();
    if (!name) {
      setError('Please enter a name for this asset account.');
      return;
    }
    const bal = Math.max(0, Number(assetBalance) || 0);
    const targetAmt = parseOptionalNumber(assetTarget);
    const pctVal = Math.min(100, Math.max(0, Number(assetPct) || 0));
    const fixedVal = Math.max(0, Number(assetFixedAmt) || 0);
    const ratePct = Math.max(0, Number(yieldRatePct) || 0);

    onSaveAsset({
      id: target.item?.id ?? generateId('asset'),
      name,
      type: assetType,
      balance: bal,
      balanceDate: assetBalanceDate || todayIso,
      balanceUpdatedAt: target.item?.balanceUpdatedAt || new Date().toISOString(),
      linkedDebtId: assetType === 'property' && assetLinkedDebtId ? assetLinkedDebtId : undefined,
      targetAmount: targetAmt && targetAmt > 0 ? targetAmt : undefined,
      targetDate: assetTargetDate || '',
      autoContributionEnabled: assetType === 'property' ? false : assetAutoEnabled,
      contributionMethod: assetMethod,
      percentageValue: pctVal,
      fixedAmount: fixedVal,
      fixedCadence: assetFixedCadence,
      transferDayOfMonth: Math.min(31, Math.max(1, Number(assetTransferDay) || 25)),
      startDate: target.item?.startDate || todayIso,
      yieldConfig: yieldEnabled
        ? {
            enabled: true,
            annualRatePercent: ratePct,
            rateType: yieldRateType,
            compounding: yieldCompounding,
            payoutMode: yieldPayoutMode,
            payoutFrequency: yieldPayoutFreq,
            payoutDayOfMonth: Math.min(31, Math.max(1, Number(yieldPayoutDay) || 28)),
          }
        : undefined,
      transactions: target.item?.transactions ?? [],
      isActive: target.item?.isActive ?? true,
    });
    onClose();
  };

  const title =
    target.type === 'income'
      ? target.item
        ? 'Edit Income & Paycheck'
        : 'Add Income & Paycheck'
      : target.type === 'expense'
      ? target.item
        ? 'Edit Bill or Expense'
        : 'Add Bill or Expense'
      : target.type === 'debt'
      ? target.item
        ? 'Edit Debt Account'
        : 'Add Debt Account'
      : target.item
      ? 'Edit Asset Account'
      : 'Add Asset Account';

  const bonusDraftCalc = calculateBonusNetAmount({
    bonus: {
      id: 'draft',
      name: bonName || 'Bonus',
      amount: Math.max(0, Number(bonAmount) || 0),
      kind: bonKind,
      date: bonDate || todayIso,
      useSupplementalWithholding: bonSupplemental,
      isActive: true,
    },
    annualBaseWages: grossAndCount.gross * grossAndCount.paychecksPerYear,
    taxConfig: currentTaxConfig,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl max-h-[92vh] flex flex-col">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="modal-title" className="text-lg font-semibold text-slate-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {/* ======================== INCOME FORM ======================== */}
          {target.type === 'income' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Income source name
                </label>
                <input
                  type="text"
                  value={incName}
                  onChange={(e) => setIncName(e.target.value)}
                  placeholder="e.g. Primary Job, Side Hustle, Freelance"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {!target.item && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {INCOME_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setIncName(preset)}
                        className="px-2.5 py-1 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payment frequency
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['hourly', 'Hourly'],
                      ['daily', 'Daily'],
                      ['weekly', 'Weekly'],
                      ['biweekly', 'Biweekly'],
                      ['monthly', 'Monthly'],
                      ['custom', 'Custom'],
                    ] as [IncomeFrequency, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setIncFreq(val)}
                      className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors ${
                        incFreq === val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {incFreq === 'hourly' ? (
                <div className="space-y-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Hourly rate ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={incHourlyRate}
                        onChange={(e) => setIncHourlyRate(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Typical hrs / week
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="168"
                        value={incHoursPerWeek}
                        onChange={(e) => setIncHoursPerWeek(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Paycheck schedule
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['weekly', 'biweekly', 'monthly'] as HourlyPayCadence[]).map((cad) => (
                        <button
                          key={cad}
                          type="button"
                          onClick={() => setIncHourlyCadence(cad)}
                          className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-lg border capitalize ${
                            incHourlyCadence === cad
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {cad}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 flex items-center justify-between pt-2 border-t border-slate-200">
                    <span>Estimated gross paycheck</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(grossAndCount.gross)}
                    </span>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Gross amount per {incFreq === 'custom' ? 'payment' : incFreq.replace('ly', '')} ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={incAmount}
                    onChange={(e) => setIncAmount(e.target.value)}
                    placeholder="1500"
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-base tabular-nums text-slate-900 bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              {/* Schedule details */}
              {incFreq === 'daily' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Earning days per week (1–7)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="7"
                    value={incDaysPerWeek}
                    onChange={(e) => setIncDaysPerWeek(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              {(incFreq === 'weekly' ||
                incFreq === 'biweekly' ||
                (incFreq === 'hourly' && incHourlyCadence !== 'monthly')) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Payday of week
                    </label>
                    <select
                      value={incDayOfWeek}
                      onChange={(e) => setIncDayOfWeek(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                    >
                      {WEEKDAYS.map((day, idx) => (
                        <option key={day} value={idx}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Next / anchor payday
                    </label>
                    <input
                      type="date"
                      value={incAnchorDate}
                      onChange={(e) => setIncAnchorDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              )}

              {(incFreq === 'monthly' ||
                (incFreq === 'hourly' && incHourlyCadence === 'monthly')) && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Day of month paid (1–31)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={incDayOfMonth}
                    onChange={(e) => setIncDayOfMonth(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              {incFreq === 'custom' && (
                <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIncCustomMode('monthDays')}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        incCustomMode === 'monthDays'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Specific Month Dates
                    </button>
                    <button
                      type="button"
                      onClick={() => setIncCustomMode('interval')}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        incCustomMode === 'interval'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Every N Days
                    </button>
                  </div>

                  {incCustomMode === 'monthDays' ? (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-700">
                          Days of month (comma-separated)
                        </label>
                        <button
                          type="button"
                          onClick={() => setIncCustomMonthDays('1, 15')}
                          className="text-xs font-medium text-slate-700 underline underline-offset-2"
                        >
                          Use 1st & 15th
                        </button>
                      </div>
                      <input
                        type="text"
                        value={incCustomMonthDays}
                        onChange={(e) => setIncCustomMonthDays(e.target.value)}
                        placeholder="1, 15"
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Every (days)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={incCustomInterval}
                          onChange={(e) => setIncCustomInterval(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Starting date
                        </label>
                        <input
                          type="date"
                          value={incAnchorDate}
                          onChange={(e) => setIncAnchorDate(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Paycheck Tax Calculator */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Paycheck Tax Calculator
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Turn off if entering net take-home pay or untaxed cash side income
                    </p>
                  </div>
                  <div className="flex items-center p-0.5 bg-slate-200/80 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setTaxEnabled(false)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        !taxEnabled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Off
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaxEnabled(true)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        taxEnabled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      On
                    </button>
                  </div>
                </div>

                {taxEnabled && (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Tax year
                        </label>
                        <select
                          value={taxYear}
                          onChange={(e) => setTaxYear(Number(e.target.value) as TaxYear)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value={2026}>2026</option>
                          <option value={2025}>2025</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          State
                        </label>
                        <select
                          value={taxStateCode}
                          onChange={(e) => {
                            setTaxStateCode(e.target.value);
                            setTaxLocalCode('');
                          }}
                          className="w-full min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="">Federal only</option>
                          {US_STATES.map((st) => (
                            <option key={st.code} value={st.code}>
                              {st.name} ({st.code})
                              {st.supportStatus === 'unsupported'
                                ? ' — Override req.'
                                : st.supportStatus === 'no_tax'
                                ? ' — No tax'
                                : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Filing status
                        </label>
                        <select
                          value={taxFilingStatus}
                          onChange={(e) => setTaxFilingStatus(e.target.value as FilingStatus)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="single">Single</option>
                          <option value="married_jointly">Married Jointly</option>
                          <option value="married_separately">Married Separately</option>
                          <option value="head_of_household">Head of Household</option>
                        </select>
                      </div>
                    </div>

                    {/* Local tax & W-4 options */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Local / city tax
                        </label>
                        <select
                          value={taxLocalCode}
                          onChange={(e) => setTaxLocalCode(e.target.value)}
                          className="w-full min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="">None</option>
                          {(selectedStateRules?.localOptions ?? []).map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                          <option value="CUSTOM">Custom local rate (%)</option>
                        </select>
                      </div>

                      {taxLocalCode === 'CUSTOM' ? (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Custom local rate (%)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="25"
                            value={taxCustomLocalRatePct}
                            onChange={(e) => setTaxCustomLocalRatePct(e.target.value)}
                            placeholder="e.g. 2.0"
                            className="w-full min-h-[40px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                      ) : (
                        <div className="flex items-end pb-1">
                          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={taxMultJobs}
                              onChange={(e) => setTaxMultJobs(e.target.checked)}
                              className="w-4 h-4 rounded border-slate-300 text-slate-900"
                            />
                            <span>Multiple jobs / spouse works (W-4 2c)</span>
                          </label>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          W-4 dependents credit ($/yr)
                        </label>
                        <input
                          type="number"
                          step="100"
                          min="0"
                          value={taxDependentsCredit}
                          onChange={(e) => setTaxDependentsCredit(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Extra W-4 withholding ($/check)
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          value={taxExtraWithholding}
                          onChange={(e) => setTaxExtraWithholding(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>

                    {taxStateCode === 'WA' && (
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={taxWaCares}
                          onChange={(e) => setTaxWaCares(e.target.checked)}
                          className="w-4 h-4 rounded border-slate-300 text-slate-900"
                        />
                        <span>Include WA Cares Fund (0.58% long-term care payroll tax)</span>
                      </label>
                    )}

                    {/* Unsupported State Warning */}
                    {paycheckPreview.unsupportedReasons.length > 0 && (
                      <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <div>
                          {paycheckPreview.unsupportedReasons.map((r, i) => (
                            <p key={i}>{r}</p>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* State tax source & special notes */}
                    {selectedStateRules && (
                      <p className="text-[11px] text-slate-500">
                        Source: {selectedStateRules.source}
                        {selectedStateRules.notes?.[0] ? ` · ${selectedStateRules.notes[0]}` : ''}
                      </p>
                    )}

                    {/* Itemized Estimates & Pay-Stub Line Overrides */}
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Paycheck Breakdown (
                          {paycheckPreview.isEstimate ? 'Estimated' : 'Pay-Stub Override'})
                        </span>
                        {paycheckPreview.wasOverridden && (
                          <button
                            type="button"
                            onClick={clearOverrides}
                            className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
                          >
                            Reset overrides
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5 text-xs">
                        {(
                          [
                            ['Federal withholding', ovFederal, setOvFederal, paycheckPreview.taxes.federal],
                            [
                              'Social Security',
                              ovSocialSecurity,
                              setOvSocialSecurity,
                              paycheckPreview.taxes.socialSecurity,
                            ],
                            ['Medicare', ovMedicare, setOvMedicare, paycheckPreview.taxes.medicare],
                            [
                              `State tax (${taxStateCode || 'None'})`,
                              ovState,
                              setOvState,
                              paycheckPreview.taxes.state,
                            ],
                            [
                              'State payroll (SDI/PFML)',
                              ovStatePayroll,
                              setOvStatePayroll,
                              paycheckPreview.taxes.statePayroll,
                            ],
                            ['Local tax', ovLocal, setOvLocal, paycheckPreview.taxes.local],
                          ] as [string, string, (v: string) => void, number][]
                        ).map(([label, val, setter, calcVal]) => (
                          <div key={label} className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">{label}</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-slate-400">Override:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={val}
                                onChange={(e) => setter(e.target.value)}
                                placeholder={String(calcVal)}
                                className="w-24 px-2 py-1 text-right font-mono text-xs tabular-nums bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-slate-900">Net Take-Home Pay</span>
                          {paycheckPreview.preTaxFederalDeductions +
                            paycheckPreview.postTaxDeductions >
                            0 && (
                            <span className="block text-[11px] text-slate-500">
                              After taxes &{' '}
                              {formatCurrency(
                                grossAndCount.gross -
                                  paycheckPreview.taxes.total -
                                  paycheckPreview.calculatedNetPay
                              )}{' '}
                              deductions
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-400">Net override:</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={ovNetPay}
                            onChange={(e) => setOvNetPay(e.target.value)}
                            placeholder={String(paycheckPreview.calculatedNetPay)}
                            className="w-28 px-2 py-1 text-right font-mono text-sm font-semibold tabular-nums text-emerald-700 bg-emerald-50/50 border border-emerald-200 rounded-md focus:bg-white focus:border-slate-900 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Collapsed Advanced Options: Payroll Deductions & Bonuses */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-semibold text-slate-800 transition-colors"
                >
                  <span>
                    Advanced Options: Payroll Deductions & Bonuses
                    {(deductions.length > 0 || bonuses.length > 0) &&
                      ` (${deductions.length} ded · ${bonuses.length} bonus)`}
                  </span>
                  {showAdvanced ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="p-4 space-y-5 bg-white">
                    {/* Payroll Deductions Section */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            Payroll Deductions
                          </div>
                          <p className="text-[11px] text-slate-500">
                            401(k), Health, HSA/FSA, child support, garnishments, or custom
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAddDed((v) => !v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Deduction</span>
                        </button>
                      </div>

                      {deductions.map((d) => {
                        const linkedAsset = assets.find((a) => a.id === d.linkedAssetId);
                        return (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{d.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {DEDUCTION_CATEGORY_LABELS[d.category]} ·{' '}
                                {d.amountType === 'percentage'
                                  ? `${d.amount}%`
                                  : `${formatCurrency(d.amount)} ${d.frequency.replace('_', ' ')}`}
                                {linkedAsset ? ` → ${linkedAsset.name}` : ''}
                                {d.employerMatchType && d.employerMatchType !== 'none'
                                  ? ` (+${
                                      d.employerMatchType === 'percentage'
                                        ? `${d.employerMatchAmount}%`
                                        : formatCurrency(d.employerMatchAmount ?? 0)
                                    } match)`
                                  : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setDeductions((prev) => prev.filter((item) => item.id !== d.id))
                              }
                              aria-label={`Remove ${d.name}`}
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}

                      {showAddDed && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Category
                              </label>
                              <select
                                value={dedCategory}
                                onChange={(e) =>
                                  setDedCategory(e.target.value as DeductionCategory)
                                }
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                              >
                                {(Object.keys(DEDUCTION_CATEGORY_LABELS) as DeductionCategory[]).map(
                                  (cat) => (
                                    <option key={cat} value={cat}>
                                      {DEDUCTION_CATEGORY_LABELS[cat]}
                                    </option>
                                  )
                                )}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Label (optional)
                              </label>
                              <input
                                type="text"
                                value={dedName}
                                onChange={(e) => setDedName(e.target.value)}
                                placeholder={DEDUCTION_CATEGORY_LABELS[dedCategory]}
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>

                          {(dedCategory === 'child_support' || dedCategory === 'garnishment') && (
                            <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                              Uses the exact post-tax dollar or percentage amount you enter. Does
                              not calculate legal obligations.
                            </p>
                          )}

                          {dedCategory === 'custom' && (
                            <div className="flex flex-wrap gap-3 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                              <label className="inline-flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={dedCustomFed}
                                  onChange={(e) => setDedCustomFed(e.target.checked)}
                                />
                                <span>Pre-tax Federal</span>
                              </label>
                              <label className="inline-flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={dedCustomState}
                                  onChange={(e) => setDedCustomState(e.target.checked)}
                                />
                                <span>Pre-tax State</span>
                              </label>
                              <label className="inline-flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={dedCustomFica}
                                  onChange={(e) => setDedCustomFica(e.target.checked)}
                                />
                                <span>Pre-tax FICA</span>
                              </label>
                            </div>
                          )}

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Type
                              </label>
                              <select
                                value={dedAmountType}
                                onChange={(e) =>
                                  setDedAmountType(e.target.value as 'fixed' | 'percentage')
                                }
                                className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                              >
                                <option value="percentage">% of gross</option>
                                <option value="fixed">Fixed ($)</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {dedAmountType === 'percentage' ? 'Percent (%)' : 'Amount ($)'}
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={dedAmount}
                                onChange={(e) => setDedAmount(e.target.value)}
                                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Frequency
                              </label>
                              <select
                                value={dedAmountType === 'percentage' ? 'per_paycheck' : dedFreq}
                                disabled={dedAmountType === 'percentage'}
                                onChange={(e) => setDedFreq(e.target.value as DeductionFrequency)}
                                className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg disabled:opacity-50"
                              >
                                <option value="per_paycheck">Per paycheck</option>
                                <option value="weekly">Weekly</option>
                                <option value="biweekly">Biweekly</option>
                                <option value="monthly">Monthly</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Start date (optional)
                              </label>
                              <input
                                type="date"
                                value={dedStartDate}
                                onChange={(e) => setDedStartDate(e.target.value)}
                                className="w-full min-h-[38px] px-2 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                End date (optional)
                              </label>
                              <input
                                type="date"
                                value={dedEndDate}
                                onChange={(e) => setDedEndDate(e.target.value)}
                                className="w-full min-h-[38px] px-2 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>

                          {/* Link to Asset Account + Inline Create */}
                          <div className="space-y-2 pt-1 border-t border-slate-200">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-medium text-slate-700">
                                Credit to Asset account (optional)
                              </label>
                              <button
                                type="button"
                                onClick={() => setShowInlineAssetCreator((v) => !v)}
                                className="text-[11px] font-medium text-slate-700 underline underline-offset-2"
                              >
                                {showInlineAssetCreator ? 'Cancel new asset' : '+ Create new asset'}
                              </button>
                            </div>

                            {showInlineAssetCreator && (
                              <div className="grid grid-cols-12 gap-2 bg-white border border-slate-200 rounded-lg p-2">
                                <input
                                  type="text"
                                  value={inlineAssetName}
                                  onChange={(e) => setInlineAssetName(e.target.value)}
                                  placeholder="e.g. Employer 401(k)"
                                  className="col-span-6 px-2 py-1.5 text-xs border border-slate-300 rounded-md"
                                />
                                <select
                                  value={inlineAssetType}
                                  onChange={(e) => setInlineAssetType(e.target.value as AssetType)}
                                  className="col-span-4 px-2 py-1.5 text-xs border border-slate-300 rounded-md"
                                >
                                  <option value="retirement">Retirement</option>
                                  <option value="savings">Savings</option>
                                  <option value="investing">Investing</option>
                                  <option value="other">Other</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={handleCreateInlineAsset}
                                  className="col-span-2 px-2 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md"
                                >
                                  Add
                                </button>
                              </div>
                            )}

                            <select
                              value={dedLinkedAssetId}
                              onChange={(e) => setDedLinkedAssetId(e.target.value)}
                              className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                            >
                              <option value="">Not linked to an asset</option>
                              {assets.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name} ({a.type})
                                </option>
                              ))}
                            </select>

                            {dedLinkedAssetId && (
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                    Employer match (asset only)
                                  </label>
                                  <select
                                    value={dedMatchType}
                                    onChange={(e) =>
                                      setDedMatchType(
                                        e.target.value as 'none' | 'fixed' | 'percentage'
                                      )
                                    }
                                    className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                                  >
                                    <option value="none">No match</option>
                                    <option value="percentage">% of gross paycheck</option>
                                    <option value="fixed">Fixed $ per paycheck</option>
                                  </select>
                                </div>
                                {dedMatchType !== 'none' && (
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                      Match {dedMatchType === 'percentage' ? '(%)' : '($)'}
                                    </label>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      value={dedMatchAmount}
                                      onChange={(e) => setDedMatchAmount(e.target.value)}
                                      className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setShowAddDed(false)}
                              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleAddDeduction}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg"
                            >
                              Save Deduction
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Bonuses & Commissions Section */}
                    <div className="pt-4 border-t border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            Bonuses & Commissions
                          </div>
                          <p className="text-[11px] text-slate-500">
                            One-time bonuses never repeat in recurring balance; supplemental rules
                            apply
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAddBonus((v) => !v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Bonus</span>
                        </button>
                      </div>

                      {bonuses.map((b) => (
                        <div
                          key={b.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <div>
                            <div className="font-medium text-slate-900">{b.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {formatCurrency(b.amount)} gross ·{' '}
                              {b.kind === 'one_time'
                                ? `One-time on ${b.date}`
                                : `Recurring ${b.recurringFrequency}`}
                              {b.useSupplementalWithholding ? ' · 22%/37% supplemental' : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setBonuses((prev) => prev.filter((item) => item.id !== b.id))
                            }
                            aria-label={`Remove ${b.name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}

                      {showAddBonus && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Bonus / commission name
                              </label>
                              <input
                                type="text"
                                value={bonName}
                                onChange={(e) => setBonName(e.target.value)}
                                placeholder="e.g. Annual Bonus"
                                className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Gross amount ($)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={bonAmount}
                                onChange={(e) => setBonAmount(e.target.value)}
                                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Payment type
                              </label>
                              <select
                                value={bonKind}
                                onChange={(e) =>
                                  setBonKind(e.target.value as 'one_time' | 'recurring')
                                }
                                className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                              >
                                <option value="one_time">One-time</option>
                                <option value="recurring">Recurring</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {bonKind === 'one_time' ? 'Payment date' : 'Starting date'}
                              </label>
                              <input
                                type="date"
                                value={bonDate}
                                onChange={(e) => setBonDate(e.target.value)}
                                className="w-full min-h-[38px] px-2 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            {bonKind === 'recurring' && (
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Cadence
                                </label>
                                <select
                                  value={bonRecFreq}
                                  onChange={(e) =>
                                    setBonRecFreq(
                                      e.target.value as 'monthly' | 'quarterly' | 'annually'
                                    )
                                  }
                                  className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                                >
                                  <option value="monthly">Monthly</option>
                                  <option value="quarterly">Quarterly</option>
                                  <option value="annually">Annually</option>
                                </select>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <label className="inline-flex items-center gap-1.5 text-slate-700">
                              <input
                                type="checkbox"
                                checked={bonSupplemental}
                                onChange={(e) => setBonSupplemental(e.target.checked)}
                              />
                              <span>IRS supplemental withholding (22% / 37%)</span>
                            </label>
                            <span className="font-mono text-emerald-700 font-medium tabular-nums">
                              Est. net: {formatCurrency(bonusDraftCalc.net)}
                            </span>
                          </div>

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowAddBonus(false)}
                              className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleAddBonus}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg"
                            >
                              Save Bonus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ======================== EXPENSE FORM ======================== */}
          {target.type === 'expense' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Expense or bill name
                </label>
                <input
                  type="text"
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="e.g. Rent, Groceries, Car Insurance"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {!target.item && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {EXPENSE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setExpName(preset);
                          if (preset === 'Housing') {
                            setExpCategory('housing');
                            setExpKind('fixed');
                          } else if (preset === 'Car Payment') {
                            setExpCategory('auto');
                            setExpKind('fixed');
                          } else if (preset === 'Groceries' || preset === 'Gas') {
                            setExpCategory('general');
                            setExpKind('variable');
                          } else {
                            setExpCategory('general');
                            setExpKind('fixed');
                          }
                        }}
                        className="px-2.5 py-1 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      ['general', 'General'],
                      ['housing', 'Housing'],
                      ['auto', 'Car Payment'],
                      ['debt_payment', 'Debt Payment'],
                    ] as [ExpenseCategory, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setExpCategory(val);
                        if (val !== 'general') setExpKind('fixed');
                      }}
                      className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
                        expCategory === val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {expCategory === 'housing' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">Housing Type</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setExpHousingMode('rent');
                        setExpLoanLinkMode('none');
                      }}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        expHousingMode === 'rent'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Rent (No Debt)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExpHousingMode('mortgage');
                        if (expLoanLinkMode === 'none') {
                          setExpLoanLinkMode(
                            debts.some((d) => d.isActive && d.category === 'mortgage')
                              ? 'existing'
                              : 'new'
                          );
                        }
                      }}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        expHousingMode === 'mortgage'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Mortgage (Loan)
                    </button>
                  </div>
                </div>
              )}

              {expCategory === 'auto' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">Car Payment Type</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setExpAutoMode('lease');
                        setExpLoanLinkMode('none');
                      }}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        expAutoMode === 'lease'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Lease (No Debt)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExpAutoMode('loan');
                        if (expLoanLinkMode === 'none') {
                          setExpLoanLinkMode(
                            debts.some((d) => d.isActive && d.category === 'auto')
                              ? 'existing'
                              : 'new'
                          );
                        }
                      }}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                        expAutoMode === 'loan'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Auto Loan
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Amount ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="100"
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-base tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Expense type
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl min-h-[44px]">
                    <button
                      type="button"
                      onClick={() => setExpKind('fixed')}
                      className={`text-xs font-medium rounded-lg transition-colors ${
                        expKind === 'fixed'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Fixed
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpKind('variable')}
                      className={`text-xs font-medium rounded-lg transition-colors ${
                        expKind === 'variable'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Variable
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payment frequency
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {(
                    [
                      ['weekly', 'Weekly'],
                      ['biweekly', 'Biweekly'],
                      ['monthly', 'Monthly'],
                      ['annually', 'Annually'],
                      ['custom', 'Custom'],
                    ] as [ExpenseFrequency, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setExpFreq(val)}
                      className={`min-h-[40px] px-2.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                        expFreq === val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {expFreq === 'monthly' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Due day of month (1–31)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={expDayOfMonth}
                    onChange={(e) => setExpDayOfMonth(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              )}

              {(expFreq === 'weekly' || expFreq === 'biweekly') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Payment day
                    </label>
                    <select
                      value={expDayOfWeek}
                      onChange={(e) => setExpDayOfWeek(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                    >
                      {WEEKDAYS.map((day, idx) => (
                        <option key={day} value={idx}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Next / anchor date
                    </label>
                    <input
                      type="date"
                      value={expAnchorDate}
                      onChange={(e) => setExpAnchorDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              )}

              {expFreq === 'annually' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Due month
                    </label>
                    <select
                      value={expMonthOfYear}
                      onChange={(e) => setExpMonthOfYear(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                    >
                      {MONTHS.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Day (1–31)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={expDayOfMonth}
                      onChange={(e) => setExpDayOfMonth(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              )}

              {expFreq === 'custom' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Every (days)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={expCustomInterval}
                      onChange={(e) => setExpCustomInterval(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Starting date
                    </label>
                    <input
                      type="date"
                      value={expAnchorDate}
                      onChange={(e) => setExpAnchorDate(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              )}

              {/* Linked Debt & Payment Breakdown for Mortgage / Auto Loan / Debt Payment */}
              {((expCategory === 'housing' && expHousingMode === 'mortgage') ||
                (expCategory === 'auto' && expAutoMode === 'loan') ||
                expCategory === 'debt_payment') && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Linked Loan / Debt</div>
                    <p className="text-[11px] text-slate-500">
                      Only principal reduces loan balance. Scheduled payments stop at $0 payoff.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['none', 'No Debt Link'],
                        ['existing', 'Existing Debt'],
                        ['new', 'Create Debt'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setExpLoanLinkMode(val)}
                        className={`min-h-[36px] px-2 py-1.5 text-xs font-medium rounded-lg border ${
                          expLoanLinkMode === val
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {expLoanLinkMode === 'existing' && (
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Select debt account
                      </label>
                      <select
                        value={expLinkedDebtId}
                        onChange={(e) => setExpLinkedDebtId(e.target.value)}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                      >
                        <option value="">Choose a debt account...</option>
                        {debts.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({formatCurrency(-d.balance)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {expLoanLinkMode === 'new' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Amount owed ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={newLoanBalance}
                          onChange={(e) => setNewLoanBalance(e.target.value)}
                          placeholder="e.g. 240000"
                          className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          APR % (optional)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={newLoanApr}
                          onChange={(e) => setNewLoanApr(e.target.value)}
                          placeholder="Blank = Estimated"
                          className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>
                  )}

                  {expLoanLinkMode !== 'none' && (
                    <div className="pt-2 border-t border-slate-200 space-y-2.5">
                      <div className="text-[11px] font-semibold text-slate-700">
                        Non-principal portion per payment (optional)
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Escrow ($)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={expEscrow}
                            onChange={(e) => setExpEscrow(e.target.value)}
                            placeholder="0"
                            className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Insurance ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={expInsurance}
                            onChange={(e) => setExpInsurance(e.target.value)}
                            placeholder="0"
                            className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">Fees ($)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={expFees}
                            onChange={(e) => setExpFees(e.target.value)}
                            placeholder="0"
                            className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="checkbox"
                          checked={expBreakdownProvided}
                          onChange={(e) => setExpBreakdownProvided(e.target.checked)}
                        />
                        <span>Payment breakdown confirmed (otherwise balance stays Estimated)</span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Optional Property Value Asset for Housing or Auto */}
              {(expCategory === 'housing' || expCategory === 'auto') && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {expCategory === 'housing'
                        ? 'Home Property Value (Optional Asset)'
                        : 'Vehicle Value (Optional Asset)'}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Track current market value under Assets · Property linked to this schedule
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['none', 'Do Not Track'],
                        ['existing', 'Existing Property'],
                        ['new', 'Add Value'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setExpPropertyMode(val)}
                        className={`min-h-[36px] px-2 py-1.5 text-xs font-medium rounded-lg border ${
                          expPropertyMode === val
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {expPropertyMode === 'existing' && (
                    <select
                      value={expLinkedPropertyId}
                      onChange={(e) => setExpLinkedPropertyId(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                    >
                      <option value="">Select Property asset...</option>
                      {assets
                        .filter((a) => a.type === 'property')
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} ({formatCurrency(a.balance)})
                          </option>
                        ))}
                    </select>
                  )}

                  {expPropertyMode === 'new' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={newPropertyName}
                        onChange={(e) => setNewPropertyName(e.target.value)}
                        placeholder={expCategory === 'housing' ? 'Primary Home' : 'Vehicle'}
                        className="w-full min-h-[40px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={newPropertyValue}
                        onChange={(e) => setNewPropertyValue(e.target.value)}
                        placeholder="Current value ($)"
                        className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Credit Card Charge option for General / Rent / Lease Expenses */}
              {!((expCategory === 'housing' && expHousingMode === 'mortgage') ||
                (expCategory === 'auto' && expAutoMode === 'loan') ||
                expCategory === 'debt_payment') &&
                debts.some((d) => d.isActive && d.category === 'credit_card') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Payment method
                    </label>
                    <select
                      value={expChargedCardId}
                      onChange={(e) => setExpChargedCardId(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl"
                    >
                      <option value="">Cash / Checking (reduces cash directly)</option>
                      {debts
                        .filter((d) => d.isActive && d.category === 'credit_card')
                        .map((card) => (
                          <option key={card.id} value={card.id}>
                            Credit Card: {card.name} (counts as expense & raises card balance)
                          </option>
                        ))}
                    </select>
                  </div>
                )}
            </>
          )}

          {/* ======================== ASSET FORM ======================== */}
          {target.type === 'asset' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Asset account name
                </label>
                <input
                  type="text"
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="e.g. Emergency Fund, Employer 401(k), Brokerage"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {!target.item && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {ASSET_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setAssetName(preset.name);
                          setAssetType(preset.type);
                        }}
                        className="px-2.5 py-1 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Account category
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  {(
                    [
                      ['savings', 'Savings'],
                      ['retirement', 'Retirement'],
                      ['investing', 'Investing'],
                      ['property', 'Property'],
                      ['other', 'Other'],
                    ] as [AssetType, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAssetType(val)}
                      className={`min-h-[40px] px-2 py-2 text-xs font-medium rounded-xl border transition-colors ${
                        assetType === val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {assetType === 'property' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Linked mortgage or auto loan (optional)
                  </label>
                  <select
                    value={assetLinkedDebtId}
                    onChange={(e) => setAssetLinkedDebtId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="">No linked loan</option>
                    {debts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({formatCurrency(-d.balance)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Current balance ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={assetBalance}
                    onChange={(e) => setAssetBalance(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Balance as-of date
                  </label>
                  <input
                    type="date"
                    value={assetBalanceDate}
                    onChange={(e) => setAssetBalanceDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Target amount (optional $)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={assetTarget}
                    onChange={(e) => setAssetTarget(e.target.value)}
                    placeholder="No target"
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Target date (optional)
                  </label>
                  <input
                    type="date"
                    value={assetTargetDate}
                    onChange={(e) => setAssetTargetDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              {/* Automated Take-Home Contributions */}
              {assetType !== 'property' && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Automated Take-Home Transfers
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Auto-listed under Expenses · Savings & Investing (payroll 401k/HSA go on Income)
                    </p>
                  </div>
                  <div className="flex items-center p-0.5 bg-slate-200/80 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setAssetAutoEnabled(true)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        assetAutoEnabled
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssetAutoEnabled(false)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        !assetAutoEnabled
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      OFF
                    </button>
                  </div>
                </div>

                {assetAutoEnabled && (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAssetMethod('percentage')}
                        className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                          assetMethod === 'percentage'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        % of net paycheck
                      </button>
                      <button
                        type="button"
                        onClick={() => setAssetMethod('fixed')}
                        className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                          assetMethod === 'fixed'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Fixed dollar amount
                      </button>
                    </div>

                    {assetMethod === 'percentage' ? (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Percentage of each paycheck (%)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={assetPct}
                          onChange={(e) => setAssetPct(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Transfer amount ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={assetFixedAmt}
                            onChange={(e) => setAssetFixedAmt(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Schedule
                          </label>
                          <select
                            value={assetFixedCadence}
                            onChange={(e) =>
                              setAssetFixedCadence(e.target.value as SavingsFixedCadence)
                            }
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                          >
                            <option value="per_paycheck">Per paycheck</option>
                            <option value="weekly">Weekly</option>
                            <option value="biweekly">Biweekly</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {assetMethod === 'fixed' && assetFixedCadence === 'monthly' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Monthly transfer day (1–31)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          value={assetTransferDay}
                          onChange={(e) => setAssetTransferDay(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
              )}

              {/* Expected Annual Yield */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Expected Annual Yield (Optional)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Auto-generates a linked yield estimate without altering your actual balance
                    </p>
                  </div>
                  <div className="flex items-center p-0.5 bg-slate-200/80 rounded-lg shrink-0">
                    <button
                      type="button"
                      onClick={() => setYieldEnabled(false)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        !yieldEnabled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Off
                    </button>
                    <button
                      type="button"
                      onClick={() => setYieldEnabled(true)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md ${
                        yieldEnabled ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      On
                    </button>
                  </div>
                </div>

                {yieldEnabled && (
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Annual rate (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={yieldRatePct}
                          onChange={(e) => setYieldRatePct(e.target.value)}
                          className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Rate type
                        </label>
                        <select
                          value={yieldRateType}
                          onChange={(e) => setYieldRateType(e.target.value as YieldRateType)}
                          className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="apy">APY (effective)</option>
                          <option value="apr">APR (nominal)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Compounding
                        </label>
                        <select
                          value={yieldCompounding}
                          disabled={yieldRateType === 'apy'}
                          onChange={(e) =>
                            setYieldCompounding(e.target.value as YieldCompounding)
                          }
                          className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg disabled:opacity-50"
                        >
                          <option value="daily">Daily</option>
                          <option value="monthly">Monthly</option>
                          <option value="quarterly">Quarterly</option>
                          <option value="annually">Annually</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Where yield goes
                        </label>
                        <select
                          value={yieldPayoutMode}
                          onChange={(e) =>
                            setYieldPayoutMode(e.target.value as YieldPayoutMode)
                          }
                          className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="stays_in_account">
                            Stays in account (projected growth only)
                          </option>
                          <option value="paid_out">
                            Paid out to me (included in cash flow)
                          </option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Payout freq
                          </label>
                          <select
                            value={yieldPayoutFreq}
                            onChange={(e) =>
                              setYieldPayoutFreq(
                                e.target.value as 'monthly' | 'quarterly' | 'annually'
                              )
                            }
                            className="w-full min-h-[38px] px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                          >
                            <option value="monthly">Monthly</option>
                            <option value="quarterly">Quarterly</option>
                            <option value="annually">Annually</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Payout day
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            value={yieldPayoutDay}
                            onChange={(e) => setYieldPayoutDay(e.target.value)}
                            className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="text-slate-600">
                        Effective APY:{' '}
                        <strong className="font-mono text-slate-900">
                          {yieldPreview.effectiveApyPercent}%
                        </strong>
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        Est. {formatCurrency(yieldPreview.annualYieldAmount)}/yr
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ======================== DEBT FORM ======================== */}
          {target.type === 'debt' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Debt name
                </label>
                <input
                  type="text"
                  value={debtName}
                  onChange={(e) => setDebtName(e.target.value)}
                  placeholder="e.g. Visa Sapphire, Auto Loan, Home Mortgage"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {!target.item && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {DEBT_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setDebtName(preset.name);
                          setDebtCategory(preset.category);
                        }}
                        className="px-2.5 py-1 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Debt category
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      ['credit_card', 'Credit Card'],
                      ['auto', 'Auto'],
                      ['mortgage', 'Mortgage'],
                      ['student', 'Student'],
                      ['personal', 'Personal'],
                      ['medical', 'Medical'],
                      ['other', 'Other'],
                    ] as [DebtCategory, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDebtCategory(val)}
                      className={`min-h-[38px] px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
                        debtCategory === val
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Current balance owed ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={debtBalance}
                    onChange={(e) => setDebtBalance(e.target.value)}
                    placeholder="e.g. 4500"
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-base tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Balance as-of date
                  </label>
                  <input
                    type="date"
                    value={debtBalanceDate}
                    onChange={(e) => setDebtBalanceDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                Displayed as negative against Net Worth. Adding an existing debt is not counted as
                income or a new expense.
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    APR % (optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={debtApr}
                    onChange={(e) => setDebtApr(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Min payment ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={debtMinPay}
                    onChange={(e) => setDebtMinPay(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Due day (1–31)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={debtDueDay}
                    onChange={(e) => setDebtDueDay(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[42px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              {assets.some((a) => a.type === 'property') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Linked Property asset (optional)
                  </label>
                  <select
                    value={debtLinkedAssetId}
                    onChange={(e) => setDebtLinkedAssetId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="">No linked property</option>
                    {assets
                      .filter((a) => a.type === 'property')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({formatCurrency(a.balance)})
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-6 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              {target.item ? 'Save Changes' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
