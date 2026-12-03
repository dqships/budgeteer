import React from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { BalancePeriod, IncomeSource } from '../types/finance';
import {
  formatCurrency,
  formatOrdinalDay,
  getIncomePaycheckAmount,
  getPeriodIncomeAmount,
  PERIOD_LABELS,
} from '../utils/financeMath';

interface IncomeViewProps {
  incomes: IncomeSource[];
  selectedPeriod: BalancePeriod;
  totalPeriodIncome: number;
  onAdd: () => void;
  onEdit: (income: IncomeSource) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function describeIncomeSchedule(inc: IncomeSource): string {
  switch (inc.frequency) {
    case 'hourly': {
      const rate = formatCurrency(inc.hourlyRate ?? 0);
      const hrs = inc.hoursPerWeek ?? 0;
      const cad = inc.hourlyPayCadence ?? 'biweekly';
      return `Hourly (${rate}/hr × ${hrs} hrs/wk) · Paid ${cad}`;
    }
    case 'daily':
      return `Daily · ${inc.daysPerWeek ?? 5} days/week · ${formatCurrency(inc.amount)}/day`;
    case 'weekly':
      return `Weekly · Every ${WEEKDAY_SHORT[inc.dayOfWeek ?? 5]} · ${formatCurrency(inc.amount)}`;
    case 'biweekly':
      return `Biweekly · Every other ${WEEKDAY_SHORT[inc.dayOfWeek ?? 5]} · ${formatCurrency(
        inc.amount
      )}`;
    case 'monthly':
      return `Monthly · ${formatOrdinalDay(inc.dayOfMonth ?? 1)} · ${formatCurrency(inc.amount)}`;
    case 'custom': {
      if (inc.customMode === 'monthDays') {
        const days = (inc.customMonthDays ?? [1, 15]).map(formatOrdinalDay).join(' & ');
        return `Custom · ${days} of month · ${formatCurrency(inc.amount)} each`;
      }
      return `Custom · Every ${inc.customIntervalDays ?? 30} days · ${formatCurrency(inc.amount)}`;
    }
    default:
      return '';
  }
}

export const IncomeView: React.FC<IncomeViewProps> = ({
  incomes,
  selectedPeriod,
  totalPeriodIncome,
  onAdd,
  onEdit,
  onToggle,
  onDelete,
}) => {
  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Total {periodUnit} income
          </div>
          <div className="mt-1 font-mono text-3xl sm:text-4xl font-semibold text-emerald-700 tabular-nums">
            {formatCurrency(totalPeriodIncome)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {incomes.filter((i) => i.isActive).length} active of {incomes.length} income{' '}
            {incomes.length === 1 ? 'source' : 'sources'}
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Income Source</span>
        </button>
      </section>

      {/* Income List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {incomes.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">No income sources yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Add your primary job, hourly shifts, side hustles, or passive income with their
              payment schedules.
            </p>
            <button
              type="button"
              onClick={onAdd}
              className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add First Income Source</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {incomes.map((inc) => {
              const periodAmt = getPeriodIncomeAmount(inc, selectedPeriod);
              const paycheckAmt = getIncomePaycheckAmount(inc);

              return (
                <div
                  key={inc.id}
                  className={`p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                    inc.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900 truncate">
                        {inc.name}
                      </h3>
                      {!inc.isActive && (
                        <span className="text-xs font-medium text-slate-500">Paused</span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                      {describeIncomeSchedule(inc)}
                      {inc.frequency === 'hourly' && (
                        <>
                          {' · '}
                          <span className="font-mono tabular-nums">
                            Est. paycheck {formatCurrency(paycheckAmt)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="font-mono text-base sm:text-lg font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(periodAmt)}
                      </div>
                      <div className="text-[11px] text-slate-400">per {selectedPeriod.replace('ly', '')}</div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggle(inc.id)}
                        title={inc.isActive ? 'Pause income' : 'Activate income'}
                        aria-label={inc.isActive ? `Pause ${inc.name}` : `Activate ${inc.name}`}
                        className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                          inc.isActive
                            ? 'text-emerald-700 hover:bg-emerald-50'
                            : 'text-slate-400 hover:bg-slate-200'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(inc)}
                        aria-label={`Edit ${inc.name}`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(inc.id)}
                        aria-label={`Delete ${inc.name}`}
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
