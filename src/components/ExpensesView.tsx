import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import {
  AssetAccount,
  BalancePeriod,
  DebtAccount,
  DerivedSavingsExpenseItem,
  ExpenseItem,
  ExpenseKind,
  HistoryEntry,
  LiveDebtSnapshot,
} from '../types/finance';
import {
  formatCurrency,
  formatOrdinalDay,
  formatShortDate,
  getPeriodExpenseAmount,
  PERIOD_LABELS,
} from '../utils/financeMath';

interface ExpensesViewProps {
  expenses: ExpenseItem[];
  assets: AssetAccount[];
  debts: DebtAccount[];
  debtSnapshots: Record<string, LiveDebtSnapshot>;
  historyEntries: HistoryEntry[];
  savingsInvestingExpenseItems: DerivedSavingsExpenseItem[];
  selectedPeriod: BalancePeriod;
  totalPeriodExpenses: number;
  fixedPeriodExpenses: number;
  variablePeriodExpenses: number;
  totalTakeHomeAssetTransfers: number;
  totalPayrollAssetContributions: number;
  onAdd: () => void;
  onEdit: (expense: ExpenseItem) => void;
  onEditAsset: (asset: AssetAccount) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function describeExpenseSchedule(exp: ExpenseItem): string {
  const kindLabel =
    exp.housingMode === 'rent'
      ? 'Housing · Rent'
      : exp.housingMode === 'mortgage'
      ? 'Housing · Mortgage'
      : exp.autoMode === 'loan'
      ? 'Auto Loan'
      : exp.autoMode === 'lease'
      ? 'Auto Lease'
      : exp.kind === 'fixed'
      ? 'Fixed bill'
      : 'Variable expense';

  switch (exp.frequency) {
    case 'weekly':
      return `${kindLabel} · Weekly (${WEEKDAY_SHORT[exp.dayOfWeek ?? 1]}) · ${formatCurrency(
        exp.amount
      )}`;
    case 'biweekly':
      return `${kindLabel} · Biweekly (${WEEKDAY_SHORT[exp.dayOfWeek ?? 1]}) · ${formatCurrency(
        exp.amount
      )}`;
    case 'monthly':
      return `${kindLabel} · Monthly on the ${formatOrdinalDay(
        exp.dayOfMonth ?? 1
      )} · ${formatCurrency(exp.amount)}`;
    case 'annually':
      return `${kindLabel} · Yearly (${MONTH_SHORT[(exp.monthOfYear ?? 1) - 1]} ${
        exp.dayOfMonth ?? 1
      }) · ${formatCurrency(exp.amount)}`;
    case 'custom':
      return `${kindLabel} · Every ${exp.customIntervalDays ?? 30} days · ${formatCurrency(
        exp.amount
      )}`;
    default:
      return kindLabel;
  }
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  assets,
  debts,
  debtSnapshots,
  historyEntries,
  savingsInvestingExpenseItems,
  selectedPeriod,
  totalPeriodExpenses,
  fixedPeriodExpenses,
  variablePeriodExpenses,
  totalTakeHomeAssetTransfers,
  totalPayrollAssetContributions,
  onAdd,
  onEdit,
  onEditAsset,
  onToggle,
  onDelete,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | ExpenseKind | 'savings_investing'>('all');
  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();

  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);
  const debtById = useMemo(() => new Map(debts.map((d) => [d.id, d])), [debts]);

