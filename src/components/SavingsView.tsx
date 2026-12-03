import React from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { BalancePeriod, IncomeSource, SavingsGoal } from '../types/finance';
import {
  formatCurrency,
  formatOrdinalDay,
  formatShortDate,
  getAnnualIncomeAmount,
  getAnnualPaycheckCount,
  getPeriodSavingsAmount,
  PERIOD_LABELS,
} from '../utils/financeMath';

interface SavingsViewProps {
  goals: SavingsGoal[];
  incomes: IncomeSource[];
  selectedPeriod: BalancePeriod;
  totalPeriodSavings: number;
  onAdd: () => void;
  onEdit: (goal: SavingsGoal) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

function describeGoalContribution(goal: SavingsGoal): string {
  if (goal.contributionMode === 'manual') {
    return `Manual allocation · ${formatCurrency(goal.manualMonthlyAmount)}/mo on the ${formatOrdinalDay(
      goal.transferDayOfMonth
    )}`;
  }
  if (goal.contributionMethod === 'percentage') {
    return `Automatic · ${goal.percentageValue}% of each paycheck`;
  }
  if (goal.fixedCadence === 'per_paycheck') {
    return `Automatic · ${formatCurrency(goal.fixedAmount)} per paycheck`;
  }
  return `Automatic · ${formatCurrency(goal.fixedAmount)} ${goal.fixedCadence}`;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  goals,
  incomes,
  selectedPeriod,
  totalPeriodSavings,
  onAdd,
  onEdit,
  onUpdateGoal,
  onToggle,
  onDelete,
}) => {
  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();
  const totalAnnualIncome = incomes.reduce((sum, inc) => sum + getAnnualIncomeAmount(inc), 0);
  const annualPaychecks = getAnnualPaycheckCount(incomes);
  const totalSavedSoFar = goals.reduce((sum, g) => sum + g.currentSaved, 0);
  const totalTargetAll = goals.reduce((sum, g) => sum + g.targetAmount, 0);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Planned {periodUnit} savings
          </div>
          <div className="mt-1 font-mono text-3xl sm:text-4xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalPeriodSavings)}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1 tabular-nums">
            <span>Saved so far: {formatCurrency(totalSavedSoFar)}</span>
            <span aria-hidden="true">·</span>
            <span>Combined targets: {formatCurrency(totalTargetAll)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Savings Goal</span>
        </button>
      </section>

      {/* Goals List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {goals.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">No savings goals yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Create goals like an Emergency Fund, Vacation, or New Car and allocate either a
              percentage of each paycheck or a fixed dollar amount.
            </p>
            <button
              type="button"
              onClick={onAdd}
              className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create First Savings Goal</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {goals.map((goal) => {
              const periodContribution = getPeriodSavingsAmount(
                goal,
                totalAnnualIncome,
                annualPaychecks,
                selectedPeriod
              );
              const pctComplete =
                goal.targetAmount > 0
                  ? Math.min(100, Math.round((goal.currentSaved / goal.targetAmount) * 100))
                  : 0;

              return (
                <div
                  key={goal.id}
                  className={`p-5 sm:px-6 transition-colors ${
                    goal.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {goal.name}
                        </h3>
                        {!goal.isActive && (
                          <span className="text-xs font-medium text-slate-500">Paused</span>
                        )}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                        {describeGoalContribution(goal)}
                        {goal.targetDate && (
                          <>
                            {' · '}
                            <span>Target {formatShortDate(goal.targetDate)}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="font-mono text-base sm:text-lg font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(periodContribution)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          per {selectedPeriod.replace('ly', '')}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggle(goal.id)}
                          title={goal.isActive ? 'Pause goal' : 'Activate goal'}
                          aria-label={goal.isActive ? `Pause ${goal.name}` : `Activate ${goal.name}`}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                            goal.isActive
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(goal)}
                          aria-label={`Edit ${goal.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(goal.id)}
                          aria-label={`Delete ${goal.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress + Quick Auto/Manual Adjustment */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-mono tabular-nums text-slate-700 font-medium">
                          {formatCurrency(goal.currentSaved)} saved of{' '}
                          {formatCurrency(goal.targetAmount)}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {pctComplete}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full transition-all duration-200"
                          style={{ width: `${pctComplete}%` }}
                        />
                      </div>
                    </div>

                    {/* Quick inline Mode Switch + Manual Amount Control */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateGoal({ ...goal, contributionMode: 'automatic' })
                          }
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors min-h-[32px] ${
                            goal.contributionMode === 'automatic'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Auto
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateGoal({ ...goal, contributionMode: 'manual' })
                          }
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors min-h-[32px] ${
                            goal.contributionMode === 'manual'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Manual
                        </button>
                      </div>

                      {goal.contributionMode === 'manual' && (
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                            $
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="10"
                            aria-label={`Monthly manual allocation for ${goal.name}`}
                            value={goal.manualMonthlyAmount}
                            onChange={(e) =>
                              onUpdateGoal({
                                ...goal,
                                manualMonthlyAmount: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full min-h-[36px] pl-6 pr-2 py-1 font-mono text-xs font-semibold tabular-nums text-right bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                          />
                        </div>
                      )}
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
