import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { BalancePeriod, ExpenseItem, ExpenseKind } from '../types/finance';
import {
  formatCurrency,
  formatOrdinalDay,
  getPeriodExpenseAmount,
  PERIOD_LABELS,
} from '../utils/financeMath';

interface ExpensesViewProps {
  expenses: ExpenseItem[];
  selectedPeriod: BalancePeriod;
  totalPeriodExpenses: number;
  fixedPeriodExpenses: number;
  variablePeriodExpenses: number;
  onAdd: () => void;
  onEdit: (expense: ExpenseItem) => void;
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
  const kindLabel = exp.kind === 'fixed' ? 'Fixed bill' : 'Variable expense';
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
  selectedPeriod,
  totalPeriodExpenses,
  fixedPeriodExpenses,
  variablePeriodExpenses,
  onAdd,
  onEdit,
  onToggle,
  onDelete,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | ExpenseKind>('all');
  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();

  const filtered = useMemo(() => {
    if (kindFilter === 'all') return expenses;
    return expenses.filter((e) => e.kind === kindFilter);
  }, [expenses, kindFilter]);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Total {periodUnit} expenses
          </div>
          <div className="mt-1 font-mono text-3xl sm:text-4xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalPeriodExpenses)}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
            <span>Fixed bills: {formatCurrency(fixedPeriodExpenses)}</span>
            <span aria-hidden="true">·</span>
            <span>Variable & everyday: {formatCurrency(variablePeriodExpenses)}</span>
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

      {/* Expenses List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {expenses.length > 0 && (
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  ['all', `All (${expenses.length})`],
                  ['fixed', `Fixed (${expenses.filter((e) => e.kind === 'fixed').length})`],
                  ['variable', `Variable (${expenses.filter((e) => e.kind === 'variable').length})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setKindFilter(val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                    kindFilter === val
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

        {expenses.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">No bills or expenses yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Enter your recurring bills like rent, car payments, and insurance alongside everyday
              spending like groceries and gas.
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
        ) : filtered.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No {kindFilter} expenses added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((exp) => {
              const periodAmt = getPeriodExpenseAmount(exp, selectedPeriod);
              return (
                <div
                  key={exp.id}
                  className={`p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                    exp.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900 truncate">
                        {exp.name}
                      </h3>
                      {!exp.isActive && (
                        <span className="text-xs font-medium text-slate-500">Paused</span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      {describeExpenseSchedule(exp)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="font-mono text-base sm:text-lg font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(periodAmt)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        per {selectedPeriod.replace('ly', '')}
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
          </div>
        )}
      </section>
    </div>
  );
};