  const manualContributions = useMemo(() => {
    return historyEntries
      .filter(
        (h) =>
          h.type === 'contribution' &&
          h.status !== 'skipped' &&
          !h.occurrenceKey &&
          h.linkedAssetId &&
          !h.subtitle?.toLowerCase().includes('withdrawal')
      )
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [historyEntries]);

  const filteredExpenses = useMemo(() => {
    if (filterMode === 'savings_investing') return [];
    if (filterMode === 'all') return expenses;
    return expenses.filter((e) => e.kind === filterMode);
  }, [expenses, filterMode]);

  const showSavingsSection =
    (filterMode === 'all' || filterMode === 'savings_investing') &&
    (savingsInvestingExpenseItems.length > 0 || manualContributions.length > 0);

  const hasAnyRows = expenses.length > 0 || showSavingsSection;

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Total {periodUnit} cash-flow expenses
          </div>
          <div className="mt-1 font-mono text-3xl sm:text-4xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalPeriodExpenses)}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
            <span>Fixed: {formatCurrency(fixedPeriodExpenses)}</span>
            <span aria-hidden="true">·</span>
            <span>Variable: {formatCurrency(variablePeriodExpenses)}</span>
            <span aria-hidden="true">·</span>
            <span>Savings & Investing: {formatCurrency(totalTakeHomeAssetTransfers)}</span>
            {totalPayrollAssetContributions > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>+{formatCurrency(totalPayrollAssetContributions)} from paycheck</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Expense</span>
        </button>
      </section>

      {/* Expenses + Auto-Synced Savings & Investing */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {hasAnyRows && (
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 overflow-x-auto">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  ['all', `All`],
                  ['fixed', `Fixed (${expenses.filter((e) => e.kind === 'fixed').length})`],
                  [
                    'variable',
                    `Variable (${expenses.filter((e) => e.kind === 'variable').length})`,
                  ],
                  [
                    'savings_investing',
                    `Savings & Investing (${
                      savingsInvestingExpenseItems.length + manualContributions.length
                    })`,
                  ],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilterMode(val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                    filterMode === val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!hasAnyRows ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">No bills or expenses yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Enter housing, car payments, credit card purchases, and everyday spending. Asset
              contributions appear automatically under Savings & Investing.
            </p>
            <button
              type="button"
              onClick={onAdd}
              className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add First Expense</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {/* Regular & Linked Debt/Card Expenses */}
            {filteredExpenses.map((exp) => {
              const periodAmt = getPeriodExpenseAmount(exp, selectedPeriod);
              const linkedDebt = exp.linkedDebtId ? debtById.get(exp.linkedDebtId) : undefined;
              const chargedCard = exp.chargedToDebtId
                ? debtById.get(exp.chargedToDebtId)
                : undefined;
              const linkedDebtSnap = exp.linkedDebtId
                ? debtSnapshots[exp.linkedDebtId]
                : undefined;
              const isPaidOffLoan = Boolean(linkedDebtSnap?.isPaidOff);
              const isCredCardPayTransfer =
                exp.category === 'debt_payment' && linkedDebt?.category === 'credit_card';

              return (
                <div
                  key={exp.id}
                  className={`p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                    exp.isActive && !isPaidOffLoan ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900 truncate">
                        {exp.name}
                      </h3>
                      {!exp.isActive && (
                        <span className="text-xs font-medium text-slate-500">· Paused</span>
                      )}
                      {isPaidOffLoan && (
                        <span className="text-xs font-medium text-emerald-700">
                          · Paid off (schedule stopped)
                        </span>
                      )}
                      {chargedCard && (
                        <span className="text-xs font-medium text-slate-500">
                          · Charged to {chargedCard.name}
                        </span>
                      )}
                      {linkedDebt && !isPaidOffLoan && (
                        <span className="text-xs font-medium text-slate-500">
                          · Linked to {linkedDebt.name}
                          {linkedDebtSnap?.isEstimate ? ' (Est.)' : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      {describeExpenseSchedule(exp)}
                      {(exp.escrowAmount || exp.insuranceAmount || exp.feesAmount) ? (
                        <>
                          {' · '}
                          {[
                            exp.escrowAmount ? `Escrow ${formatCurrency(exp.escrowAmount)}` : '',
                            exp.insuranceAmount
                              ? `Insurance ${formatCurrency(exp.insuranceAmount)}`
                              : '',
                            exp.feesAmount ? `Fees ${formatCurrency(exp.feesAmount)}` : '',
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </>
                      ) : null}
                    </p>
                    {isCredCardPayTransfer && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Debt payoff transfer · lowers Cash & Card without counting twice in Expenses
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="font-mono text-base sm:text-lg font-semibold text-slate-900 tabular-nums">
                        {isPaidOffLoan || isCredCardPayTransfer ? '$0' : formatCurrency(periodAmt)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {isPaidOffLoan
                          ? 'paid off'
                          : isCredCardPayTransfer
                          ? 'transfer only'
                          : `per ${selectedPeriod.replace('ly', '')}`}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggle(exp.id)}
                        title={exp.isActive ? 'Pause expense' : 'Activate expense'}
                        aria-label={exp.isActive ? `Pause ${exp.name}` : `Activate ${exp.name}`}
                        className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                          exp.isActive
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(exp)}
                        aria-label={`Edit ${exp.name}`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(exp.id)}
                        aria-label={`Delete ${exp.name}`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Auto-Linked Savings & Investing Section */}
            {showSavingsSection && (
              <div className="bg-slate-50/60">
                <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      Savings & Investing
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Auto-linked to your Asset accounts · Moves money into assets rather than
                      losing it from Net Worth
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 bg-white">
                  {savingsInvestingExpenseItems.map((item) => {
                    const linkedAsset = assetById.get(item.assetId);
                    return (
                      <div
                        key={item.id}
                        className="p-4 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 truncate">
                              {item.assetName}
                            </h3>
                            <span className="text-xs text-slate-500">· Savings & Investing</span>
                            {item.isFromPaycheck && (
                              <span className="text-xs font-medium text-slate-700">
                                · From paycheck
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {item.scheduleDescription}
                            {item.employerMatchPeriodAmount > 0 && (
                              <span className="text-emerald-700">
                                {' '}
                                · +{formatCurrency(item.employerMatchPeriodAmount)}/
                                {selectedPeriod.replace('ly', '')} employer match (asset only)
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-left sm:text-right">
                            <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(item.periodAmount)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {item.isFromPaycheck
                                ? 'already withheld on paycheck'
                                : `per ${selectedPeriod.replace('ly', '')} from cash`}
                            </div>
                          </div>

                          {linkedAsset && (
                            <button
                              type="button"
                              onClick={() => onEditAsset(linkedAsset)}
                              className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                            >
                              View Account
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {manualContributions.map((mc) => {
                    const linkedAsset = mc.linkedAssetId
                      ? assetById.get(mc.linkedAssetId)
                      : undefined;
                    return (
                      <div
                        key={mc.id}
                        className="p-4 sm:px-6 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 truncate">
                              {linkedAsset ? linkedAsset.name : mc.title}
                            </h3>
                            <span className="text-xs text-slate-500">
                              · Manual transfer ({formatShortDate(mc.date)})
                            </span>
                          </div>
                          {mc.subtitle && (
                            <p className="text-xs text-slate-500 mt-0.5">{mc.subtitle}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-left sm:text-right">
                            <div className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(mc.amount)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {mc.cashDelta < 0 ? 'from Cash/Checking' : 'manual deposit'}
                            </div>
                          </div>

                          {linkedAsset && (
                            <button
                              type="button"
                              onClick={() => onEditAsset(linkedAsset)}
                              className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                            >
                              View Account
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
