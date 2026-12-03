import React, { useState } from 'react';
import { Minus, Pencil, Plus, Power, RotateCcw, Trash2 } from 'lucide-react';
import { BalancePeriod, IncomeSource, SavingsGoal, SavingsTransaction } from '../types/finance';
import {
  formatCurrency,
  formatShortDate,
  getAnnualIncomeAmount,
  getAnnualPaycheckCount,
  getPeriodSavingsAmount,
  PERIOD_LABELS,
  roundCurrency,
  toISODate,
} from '../utils/financeMath';

interface SavingsViewProps {
  goals: SavingsGoal[];
  incomes: IncomeSource[];
  selectedPeriod: BalancePeriod;
  totalPeriodSavings: number;
  onAdd: () => void;
  onEdit: (goal: SavingsGoal) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onAdjustStartingBalance: (delta: number) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

function describeGoalContribution(goal: SavingsGoal): string {
  if (!goal.autoEnabled) {
    return 'Manual tracking · Automated paycheck deductions OFF';
  }
  if (goal.contributionMethod === 'percentage') {
    return `Automated · ${goal.percentageValue}% of each paycheck`;
  }
  if (goal.fixedCadence === 'per_paycheck') {
    return `Automated · ${formatCurrency(goal.fixedAmount)} per paycheck`;
  }
  return `Automated · ${formatCurrency(goal.fixedAmount)} ${goal.fixedCadence}`;
}

export const SavingsView: React.FC<SavingsViewProps> = ({
  goals,
  incomes,
  selectedPeriod,
  totalPeriodSavings,
  onAdd,
  onEdit,
  onUpdateGoal,
  onAdjustStartingBalance,
  onToggle,
  onDelete,
}) => {
  const [activeAdjust, setActiveAdjust] = useState<{
    goalId: string;
    type: 'deposit' | 'withdrawal';
  } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [syncCashBalance, setSyncCashBalance] = useState(false);

  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();
  const totalAnnualNetIncome = incomes.reduce((sum, inc) => sum + getAnnualIncomeAmount(inc), 0);
  const annualPaychecks = getAnnualPaycheckCount(incomes);
  const totalSavedSoFar = goals.reduce((sum, g) => sum + g.currentSaved, 0);
  const totalTargetAll = goals.reduce((sum, g) => sum + g.targetAmount, 0);

  const openAdjustDrawer = (goalId: string, type: 'deposit' | 'withdrawal') => {
    if (activeAdjust?.goalId === goalId && activeAdjust.type === type) {
      setActiveAdjust(null);
      return;
    }
    setActiveAdjust({ goalId, type });
    setAdjustAmount('');
    setAdjustNote('');
    setSyncCashBalance(false);
  };

  const handleConfirmAdjustment = (goal: SavingsGoal, e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdjust) return;
    const rawAmt = roundCurrency(Math.max(0, Number(adjustAmount) || 0));
    if (!(rawAmt > 0)) return;

    const actualDelta =
      activeAdjust.type === 'deposit' ? rawAmt : -Math.min(goal.currentSaved, rawAmt);
    const appliedAmount = Math.abs(actualDelta);
    if (appliedAmount <= 0) {
      setActiveAdjust(null);
      return;
    }

    const tx: SavingsTransaction = {
      id: `stx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      date: toISODate(new Date()),
      type: activeAdjust.type,
      amount: appliedAmount,
      note: adjustNote.trim() || undefined,
    };

    onUpdateGoal({
      ...goal,
      currentSaved: roundCurrency(Math.max(0, goal.currentSaved + actualDelta)),
      transactions: [tx, ...(goal.transactions ?? [])].slice(0, 25),
    });

    if (syncCashBalance) {
      // Depositing into savings lowers available checking cash; withdrawing returns cash
      onAdjustStartingBalance(-actualDelta);
    }

    setActiveAdjust(null);
    setAdjustAmount('');
    setAdjustNote('');
  };

  const handleUndoTransaction = (goal: SavingsGoal, tx: SavingsTransaction) => {
    const reverseDelta = tx.type === 'deposit' ? -tx.amount : tx.amount;
    onUpdateGoal({
      ...goal,
      currentSaved: roundCurrency(Math.max(0, goal.currentSaved + reverseDelta)),
      transactions: goal.transactions.filter((t) => t.id !== tx.id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Planned {periodUnit} auto savings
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
              Create goals like an Emergency Fund, Vacation, or New Car. Use automated paycheck
              contributions, or turn automation off and mark deposits and withdrawals manually.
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
                totalAnnualNetIncome,
                annualPaychecks,
                selectedPeriod
              );
              const pctComplete =
                goal.targetAmount > 0
                  ? Math.min(100, Math.round((goal.currentSaved / goal.targetAmount) * 100))
                  : 0;

              const isAdjustingThis = activeAdjust?.goalId === goal.id;
              const recentTx = (goal.transactions ?? []).slice(0, 5);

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
                          {goal.autoEnabled ? formatCurrency(periodContribution) : '$0'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {goal.autoEnabled
                            ? `auto per ${selectedPeriod.replace('ly', '')}`
                            : 'manual only'}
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

                  {/* Progress + Auto Toggle + Deposit / Withdraw Buttons */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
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

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Auto ON / OFF toggle */}
                      <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => onUpdateGoal({ ...goal, autoEnabled: true })}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                            goal.autoEnabled
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Auto ON
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateGoal({ ...goal, autoEnabled: false })}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                            !goal.autoEnabled
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Auto OFF
                        </button>
                      </div>

                      {/* Manual Add / Remove from Savings (always available!) */}
                      <button
                        type="button"
                        onClick={() => openAdjustDrawer(goal.id, 'deposit')}
                        className={`inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          isAdjustingThis && activeAdjust?.type === 'deposit'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openAdjustDrawer(goal.id, 'withdrawal')}
                        disabled={goal.currentSaved <= 0}
                        className={`inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                          isAdjustingThis && activeAdjust?.type === 'withdrawal'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Deposit / Withdrawal Drawer */}
                  {isAdjustingThis && activeAdjust && (
                    <form
                      onSubmit={(e) => handleConfirmAdjustment(goal, e)}
                      className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {activeAdjust.type === 'deposit'
                            ? `Record deposit to ${goal.name}`
                            : `Record withdrawal from ${goal.name}`}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {[25, 50, 100, 250].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setAdjustAmount(String(preset))}
                              className="px-2 py-1 text-xs font-mono text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md"
                            >
                              ${preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Amount ($)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            autoFocus
                            value={adjustAmount}
                            onChange={(e) => setAdjustAmount(e.target.value)}
                            placeholder="100"
                            className="w-full min-h-[42px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Note (optional)
                          </label>
                          <input
                            type="text"
                            value={adjustNote}
                            onChange={(e) => setAdjustNote(e.target.value)}
                            placeholder={
                              activeAdjust.type === 'deposit'
                                ? 'e.g. Extra shift, Tax refund'
                                : 'e.g. Car repair, Vet bill'
                            }
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={syncCashBalance}
                            onChange={(e) => setSyncCashBalance(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                          />
                          <span>
                            {activeAdjust.type === 'deposit'
                              ? 'Also deduct from starting available cash balance'
                              : 'Also return to starting available cash balance'}
                          </span>
                        </label>

                        <div className="flex items-center gap-2 justify-end">
                          <button
                            type="button"
                            onClick={() => setActiveAdjust(null)}
                            className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className={`min-h-[38px] px-4 py-1.5 text-xs font-medium text-white rounded-lg ${
                              activeAdjust.type === 'deposit'
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : 'bg-red-600 hover:bg-red-700'
                            }`}
                          >
                            {activeAdjust.type === 'deposit' ? 'Confirm Add' : 'Confirm Remove'}
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  {/* Recent Manual Activity Log */}
                  {recentTx.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <div className="text-[11px] font-medium text-slate-400 mb-1.5">
                        Recent deposits & withdrawals
                      </div>
                      <div className="space-y-1">
                        {recentTx.map((tx) => (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-3 text-xs py-1"
                          >
                            <div className="flex items-center gap-2 min-w-0 text-slate-600">
                              <span className="text-slate-400 tabular-nums shrink-0">
                                {formatShortDate(tx.date)}
                              </span>
                              <span
                                className={`font-mono font-medium tabular-nums shrink-0 ${
                                  tx.type === 'deposit' ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {tx.type === 'deposit'
                                  ? `+${formatCurrency(tx.amount)}`
                                  : `-${formatCurrency(tx.amount)}`}
                              </span>
                              {tx.note && (
                                <span className="text-slate-500 truncate">· {tx.note}</span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleUndoTransaction(goal, tx)}
                              title="Undo entry"
                              aria-label="Undo savings entry"
                              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-800 shrink-0 px-1.5 py-0.5 rounded"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>Undo</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
