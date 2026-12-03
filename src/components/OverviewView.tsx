import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Info, Plus } from 'lucide-react';
import {
  BalancePeriod,
  CashFlowHorizon,
  CashFlowResult,
  PeriodSummary,
} from '../types/finance';
import { formatCurrency, PERIOD_LABELS } from '../utils/financeMath';
import { CashFlowLedger } from './CashFlowLedger';

export type AppTab = 'overview' | 'income' | 'expenses' | 'assets';

interface OverviewViewProps {
  summary: PeriodSummary;
  cashFlow: CashFlowResult;
  startingBalance: number;
  selectedPeriod: BalancePeriod;
  cashFlowHorizon: CashFlowHorizon;
  incomeCount: number;
  expenseCount: number;
  assetCount: number;
  onChangePeriod: (period: BalancePeriod) => void;
  onChangeStartingBalance: (value: number) => void;
  onChangeHorizon: (horizon: CashFlowHorizon) => void;
  onNavigateTab: (tab: AppTab) => void;
  onQuickAdd: (kind: 'income' | 'expense' | 'asset') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  summary,
  cashFlow,
  startingBalance,
  selectedPeriod,
  cashFlowHorizon,
  incomeCount,
  expenseCount,
  assetCount,
  onChangePeriod,
  onChangeStartingBalance,
  onChangeHorizon,
  onNavigateTab,
  onQuickAdd,
}) => {
  const [showMathNotes, setShowMathNotes] = useState(false);
  const isPositive = summary.overallBalance >= -0.004;
  const hasShortage = cashFlow.lowestBalance < -0.004;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Overall Financial Balance + Assets Snapshot */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                Overall Financial Balance
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Net take-home pay minus expenses and take-home asset transfers
              </p>
            </div>
          </div>

          {/* Calculation Period Selector */}
          <div className="pt-4">
            <div
              className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-xl"
              role="group"
              aria-label="Calculation period"
            >
              {(Object.keys(PERIOD_LABELS) as BalancePeriod[]).map((period) => {
                const active = selectedPeriod === period;
                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => onChangePeriod(period)}
                    className={`py-2 px-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap truncate min-h-[38px] ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {PERIOD_LABELS[period]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Focal Balance Number */}
          <div className="py-6 border-b border-slate-200">
            <div className="flex items-center gap-2 text-xs font-medium">
              <span className={isPositive ? 'text-emerald-700' : 'text-red-600'}>
                {isPositive ? 'Positive balance' : 'Negative balance'}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-500">{PERIOD_LABELS[selectedPeriod]} recurring</span>
            </div>

            <div
              className={`mt-2 font-mono text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums ${
                isPositive ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {formatCurrency(summary.overallBalance, { signed: true })}
            </div>

            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {isPositive
                ? `After taxes, payroll deductions, expenses, and take-home transfers, you have ${formatCurrency(
                    summary.overallBalance
                  )} left over each ${selectedPeriod === 'annually' ? 'year' : selectedPeriod.replace('ly', '')}.`
                : `Your expenses and planned transfers exceed your recurring net income by ${formatCurrency(
                    Math.abs(summary.overallBalance)
                  )}.`}
            </p>

            {/* Explicit Insight when overall balance is positive yet cash flow dips negative */}
            {isPositive && hasShortage && (
              <p className="mt-3 text-xs font-medium text-red-700 bg-red-50/70 border border-red-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
                Heads up: Your {PERIOD_LABELS[selectedPeriod].toLowerCase()} balance is positive, but
                your cash flow dips to{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatCurrency(cashFlow.lowestBalance)}
                </span>{' '}
                between paychecks.
              </p>
            )}
          </div>

          {/* Mathematical Breakdown Table */}
          <div className="pt-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400 pb-2">
              <span>Cash-flow category</span>
              <span>Amount</span>
            </div>

            <div className="divide-y divide-slate-100">
              <div className="flex items-center justify-between py-3 gap-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('income')}
                    className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                  >
                    <span>
                      {summary.totalTaxes > 0 || summary.totalPayrollDeductions > 0
                        ? 'Total net income'
                        : 'Total income'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {incomeCount} active {incomeCount === 1 ? 'source' : 'sources'}
                    {(summary.totalTaxes > 0 || summary.totalPayrollDeductions > 0) && (
                      <>
                        {' · '}
                        Gross {formatCurrency(summary.totalGrossIncome)}
                        {summary.totalTaxes > 0 ? ` − ${formatCurrency(summary.totalTaxes)} tax` : ''}
                        {summary.totalPayrollDeductions > 0
                          ? ` − ${formatCurrency(summary.totalPayrollDeductions)} ded.`
                          : ''}
                      </>
                    )}
                    {summary.totalPaidOutYield > 0 && (
                      <> · +{formatCurrency(summary.totalPaidOutYield)} paid yield</>
                    )}
                  </div>
                </div>
                <span className="font-mono text-base font-medium tabular-nums text-emerald-700 shrink-0">
                  {formatCurrency(summary.totalIncome)}
                </span>
              </div>

              <div className="flex items-center justify-between py-3 gap-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('expenses')}
                    className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                  >
                    <span>Total expenses</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {expenseCount} {expenseCount === 1 ? 'item' : 'items'} · Fixed{' '}
                    {formatCurrency(summary.fixedExpenses)} · Variable{' '}
                    {formatCurrency(summary.variableExpenses)}
                  </div>
                </div>
                <span className="font-mono text-base font-medium tabular-nums text-slate-900 shrink-0">
                  {summary.totalExpenses > 0
                    ? `-${formatCurrency(summary.totalExpenses)}`
                    : '$0'}
                </span>
              </div>

              <div className="flex items-center justify-between py-3 gap-3">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('assets')}
                    className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                  >
                    <span>Take-home asset transfers</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                  <div className="text-xs text-slate-500 tabular-nums">
                    {assetCount} active {assetCount === 1 ? 'account' : 'accounts'}
                    {summary.totalPayrollAssetContributions > 0 && (
                      <> · +{formatCurrency(summary.totalPayrollAssetContributions)} via payroll</>
                    )}
                  </div>
                </div>
                <span className="font-mono text-base font-medium tabular-nums text-slate-900 shrink-0">
                  {summary.totalTakeHomeAssetTransfers > 0
                    ? `-${formatCurrency(summary.totalTakeHomeAssetTransfers)}`
                    : '$0'}
                </span>
              </div>

              <div className="flex items-center justify-between pt-4 pb-1 border-t border-slate-200">
                <span className="text-sm font-semibold text-slate-900">Overall balance</span>
                <span
                  className={`font-mono text-lg font-semibold tabular-nums ${
                    isPositive ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatCurrency(summary.overallBalance, { signed: true })}
                </span>
              </div>
            </div>
          </div>

          {/* Quick-Add Buttons */}
          <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onQuickAdd('income')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Income</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('expense')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('asset')}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Asset</span>
            </button>
          </div>
        </section>

        {/* Assets Snapshot: Accessible vs Retirement explicitly separated */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Assets Overview</h2>
              <p className="text-xs text-slate-500">
                Tracked separately from recurring cash-flow balance
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('assets')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <span>Manage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Accessible Assets</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(summary.accessibleAssetsTotal)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Savings, Investing, Other</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Retirement Assets</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-700 tabular-nums">
                {formatCurrency(summary.retirementAssetsTotal)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">401(k), IRA, Roth</div>
            </div>
          </div>

          {(summary.totalEmployerMatches > 0 || summary.totalReinvestedYield > 0) && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
              {summary.totalEmployerMatches > 0 && (
                <span>
                  Employer match:{' '}
                  <strong className="font-mono text-emerald-700">
                    +{formatCurrency(summary.totalEmployerMatches)}
                  </strong>
                  /{selectedPeriod.replace('ly', '')}
                </span>
              )}
              {summary.totalReinvestedYield > 0 && (
                <span>
                  Reinvested yield:{' '}
                  <strong className="font-mono text-slate-800">
                    +{formatCurrency(summary.totalReinvestedYield)}
                  </strong>
                  /{selectedPeriod.replace('ly', '')}
                </span>
              )}
            </div>
          )}

          {/* Explicit Math Rules Disclosure */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowMathNotes((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
            >
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" aria-hidden="true" />
                <span>How overall balance & cash flow work</span>
              </span>
              {showMathNotes ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {showMathNotes && (
              <ul className="mt-2 space-y-1.5 text-[11px] text-slate-600 leading-relaxed list-disc pl-4">
                <li>
                  <strong>Overall Balance</strong> = Recurring Net Pay + Recurring Net Bonuses +
                  Paid-Out Yield − Expenses − Take-Home Asset Transfers. Retirement balances are
                  excluded from spendable cash balance and shown separately above.
                </li>
                <li>
                  <strong>Payroll deductions</strong> (401k, HSA, health, garnishments) reduce
                  net pay once and credit linked Assets without ever counting again as expenses.
                </li>
                <li>
                  <strong>Employer match & reinvested yield</strong> credit Asset growth only and
                  never enter take-home pay or cash flow.
                </li>
                <li>
                  <strong>One-time bonuses</strong> appear only on their date in Cash Flow and never
                  repeat in your recurring balance.
                </li>
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Right Column: Paycheck-by-Paycheck Cash Flow */}
      <div className="lg:col-span-7">
        <CashFlowLedger
          cashFlow={cashFlow}
          startingBalance={startingBalance}
          horizon={cashFlowHorizon}
          onChangeStartingBalance={onChangeStartingBalance}
          onChangeHorizon={onChangeHorizon}
        />
      </div>
    </div>
  );
};
