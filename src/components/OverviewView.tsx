import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, Info, Plus } from 'lucide-react';
import {
  BalancePeriod,
  CashAccountConfig,
  HistoryEntry,
  NetWorthSummary,
  OverviewViewMode,
  PeriodSummary,
} from '../types/finance';
import {
  formatCurrency,
  formatShortDate,
  PERIOD_LABELS,
  toISODate,
} from '../utils/financeMath';
import { HistoryLedger } from './HistoryLedger';

export type AppTab = 'overview' | 'income' | 'expenses' | 'assets' | 'debts';

interface OverviewViewProps {
  overviewView: OverviewViewMode;
  summary: PeriodSummary;
  netWorthSummary: NetWorthSummary;
  cashAccount: CashAccountConfig;
  selectedPeriod: BalancePeriod;
  historyEntries: HistoryEntry[];
  incomeCount: number;
  expenseCount: number;
  assetCount: number;
  debtCount: number;
  onChangeOverviewView: (view: OverviewViewMode) => void;
  onChangePeriod: (period: BalancePeriod) => void;
  onSaveCashAccount: (balance: number, balanceDate: string, isCorrection: boolean) => void;
  onConfirmHistory: (id: string) => void;
  onSkipHistory: (id: string) => void;
  onRestoreHistory: (id: string) => void;
  onEditHistory: (id: string, updates: { title: string; amount: number; date: string }) => void;
  onNavigateTab: (tab: AppTab) => void;
  onQuickAdd: (kind: 'income' | 'expense' | 'asset' | 'debt') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  overviewView,
  summary,
  netWorthSummary,
  cashAccount,
  selectedPeriod,
  historyEntries,
  incomeCount,
  expenseCount,
  assetCount,
  debtCount,
  onChangeOverviewView,
  onChangePeriod,
  onSaveCashAccount,
  onConfirmHistory,
  onSkipHistory,
  onRestoreHistory,
  onEditHistory,
  onNavigateTab,
  onQuickAdd,
}) => {
  const [showMathNotes, setShowMathNotes] = useState(false);
  const [isEditingCash, setIsEditingCash] = useState(false);
  const [cashDraftBalance, setCashDraftBalance] = useState(String(netWorthSummary.cashBalance));
  const [cashDraftDate, setCashDraftDate] = useState(cashAccount.balanceDate);

  useEffect(() => {
    setCashDraftBalance(String(netWorthSummary.cashBalance));
    setCashDraftDate(cashAccount.balanceDate);
  }, [netWorthSummary.cashBalance, cashAccount.balanceDate]);

  const isNetWorthMode = overviewView === 'net_worth';
  const netWorthPositive = netWorthSummary.netWorth >= -0.004;
  const cashFlowPositive = summary.overallBalance >= -0.004;

  const handleSaveCash = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(cashDraftBalance);
    if (Number.isNaN(val)) return;
    const today = toISODate(new Date());
    const chosenDate = cashDraftDate && cashDraftDate <= today ? cashDraftDate : today;
    onSaveCashAccount(Math.round(val * 100) / 100, chosenDate, true);
    setIsEditingCash(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Net Worth (Default) / Cash Flow (Optional) + Cash/Checking + Assets & Debts */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          {/* Header + Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
                {isNetWorthMode ? 'Net Worth' : 'Period Cash Flow'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {isNetWorthMode
                  ? `Total assets minus total debts as of ${formatShortDate(netWorthSummary.asOfDate)}`
                  : 'Recurring income minus expenses for the selected period'}
              </p>
            </div>

            <div
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
              role="group"
              aria-label="Overview calculation mode"
            >
              <button
                type="button"
                onClick={() => onChangeOverviewView('net_worth')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[34px] ${
                  isNetWorthMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Net Worth
              </button>
              <button
                type="button"
                onClick={() => onChangeOverviewView('cash_flow')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[34px] ${
                  !isNetWorthMode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cash Flow
              </button>
            </div>
          </div>

          {/* Primary Focal Number */}
          {isNetWorthMode ? (
            <div className="py-6 border-b border-slate-200">
              <div className="flex items-center gap-2 text-xs font-medium">
                <span className={netWorthPositive ? 'text-emerald-700' : 'text-red-600'}>
                  {netWorthPositive ? 'Positive net worth' : 'Negative net worth'}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="text-slate-500">As of today</span>
                {netWorthSummary.hasEstimatedDebts && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">Includes est. loan balance</span>
                  </>
                )}
              </div>

              <div
                className={`mt-2 font-mono text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums ${
                  netWorthPositive ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {formatCurrency(netWorthSummary.netWorth)}
              </div>
            </div>
          ) : (
            <>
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

              <div className="py-6 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span className={cashFlowPositive ? 'text-emerald-700' : 'text-red-600'}>
                    {cashFlowPositive ? 'Positive cash flow' : 'Negative cash flow'}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-500">{PERIOD_LABELS[selectedPeriod]}</span>
                </div>

                <div
                  className={`mt-2 font-mono text-4xl sm:text-5xl font-semibold tracking-tight tabular-nums ${
                    cashFlowPositive ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {formatCurrency(summary.overallBalance, { signed: true })}
                </div>
              </div>
            </>
          )}

          {/* Category Breakdown Table */}
          <div className="pt-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-400 pb-2">
              <span>{isNetWorthMode ? 'Balance sheet' : 'Cash-flow category'}</span>
              <span>Amount</span>
            </div>

            {isNetWorthMode ? (
              <div className="divide-y divide-slate-100">
                {/* 1. Period Income (Cash flow only) */}
                <div className="flex items-center justify-between py-3 gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('income')}
                      className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                    >
                      <span>{PERIOD_LABELS[selectedPeriod]} income</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {incomeCount} active {incomeCount === 1 ? 'source' : 'sources'} · Cash flow only
                    </div>
                  </div>
                  <span className="font-mono text-base font-medium tabular-nums text-emerald-700 shrink-0">
                    +{formatCurrency(summary.totalIncome)}
                  </span>
                </div>

                {/* 2. Period Expenses (incl. Savings & Investing) */}
                <div className="flex items-center justify-between py-3 gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('expenses')}
                      className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                    >
                      <span>{PERIOD_LABELS[selectedPeriod]} expenses</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {expenseCount} {expenseCount === 1 ? 'item' : 'items'}
                      {summary.totalTakeHomeAssetTransfers > 0
                        ? ` · Incl. ${formatCurrency(
                            summary.totalTakeHomeAssetTransfers
                          )} Savings & Investing`
                        : ''}
                    </div>
                  </div>
                  <span className="font-mono text-base font-medium tabular-nums text-slate-900 shrink-0">
                    {summary.totalExpenses > 0 ? `-${formatCurrency(summary.totalExpenses)}` : '$0'}
                  </span>
                </div>

                {/* 3. Total Debts (always displayed negative) */}
                <div className="flex items-center justify-between py-3 gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('debts')}
                      className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                    >
                      <span>Total debts</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {debtCount} active {debtCount === 1 ? 'account' : 'accounts'}
                      {netWorthSummary.hasEstimatedDebts ? ' · Estimated balance' : ''}
                    </div>
                  </div>
                  <span className="font-mono text-base font-medium tabular-nums text-red-600 shrink-0">
                    {netWorthSummary.totalDebts > 0
                      ? `-${formatCurrency(netWorthSummary.totalDebts)}`
                      : '$0'}
                  </span>
                </div>

                {/* 4. Total Assets (Accessible + Property + Retirement) */}
                <div className="flex items-center justify-between py-3 gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('assets')}
                      className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-slate-600 transition-colors"
                    >
                      <span>Total assets</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                    <div className="text-xs text-slate-500 tabular-nums">
                      Accessible {formatCurrency(netWorthSummary.accessibleAssetsTotal)}
                      {netWorthSummary.propertyAssetsTotal > 0
                        ? ` · Property ${formatCurrency(netWorthSummary.propertyAssetsTotal)}`
                        : ''}
                      {' · '}Retirement {formatCurrency(netWorthSummary.retirementAssetsTotal)}
                    </div>
                  </div>
                  <span className="font-mono text-base font-medium tabular-nums text-emerald-700 shrink-0">
                    {formatCurrency(netWorthSummary.totalAssets)}
                  </span>
                </div>
              </div>
            ) : (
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
                          {' · '}Gross {formatCurrency(summary.totalGrossIncome)}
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
                      Fixed {formatCurrency(summary.fixedExpenses)} · Variable{' '}
                      {formatCurrency(summary.variableExpenses)} · Savings & Investing{' '}
                      {formatCurrency(summary.totalTakeHomeAssetTransfers)}
                      {summary.totalPayrollAssetContributions > 0 && (
                        <> (+{formatCurrency(summary.totalPayrollAssetContributions)} from paycheck)</>
                      )}
                    </div>
                  </div>
                  <span className="font-mono text-base font-medium tabular-nums text-slate-900 shrink-0">
                    {summary.totalExpenses > 0
                      ? `-${formatCurrency(summary.totalExpenses)}`
                      : '$0'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-4 pb-1 border-t border-slate-200">
                  <span className="text-sm font-semibold text-slate-900">Net cash flow</span>
                  <span
                    className={`font-mono text-lg font-semibold tabular-nums ${
                      cashFlowPositive ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatCurrency(summary.overallBalance, { signed: true })}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Quick-Add Buttons */}
          <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => onQuickAdd('income')}
              className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Income</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('expense')}
              className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Expense</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('asset')}
              className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Asset</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAdd('debt')}
              className="inline-flex items-center justify-center gap-1 min-h-[42px] px-2 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Debt</span>
            </button>
          </div>
        </section>

        {/* Cash / Checking Account + Accessible vs Retirement Split */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Cash / Checking & Assets</h2>
              <p className="text-xs text-slate-500">
                Accessible money shown separately from retirement
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingCash((v) => !v)}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap"
            >
              {isEditingCash ? 'Close' : 'Edit Cash'}
            </button>
          </div>

          {isEditingCash ? (
            <form
              onSubmit={handleSaveCash}
              className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Cash / Checking Balance ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={cashDraftBalance}
                    onChange={(e) => setCashDraftBalance(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Balance Date
                  </label>
                  <input
                    type="date"
                    max={toISODate(new Date())}
                    value={cashDraftDate}
                    onChange={(e) => setCashDraftDate(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Entries dated before this balance date do not change Cash/Checking.
                </span>
                <button
                  type="submit"
                  className="min-h-[36px] px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg shrink-0"
                >
                  Save Cash
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-700">{cashAccount.name}</div>
                <div className="text-[11px] text-slate-500">
                  Anchor {formatCurrency(cashAccount.balance)} as of{' '}
                  {formatShortDate(cashAccount.balanceDate)}
                </div>
              </div>
              <div
                className={`font-mono text-xl font-semibold tabular-nums ${
                  netWorthSummary.cashBalance >= -0.004 ? 'text-slate-900' : 'text-red-600'
                }`}
              >
                {formatCurrency(netWorthSummary.cashBalance)}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Accessible Money</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(netWorthSummary.accessibleAssetsTotal)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Cash, Savings, Investing, Other
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Retirement Assets</div>
              <div className="mt-1 font-mono text-xl font-semibold text-slate-700 tabular-nums">
                {formatCurrency(netWorthSummary.retirementAssetsTotal)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">401(k), IRA, Roth</div>
            </div>
          </div>

          {netWorthSummary.propertyAssetsTotal > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-700">Property Assets</div>
                <div className="text-[11px] text-slate-400">Homes, vehicles & physical property</div>
              </div>
              <div className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                {formatCurrency(netWorthSummary.propertyAssetsTotal)}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-slate-500 tabular-nums">
              {assetCount} active {assetCount === 1 ? 'asset' : 'assets'} · {debtCount} active{' '}
              {debtCount === 1 ? 'debt' : 'debts'}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('assets')}
              className="font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <span>Manage Assets</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Explicit Math Rules Disclosure */}
          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowMathNotes((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 py-1"
            >
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" aria-hidden="true" />
                <span>How Net Worth, Cash Flow & Debts work</span>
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
                  <strong>Net Worth</strong> = Total Assets (Cash/Checking + Savings + Investing +
                  Property + Retirement + Other) minus Total Debts as of today. Income and expenses
                  never add directly into Net Worth.
                </li>
                <li>
                  <strong>Contributions</strong> appear in Expenses under Savings & Investing. From
                  take-home pay they reduce cash while adding to your asset; payroll deductions are
                  marked From paycheck and never subtracted twice.
                </li>
                <li>
                  <strong>Credit cards & loans</strong>: credit card purchases count as expenses and
                  raise debt, while paying the card lowers Cash & Debt without counting as a second
                  expense. Loan payments lower principal only (never interest, escrow, insurance, or
                  fees).
                </li>
                <li>
                  <strong>History</strong> locks past occurrences so editing recurring templates
                  never rewrites past records.
                </li>
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Right Column: Unified Immutable History */}
      <div className="lg:col-span-7">
        <HistoryLedger
          entries={historyEntries}
          onConfirmEntry={onConfirmHistory}
          onSkipEntry={onSkipHistory}
          onRestoreEntry={onRestoreHistory}
          onEditEntry={onEditHistory}
        />
      </div>
    </div>
  );
};
