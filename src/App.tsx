/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Database,
  LayoutDashboard,
  PiggyBank,
} from 'lucide-react';
import { DataBackupModal } from './components/DataBackupModal';
import { ExpensesView } from './components/ExpensesView';
import { IncomeView } from './components/IncomeView';
import { ItemFormModal, ModalTarget } from './components/ItemFormModal';
import { AppTab, OverviewView } from './components/OverviewView';
import { SavingsView } from './components/SavingsView';
import { createEmptyFinanceState, createSampleFinanceState } from './data/sampleData';
import {
  BalancePeriod,
  CashFlowHorizon,
  ExpenseItem,
  FinanceState,
  IncomeSource,
  SavingsGoal,
} from './types/finance';
import { calculateCashFlow, calculatePeriodSummary } from './utils/financeMath';
import {
  loadFromIndexedDB,
  loadInitialStateSync,
  persistFinanceState,
} from './utils/storage';

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'income', label: 'Income', icon: ArrowUpCircle },
  { id: 'expenses', label: 'Expenses', icon: ArrowDownCircle },
  { id: 'savings', label: 'Savings', icon: PiggyBank },
];

export default function App() {
  const [state, setState] = useState<FinanceState>(() => loadInitialStateSync());
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isHydratedFromIdb, setIsHydratedFromIdb] = useState(false);

  // Sync with IndexedDB on initial mount
  useEffect(() => {
    let mounted = true;
    loadFromIndexedDB().then((idbState) => {
      if (!mounted) return;
      if (idbState) {
        setState((prev) => {
          const prevTime = Date.parse(prev.updatedAt || '0') || 0;
          const idbTime = Date.parse(idbState.updatedAt || '0') || 0;
          return idbTime > prevTime ? idbState : prev;
        });
      }
      setIsHydratedFromIdb(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist every state change to localStorage + IndexedDB
  useEffect(() => {
    if (!isHydratedFromIdb) return;
    persistFinanceState(state);
  }, [state, isHydratedFromIdb]);

  const updateState = (updater: (prev: FinanceState) => FinanceState) => {
    setState((prev) => {
      const next = {
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      };
      persistFinanceState(next);
      return next;
    });
  };

  const summary = useMemo(() => calculatePeriodSummary(state), [state]);
  const cashFlow = useMemo(() => calculateCashFlow(state), [state]);

  const handleChangePeriod = (selectedPeriod: BalancePeriod) => {
    updateState((prev) => ({ ...prev, selectedPeriod }));
  };

  const handleChangeStartingBalance = (startingBalance: number) => {
    updateState((prev) => ({ ...prev, startingBalance }));
  };

  const handleChangeHorizon = (cashFlowHorizon: CashFlowHorizon) => {
    updateState((prev) => ({ ...prev, cashFlowHorizon }));
  };

  const handleSaveIncome = (income: IncomeSource) => {
    updateState((prev) => {
      const exists = prev.incomes.some((i) => i.id === income.id);
      return {
        ...prev,
        incomes: exists
          ? prev.incomes.map((i) => (i.id === income.id ? income : i))
          : [...prev.incomes, income],
      };
    });
  };

  const handleToggleIncome = (id: string) => {
    updateState((prev) => ({
      ...prev,
      incomes: prev.incomes.map((i) => (i.id === id ? { ...i, isActive: !i.isActive } : i)),
    }));
  };

  const handleDeleteIncome = (id: string) => {
    updateState((prev) => ({
      ...prev,
      incomes: prev.incomes.filter((i) => i.id !== id),
    }));
  };

  const handleSaveExpense = (expense: ExpenseItem) => {
    updateState((prev) => {
      const exists = prev.expenses.some((e) => e.id === expense.id);
      return {
        ...prev,
        expenses: exists
          ? prev.expenses.map((e) => (e.id === expense.id ? expense : e))
          : [...prev.expenses, expense],
      };
    });
  };

  const handleToggleExpense = (id: string) => {
    updateState((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) => (e.id === id ? { ...e, isActive: !e.isActive } : e)),
    }));
  };

  const handleDeleteExpense = (id: string) => {
    updateState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  };

  const handleSaveSavings = (goal: SavingsGoal) => {
    updateState((prev) => {
      const exists = prev.savingsGoals.some((g) => g.id === goal.id);
      return {
        ...prev,
        savingsGoals: exists
          ? prev.savingsGoals.map((g) => (g.id === goal.id ? goal : g))
          : [...prev.savingsGoals, goal],
      };
    });
  };

  const handleToggleSavings = (id: string) => {
    updateState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) =>
        g.id === id ? { ...g, isActive: !g.isActive } : g
      ),
    }));
  };

  const handleDeleteSavings = (id: string) => {
    updateState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar (Desktop 3-zone contract; Compact header on mobile) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-13 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ClearFlow
          </button>

          {/* Zone 2: Desktop Navigation */}
          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-slate-900 border-slate-900'
                      : 'text-slate-500 border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsBackupOpen(true)}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>Data</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-24 md:pb-12">
        {activeTab === 'overview' && (
          <OverviewView
            summary={summary}
            cashFlow={cashFlow}
            startingBalance={state.startingBalance}
            selectedPeriod={state.selectedPeriod}
            cashFlowHorizon={state.cashFlowHorizon}
            incomeCount={state.incomes.filter((i) => i.isActive).length}
            expenseCount={state.expenses.filter((e) => e.isActive).length}
            savingsCount={state.savingsGoals.filter((g) => g.isActive).length}
            onChangePeriod={handleChangePeriod}
            onChangeStartingBalance={handleChangeStartingBalance}
            onChangeHorizon={handleChangeHorizon}
            onNavigateTab={setActiveTab}
            onQuickAdd={(type) => setModalTarget({ type })}
          />
        )}

        {activeTab === 'income' && (
          <IncomeView
            incomes={state.incomes}
            selectedPeriod={state.selectedPeriod}
            totalPeriodGrossIncome={summary.totalGrossIncome}
            totalPeriodTaxes={summary.totalTaxes}
            totalPeriodIncome={summary.totalIncome}
            onAdd={() => setModalTarget({ type: 'income' })}
            onEdit={(item) => setModalTarget({ type: 'income', item })}
            onToggle={handleToggleIncome}
            onDelete={handleDeleteIncome}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesView
            expenses={state.expenses}
            selectedPeriod={state.selectedPeriod}
            totalPeriodExpenses={summary.totalExpenses}
            fixedPeriodExpenses={summary.fixedExpenses}
            variablePeriodExpenses={summary.variableExpenses}
            onAdd={() => setModalTarget({ type: 'expense' })}
            onEdit={(item) => setModalTarget({ type: 'expense', item })}
            onToggle={handleToggleExpense}
            onDelete={handleDeleteExpense}
          />
        )}

        {activeTab === 'savings' && (
          <SavingsView
            goals={state.savingsGoals}
            incomes={state.incomes}
            selectedPeriod={state.selectedPeriod}
            totalPeriodSavings={summary.totalSavings}
            onAdd={() => setModalTarget({ type: 'savings' })}
            onEdit={(item) => setModalTarget({ type: 'savings', item })}
            onUpdateGoal={handleSaveSavings}
            onAdjustStartingBalance={(delta) =>
              updateState((prev) => ({
                ...prev,
                startingBalance: Math.round((prev.startingBalance + delta + Number.EPSILON) * 100) / 100,
              }))
            }
            onToggle={handleToggleSavings}
            onDelete={handleDeleteSavings}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] transition-colors ${
                  active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[11px] font-medium tracking-tight mt-0.5">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Add / Edit Item Modal */}
      <ItemFormModal
        target={modalTarget}
        onClose={() => setModalTarget(null)}
        onSaveIncome={handleSaveIncome}
        onSaveExpense={handleSaveExpense}
        onSaveSavings={handleSaveSavings}
      />

      {/* Data Backup / Reset Modal */}
      <DataBackupModal
        isOpen={isBackupOpen}
        state={state}
        onClose={() => setIsBackupOpen(false)}
        onImportState={(next) => updateState(() => next)}
        onLoadSample={() => updateState(() => createSampleFinanceState())}
        onClearAll={() => updateState(() => createEmptyFinanceState())}
      />
    </div>
  );
}
