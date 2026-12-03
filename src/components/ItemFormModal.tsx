import React, { useEffect, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import {
  CustomScheduleMode,
  ExpenseFrequency,
  ExpenseItem,
  ExpenseKind,
  HourlyPayCadence,
  IncomeFrequency,
  IncomeSource,
  SavingsContributionMethod,
  SavingsFixedCadence,
  SavingsGoal,
} from '../types/finance';
import { formatCurrency, toISODate } from '../utils/financeMath';
import { estimatePaycheckTax, US_STATES } from '../utils/statesTax';

export type ModalTarget =
  | { type: 'income'; item?: IncomeSource }
  | { type: 'expense'; item?: ExpenseItem }
  | { type: 'savings'; item?: SavingsGoal };

interface ItemFormModalProps {
  target: ModalTarget | null;
  onClose: () => void;
  onSaveIncome: (income: IncomeSource) => void;
  onSaveExpense: (expense: ExpenseItem) => void;
  onSaveSavings: (goal: SavingsGoal) => void;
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

const SAVINGS_PRESETS = [
  'Emergency Fund',
  'Vacation',
  'New Car',
  'Moving Expenses',
  'General Savings',
];

const EXPENSE_PRESETS = ['Rent', 'Car Payment', 'Insurance', 'Phone Bill', 'Groceries', 'Gas'];
const INCOME_PRESETS = ['Primary Job', 'Side Hustle', 'Freelance Work', 'Vending Machine'];

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const ItemFormModal: React.FC<ItemFormModalProps> = ({
  target,
  onClose,
  onSaveIncome,
  onSaveExpense,
  onSaveSavings,
}) => {
  const todayIso = toISODate(new Date());

  // Income state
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
  const [incTaxState, setIncTaxState] = useState('');
  const [incTaxPerPaycheck, setIncTaxPerPaycheck] = useState('');

  // Expense state
  const [expName, setExpName] = useState('');
  const [expKind, setExpKind] = useState<ExpenseKind>('fixed');
  const [expAmount, setExpAmount] = useState('');
  const [expFreq, setExpFreq] = useState<ExpenseFrequency>('monthly');
  const [expDayOfMonth, setExpDayOfMonth] = useState('1');
  const [expMonthOfYear, setExpMonthOfYear] = useState(1);
  const [expDayOfWeek, setExpDayOfWeek] = useState(1);
  const [expAnchorDate, setExpAnchorDate] = useState(todayIso);
  const [expCustomInterval, setExpCustomInterval] = useState('14');

  // Savings state
  const [savName, setSavName] = useState('');
  const [savTarget, setSavTarget] = useState('1000');
  const [savCurrent, setSavCurrent] = useState('0');
  const [savTargetDate, setSavTargetDate] = useState('');
  const [savAutoEnabled, setSavAutoEnabled] = useState(true);
  const [savMethod, setSavMethod] = useState<SavingsContributionMethod>('percentage');
  const [savPct, setSavPct] = useState('10');
  const [savFixedAmt, setSavFixedAmt] = useState('150');
  const [savFixedCadence, setSavFixedCadence] = useState<SavingsFixedCadence>('per_paycheck');
  const [savTransferDay, setSavTransferDay] = useState('25');

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setError(null);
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
        setIncTaxState(item.taxState ?? '');
        setIncTaxPerPaycheck(
          item.taxPerPaycheck && item.taxPerPaycheck > 0 ? String(item.taxPerPaycheck) : ''
        );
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
        setIncTaxState('');
        setIncTaxPerPaycheck('');
      }
    } else if (target.type === 'expense') {
      const item = target.item;
      if (item) {
        setExpName(item.name);
        setExpKind(item.kind);
        setExpAmount(String(item.amount || ''));
        setExpFreq(item.frequency);
        setExpDayOfMonth(String(item.dayOfMonth ?? 1));
        setExpMonthOfYear(item.monthOfYear ?? 1);
        setExpDayOfWeek(item.dayOfWeek ?? 1);
        setExpAnchorDate(item.anchorDate || todayIso);
        setExpCustomInterval(String(item.customIntervalDays ?? 14));
      } else {
        setExpName('');
        setExpKind('fixed');
        setExpAmount('');
        setExpFreq('monthly');
        setExpDayOfMonth('1');
        setExpMonthOfYear(1);
        setExpDayOfWeek(1);
        setExpAnchorDate(todayIso);
        setExpCustomInterval('14');
      }
    } else if (target.type === 'savings') {
      const item = target.item;
      if (item) {
        setSavName(item.name);
        setSavTarget(String(item.targetAmount || ''));
        setSavCurrent(String(item.currentSaved || 0));
        setSavTargetDate(item.targetDate || '');
        setSavAutoEnabled(item.autoEnabled);
        setSavMethod(item.contributionMethod);
        setSavPct(String(item.percentageValue || 0));
        setSavFixedAmt(String(item.fixedAmount || 0));
        setSavFixedCadence(item.fixedCadence);
        setSavTransferDay(String(item.transferDayOfMonth || 25));
      } else {
        setSavName('');
        setSavTarget('1000');
        setSavCurrent('0');
        setSavTargetDate('');
        setSavAutoEnabled(true);
        setSavMethod('percentage');
        setSavPct('10');
        setSavFixedAmt('150');
        setSavFixedCadence('per_paycheck');
        setSavTransferDay('25');
      }
    }
  }, [target, todayIso]);

  if (!target) return null;

  const getCurrentGrossPaycheckAndCount = (): { gross: number; paychecksPerYear: number } => {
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
  };

  const handleStateChange = (newCode: string) => {
    setIncTaxState(newCode);
    if (!newCode) {
      setIncTaxPerPaycheck('');
      return;
    }
    const { gross, paychecksPerYear } = getCurrentGrossPaycheckAndCount();
    if (gross > 0 && incTaxPerPaycheck.trim() === '') {
      const est = estimatePaycheckTax(gross * paychecksPerYear, paychecksPerYear, newCode);
      setIncTaxPerPaycheck(est > 0 ? String(est) : '');
    }
  };

  const handleEstimateTax = () => {
    const { gross, paychecksPerYear } = getCurrentGrossPaycheckAndCount();
    if (!(gross > 0)) return;
    const est = estimatePaycheckTax(gross * paychecksPerYear, paychecksPerYear, incTaxState);
    setIncTaxPerPaycheck(String(est));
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

      const parsedTax = Math.max(0, Number(incTaxPerPaycheck) || 0);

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
          taxState: incTaxState,
          taxPerPaycheck: parsedTax,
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
        taxState: incTaxState,
        taxPerPaycheck: parsedTax,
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

      onSaveExpense({
        id: target.item?.id ?? generateId('exp'),
        name,
        kind: expKind,
        amount,
        frequency: expFreq,
        dayOfMonth: Math.min(31, Math.max(1, Number(expDayOfMonth) || 1)),
        monthOfYear: expMonthOfYear,
        dayOfWeek: expDayOfWeek,
        anchorDate: expAnchorDate || todayIso,
        customIntervalDays: Math.max(1, Number(expCustomInterval) || 14),
        isActive: target.item?.isActive ?? true,
      });
      onClose();
      return;
    }

    // Savings
    const name = savName.trim();
    const targetAmt = Number(savTarget);
    const currentAmt = Math.max(0, Number(savCurrent) || 0);
    if (!name) {
      setError('Please enter a name for your savings goal.');
      return;
    }
    if (!(targetAmt > 0)) {
      setError('Please enter a target amount greater than $0.');
      return;
    }

    const pctVal = Math.min(100, Math.max(0, Number(savPct) || 0));
    const fixedVal = Math.max(0, Number(savFixedAmt) || 0);

    onSaveSavings({
      id: target.item?.id ?? generateId('sav'),
      name,
      targetAmount: targetAmt,
      currentSaved: currentAmt,
      targetDate: savTargetDate || '',
      autoEnabled: savAutoEnabled,
      contributionMethod: savMethod,
      percentageValue: pctVal,
      fixedAmount: fixedVal,
      fixedCadence: savFixedCadence,
      transferDayOfMonth: Math.min(31, Math.max(1, Number(savTransferDay) || 25)),
      transactions: target.item?.transactions ?? [],
      isActive: target.item?.isActive ?? true,
    });
    onClose();
  };

  const { gross: previewGrossPaycheck } = getCurrentGrossPaycheckAndCount();
  const previewTax = Math.min(previewGrossPaycheck, Math.max(0, Number(incTaxPerPaycheck) || 0));
  const previewNetPaycheck = Math.max(0, previewGrossPaycheck - previewTax);

  const title =
    target.type === 'income'
      ? target.item
        ? 'Edit Income Source'
        : 'Add Income Source'
      : target.type === 'expense'
      ? target.item
        ? 'Edit Bill or Expense'
        : 'Add Bill or Expense'
      : target.item
      ? 'Edit Savings Goal'
      : 'Add Savings Goal';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl max-h-[92vh] flex flex-col">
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
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                        className="w-full min-h-[44px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                      {formatCurrency(previewGrossPaycheck)}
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
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-base tabular-nums text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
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

              {/* Optional Taxes & Withholding */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Taxes & Withholding (Optional)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Leave blank for side hustles or if entering net take-home pay
                    </p>
                  </div>
                  {incTaxPerPaycheck !== '' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIncTaxState('');
                        setIncTaxPerPaycheck('');
                      }}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 underline underline-offset-2 shrink-0"
                    >
                      Clear tax
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      State worked in
                    </label>
                    <select
                      value={incTaxState}
                      onChange={(e) => handleStateChange(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                    >
                      <option value="">None / Leave blank</option>
                      {US_STATES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.name} ({st.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-700">
                        Tax per paycheck ($)
                      </label>
                      {incTaxState && previewGrossPaycheck > 0 && (
                        <button
                          type="button"
                          onClick={handleEstimateTax}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 hover:text-slate-900 underline underline-offset-2"
                        >
                          <Calculator className="w-3 h-3" aria-hidden="true" />
                          <span>Estimate</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={incTaxPerPaycheck}
                      onChange={(e) => setIncTaxPerPaycheck(e.target.value)}
                      placeholder="0 (blank)"
                      className="w-full min-h-[44px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                {previewGrossPaycheck > 0 && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 font-mono tabular-nums">
                      Gross {formatCurrency(previewGrossPaycheck)} − Tax{' '}
                      {formatCurrency(previewTax)}
                    </span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      Net take-home: {formatCurrency(previewNetPaycheck)}
                    </span>
                  </div>
                )}
              </div>
            </>
          )}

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
                          if (preset === 'Groceries' || preset === 'Gas') {
                            setExpKind('variable');
                          } else {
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
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-base tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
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
            </>
          )}

          {target.type === 'savings' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Savings goal name
                </label>
                <input
                  type="text"
                  value={savName}
                  onChange={(e) => setSavName(e.target.value)}
                  placeholder="e.g. Emergency Fund, Vacation, New Car"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                {!target.item && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {SAVINGS_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSavName(preset)}
                        className="px-2.5 py-1 text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Target amount ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={savTarget}
                    onChange={(e) => setSavTarget(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Currently saved ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={savCurrent}
                    onChange={(e) => setSavCurrent(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Target completion date (optional)
                </label>
                <input
                  type="date"
                  value={savTargetDate}
                  onChange={(e) => setSavTargetDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                />
              </div>

              {/* Automated Distributions Toggle */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Automated paycheck distributions
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSavAutoEnabled(true)}
                      className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border ${
                        savAutoEnabled
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Automated ON
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavAutoEnabled(false)}
                      className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border ${
                        !savAutoEnabled
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Manual Only (Auto OFF)
                    </button>
                  </div>
                </div>

                {savAutoEnabled ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Automated contribution method
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSavMethod('percentage')}
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                            savMethod === 'percentage'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          % of Each Paycheck
                        </button>
                        <button
                          type="button"
                          onClick={() => setSavMethod('fixed')}
                          className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border ${
                            savMethod === 'fixed'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          Fixed Dollar Amount
                        </button>
                      </div>
                    </div>

                    {savMethod === 'percentage' ? (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Percentage of net paycheck (%)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="100"
                          value={savPct}
                          onChange={(e) => setSavPct(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                        />
                        <p className="text-xs text-slate-500 mt-1">
                          Allocates {savPct || 0}% from each paycheck automatically. You can still
                          add or remove funds manually anytime.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Amount ($)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            value={savFixedAmt}
                            onChange={(e) => setSavFixedAmt(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Schedule
                          </label>
                          <select
                            value={savFixedCadence}
                            onChange={(e) =>
                              setSavFixedCadence(e.target.value as SavingsFixedCadence)
                            }
                            className="w-full min-h-[44px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-xl"
                          >
                            <option value="per_paycheck">Per paycheck</option>
                            <option value="weekly">Weekly</option>
                            <option value="biweekly">Biweekly</option>
                            <option value="monthly">Monthly</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {savMethod === 'fixed' && savFixedCadence === 'monthly' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Monthly transfer day (1–31)
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="31"
                          value={savTransferDay}
                          onChange={(e) => setSavTransferDay(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Automated paycheck deductions are disabled for this goal ($0 planned
                    automatically). Use <strong>+ Add</strong> and <strong>− Remove</strong> on the
                    goal anytime to record deposits or withdrawals.
                  </p>
                )}
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
