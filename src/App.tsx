/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CreditCard,
  Database,
  Landmark,
  LayoutDashboard,
} from 'lucide-react';
import { AssetsView } from './components/AssetsView';
import { DataBackupModal } from './components/DataBackupModal';
import { DebtsView } from './components/DebtsView';
import { ExpensesView } from './components/ExpensesView';
import { IncomeView } from './components/IncomeView';
import { ItemFormModal, ModalTarget } from './components/ItemFormModal';
import { AppTab, OverviewView } from './components/OverviewView';
import { createEmptyFinanceState, createSampleFinanceState } from './data/sampleData';
import {
  AssetAccount,
  BalancePeriod,
  DebtAccount,
  ExpenseItem,
  FinanceState,
  HistoryEntry,
  IncomeSource,
  OverviewViewMode,
} from './types/finance';
import {
  calculatePeriodSummary,
  computeNetWorthSummary,
  findPotentialDuplicateYieldIncomes,
  formatCurrency,
  roundCurrency,
  syncHistoryEntries,
  toISODate,
} from './utils/financeMath';
import {
  loadFromIndexedDB,
  loadInitialStateSync,
  persistFinanceState,
} from './utils/storage';

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'income', label: 'Income', icon: ArrowUpCircle },
  { id: 'expenses', label: 'Expenses', icon: ArrowDownCircle },
  { id: 'debts', label: 'Debts', icon: CreditCard },
  { id: 'assets', label: 'Assets', icon: Landmark },
];

let monotonicTs = 0;
function nextIsoTimestamp(): string {
  const now = Date.now();
  monotonicTs = now <= monotonicTs ? monotonicTs + 1 : now;
  return new Date(monotonicTs).toISOString();
}

function makeHistoryId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function App() {
  const [state, setState] = useState<FinanceState>(() => {
    const initial = loadInitialStateSync();
    return {
      ...initial,
      historyEntries: syncHistoryEntries(initial),
    };
  });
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
          if (idbTime > prevTime) {
            return {
              ...idbState,
              historyEntries: syncHistoryEntries(idbState),
            };
          }
          return prev;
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
      const updated = updater(prev);
      const synced: FinanceState = {
        ...updated,
        schemaVersion: 3,
        historyEntries: syncHistoryEntries(updated),
        updatedAt: nextIsoTimestamp(),
      };
      persistFinanceState(synced);
      return synced;
    });
  };

  const todayIso = toISODate(new Date());
  const netWorthSummary = useMemo(() => computeNetWorthSummary(state, todayIso), [state, todayIso]);
  const summary = useMemo(() => calculatePeriodSummary(state, todayIso), [state, todayIso]);
  const duplicateYields = useMemo(() => findPotentialDuplicateYieldIncomes(state), [state]);

  const handleChangePeriod = (selectedPeriod: BalancePeriod) => {
    updateState((prev) => ({ ...prev, selectedPeriod }));
  };

  const handleChangeOverviewView = (overviewView: OverviewViewMode) => {
    updateState((prev) => ({ ...prev, overviewView }));
  };

  const handleSaveCashAccount = (balance: number, balanceDate: string, isCorrection: boolean) => {
    updateState((prev) => {
      const prevCash = computeNetWorthSummary(prev, toISODate(new Date())).cashBalance;
      const cleanBal = roundCurrency(balance);
      const nowIso = nextIsoTimestamp();
      const nextCash = {
        id: prev.cashAccount?.id || 'cash-checking',
        name: prev.cashAccount?.name || 'Cash / Checking',
        balance: cleanBal,
        balanceDate: balanceDate || toISODate(new Date()),
        balanceUpdatedAt: nowIso,
      };

      const entries: HistoryEntry[] = [...(prev.historyEntries ?? [])];
      if (isCorrection) {
        entries.push({
          id: makeHistoryId('hist-cash'),
          date: nextCash.balanceDate,
          type: 'balance_correction',
          status: 'confirmed',
          title: 'Cash / Checking balance correction',
          subtitle: `Adjusted from ${formatCurrency(prevCash)} to ${formatCurrency(cleanBal)}`,
          amount: roundCurrency(Math.abs(cleanBal - prevCash)),
          cashDelta: 0,
          previousBalance: prevCash,
          newBalance: cleanBal,
          sourceType: 'cash',
          sourceId: nextCash.id,
          createdAt: nowIso,
        });
      }

      return {
        ...prev,
        startingBalance: cleanBal,
        cashAccount: nextCash,
        historyEntries: entries,
      };
    });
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

  // Deleting a payment schedule MUST NOT delete its linked debt or property asset
  const handleDeleteExpense = (id: string) => {
    updateState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  };

  const handleSaveAsset = (asset: AssetAccount) => {
    updateState((prev) => {
      const exists = prev.assets.some((a) => a.id === asset.id);
      const nextAssets = exists
        ? prev.assets.map((a) => (a.id === asset.id ? asset : a))
        : [...prev.assets, asset];
      const nextDebts =
        asset.type === 'property' && asset.linkedDebtId
          ? (prev.debts ?? []).map((d) =>
              d.id === asset.linkedDebtId ? { ...d, linkedAssetId: asset.id } : d
            )
          : prev.debts ?? [];

      return {
        ...prev,
        assets: nextAssets,
        debts: nextDebts,
      };
    });
  };

  const handleToggleAsset = (id: string) => {
    updateState((prev) => ({
      ...prev,
      assets: prev.assets.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a)),
    }));
  };

  const handleDeleteAsset = (id: string) => {
    updateState((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.id !== id),
      incomes: prev.incomes.map((inc) => ({
        ...inc,
        deductions: (inc.deductions ?? []).map((d) =>
          d.linkedAssetId === id
            ? { ...d, linkedAssetId: undefined, employerMatchType: 'none', employerMatchAmount: undefined }
            : d
        ),
      })),
      expenses: prev.expenses.map((exp) =>
        exp.linkedPropertyAssetId === id ? { ...exp, linkedPropertyAssetId: undefined } : exp
      ),
      debts: (prev.debts ?? []).map((d) =>
        d.linkedAssetId === id ? { ...d, linkedAssetId: undefined } : d
      ),
    }));
  };

  const handleSaveDebt = (debt: DebtAccount) => {
    updateState((prev) => {
      const existingDebts = prev.debts ?? [];
      const exists = existingDebts.some((d) => d.id === debt.id);
      const nextDebts = exists
        ? existingDebts.map((d) => (d.id === debt.id ? debt : d))
        : [...existingDebts, debt];

      const nextAssets = debt.linkedAssetId
        ? prev.assets.map((a) =>
            a.id === debt.linkedAssetId ? { ...a, linkedDebtId: debt.id } : a
          )
        : prev.assets;

      const entries: HistoryEntry[] = [...(prev.historyEntries ?? [])];
      if (!exists) {
        const alreadyLogged = entries.some(
          (e) => e.type === 'new_debt' && e.linkedDebtId === debt.id
        );
        if (!alreadyLogged) {
          const nowIso = nextIsoTimestamp();
          entries.push({
            id: makeHistoryId('hist-newdebt'),
            date: debt.balanceDate || toISODate(new Date()),
            type: 'new_debt',
            status: 'confirmed',
            title: `Added debt: ${debt.name}`,
            subtitle: `Starting balance ${formatCurrency(-debt.balance)} (not income or expense)`,
            amount: roundCurrency(debt.balance),
            cashDelta: 0,
            sourceType: 'debt',
            sourceId: debt.id,
            linkedDebtId: debt.id,
            createdAt: nowIso,
          });
        }
      }

      return {
        ...prev,
        debts: nextDebts,
        assets: nextAssets,
        historyEntries: entries,
      };
    });
  };

  const handleToggleDebt = (id: string) => {
    updateState((prev) => ({
      ...prev,
      debts: (prev.debts ?? []).map((d) => (d.id === id ? { ...d, isActive: !d.isActive } : d)),
    }));
  };

  const handleDeleteDebt = (id: string) => {
    updateState((prev) => ({
      ...prev,
      debts: (prev.debts ?? []).filter((d) => d.id !== id),
      expenses: prev.expenses.map((exp) => ({
        ...exp,
        linkedDebtId: exp.linkedDebtId === id ? undefined : exp.linkedDebtId,
        chargedToDebtId: exp.chargedToDebtId === id ? undefined : exp.chargedToDebtId,
      })),
      assets: prev.assets.map((a) =>
        a.linkedDebtId === id ? { ...a, linkedDebtId: undefined } : a
      ),
    }));
  };

  const handleRecordAssetContribution = (params: {
    asset: AssetAccount;
    mode: 'deposit' | 'withdrawal';
    amount: number;
    date: string;
    note: string;
    syncWithCash: boolean;
  }) => {
    const { asset, mode, amount, date, note, syncWithCash } = params;
    const cleanAmt = roundCurrency(Math.max(0, amount));
    if (cleanAmt <= 0) return;

    updateState((prev) => {
      const nowIso = nextIsoTimestamp();
      const isDeposit = mode === 'deposit';
      const cashDelta = syncWithCash ? (isDeposit ? -cleanAmt : cleanAmt) : 0;
      const assetDelta = isDeposit ? cleanAmt : -cleanAmt;

      const entry: HistoryEntry = {
        id: makeHistoryId('hist-contrib'),
        date,
        type: 'contribution',
        status: 'confirmed',
        title: note || (isDeposit ? `${asset.name} contribution` : `${asset.name} withdrawal`),
        subtitle: isDeposit
          ? syncWithCash
            ? 'Manual transfer from Cash / Checking'
            : 'Manual asset addition (Cash unchanged)'
          : syncWithCash
          ? 'Manual withdrawal to Cash / Checking'
          : 'Manual asset withdrawal (Cash unchanged)',
        amount: cleanAmt,
        cashDelta,
        assetDelta,
        isFromPaycheck: false,
        sourceType: 'asset',
        sourceId: asset.id,
        linkedAssetId: asset.id,
        createdAt: nowIso,
      };

      return {
        ...prev,
        assets: prev.assets.map((a) =>
          a.id === asset.id
            ? {
                ...a,
                transactions: [
                  { id: makeHistoryId('tx'), date, type: mode, amount: cleanAmt, note: note || undefined },
                  ...a.transactions,
                ],
              }
            : a
        ),
        historyEntries: [...(prev.historyEntries ?? []), entry],
      };
    });
  };

  const handleCorrectAssetBalance = (
    asset: AssetAccount,
    newBalance: number,
    date: string,
    note: string
  ) => {
    const cleanBal = roundCurrency(Math.max(0, newBalance));
    updateState((prev) => {
      const nowIso = nextIsoTimestamp();
      const prevBal =
        computeNetWorthSummary(prev, toISODate(new Date())).assetSnapshots[asset.id]?.liveBalance ??
        asset.balance;

      const entry: HistoryEntry = {
        id: makeHistoryId('hist-acorr'),
        date,
        type: 'balance_correction',
        status: 'confirmed',
        title: note || `${asset.name} balance correction`,
        subtitle: `Adjusted from ${formatCurrency(prevBal)} to ${formatCurrency(cleanBal)}`,
        amount: roundCurrency(Math.abs(cleanBal - prevBal)),
        cashDelta: 0,
        previousBalance: prevBal,
        newBalance: cleanBal,
        sourceType: 'asset',
        sourceId: asset.id,
        linkedAssetId: asset.id,
        createdAt: nowIso,
      };

      return {
        ...prev,
        assets: prev.assets.map((a) =>
          a.id === asset.id
            ? { ...a, balance: cleanBal, balanceDate: date, balanceUpdatedAt: nowIso }
            : a
        ),
        historyEntries: [...(prev.historyEntries ?? []), entry],
      };
    });
  };

  const handleRecordDebtPayment = (params: {
    debt: DebtAccount;
    amount: number;
    date: string;
    principal: number;
    interest: number;
    escrow: number;
    fees: number;
    isEstimate: boolean;
    deductFromCash: boolean;
  }) => {
    const { debt, amount, date, principal, interest, escrow, fees, isEstimate, deductFromCash } =
      params;
    const cleanAmt = roundCurrency(Math.max(0, amount));
    if (cleanAmt <= 0) return;

    updateState((prev) => {
      const nowIso = nextIsoTimestamp();
      const parts = [`Principal ${formatCurrency(principal)}`];
      if (interest > 0) parts.push(`Interest ${formatCurrency(interest)}`);
      if (escrow > 0) parts.push(`Escrow ${formatCurrency(escrow)}`);
      if (fees > 0) parts.push(`Fees ${formatCurrency(fees)}`);
      if (!deductFromCash) parts.push('External payment');

      const entry: HistoryEntry = {
        id: makeHistoryId('hist-dpmt'),
        date,
        type: 'debt_payment',
        status: 'confirmed',
        title: `${debt.name} payment`,
        subtitle: parts.join(' · '),
        amount: cleanAmt,
        cashDelta: deductFromCash ? -cleanAmt : 0,
        sourceType: 'debt',
        sourceId: debt.id,
        linkedDebtId: debt.id,
        principalAmount: roundCurrency(principal),
        interestAmount: roundCurrency(interest),
        escrowAmount: roundCurrency(escrow),
        feesAmount: roundCurrency(fees),
        isEstimated: isEstimate,
        createdAt: nowIso,
      };

      return {
        ...prev,
        historyEntries: [...(prev.historyEntries ?? []), entry],
      };
    });
  };

  const handleRecordCardPurchase = (params: {
    card: DebtAccount;
    description: string;
    amount: number;
    date: string;
  }) => {
    const { card, description, amount, date } = params;
    const cleanAmt = roundCurrency(Math.max(0, amount));
    if (cleanAmt <= 0) return;

    updateState((prev) => {
      const nowIso = nextIsoTimestamp();
      const entry: HistoryEntry = {
        id: makeHistoryId('hist-ccpurch'),
        date,
        type: 'expense',
        status: 'confirmed',
        title: description,
        subtitle: `Charged to ${card.name} · Raises card balance`,
        amount: cleanAmt,
        cashDelta: 0,
        sourceType: 'debt',
        sourceId: card.id,
        linkedDebtId: card.id,
        isCreditCardPurchase: true,
        createdAt: nowIso,
      };
      return {
        ...prev,
        historyEntries: [...(prev.historyEntries ?? []), entry],
      };
    });
  };

  const handleCorrectDebtBalance = (
    debt: DebtAccount,
    newBalance: number,
    date: string,
    note: string
  ) => {
    const cleanBal = roundCurrency(Math.max(0, newBalance));
    updateState((prev) => {
      const nowIso = nextIsoTimestamp();
      const prevBal =
        computeNetWorthSummary(prev, toISODate(new Date())).debtSnapshots[debt.id]?.liveBalance ??
        debt.balance;

      const entry: HistoryEntry = {
        id: makeHistoryId('hist-dcorr'),
        date,
        type: 'balance_correction',
        status: 'confirmed',
        title: note || `${debt.name} balance correction`,
        subtitle: `Adjusted from ${formatCurrency(-prevBal)} to ${formatCurrency(-cleanBal)}`,
        amount: roundCurrency(Math.abs(cleanBal - prevBal)),
        cashDelta: 0,
        previousBalance: prevBal,
        newBalance: cleanBal,
        sourceType: 'debt',
        sourceId: debt.id,
        linkedDebtId: debt.id,
        createdAt: nowIso,
      };

      return {
        ...prev,
        debts: (prev.debts ?? []).map((d) =>
          d.id === debt.id
            ? { ...d, balance: cleanBal, balanceDate: date, balanceUpdatedAt: nowIso }
            : d
        ),
        historyEntries: [...(prev.historyEntries ?? []), entry],
      };
    });
  };

  const handleConfirmHistory = (id: string) => {
    updateState((prev) => ({
      ...prev,
      historyEntries: (prev.historyEntries ?? []).map((e) =>
        e.id === id ? { ...e, status: 'confirmed' } : e
      ),
    }));
  };

  const handleSkipHistory = (id: string) => {
    updateState((prev) => ({
      ...prev,
      historyEntries: (prev.historyEntries ?? []).map((e) =>
        e.id === id ? { ...e, status: 'skipped' } : e
      ),
    }));
  };

  const handleRestoreHistory = (id: string) => {
    updateState((prev) => ({
      ...prev,
      historyEntries: (prev.historyEntries ?? []).map((e) =>
        e.id === id ? { ...e, status: 'confirmed' } : e
      ),
    }));
  };

  const handleEditHistory = (
    id: string,
    updates: { title: string; amount: number; date: string }
  ) => {
    const cleanAmt = roundCurrency(Math.max(0, updates.amount));
    updateState((prev) => ({
      ...prev,
      historyEntries: (prev.historyEntries ?? []).map((entry) => {
        if (entry.id !== id) return entry;

        let cashDelta = entry.cashDelta;
        let assetDelta = entry.assetDelta;
        let principalAmount = entry.principalAmount;

        if (entry.type === 'paycheck' || entry.type === 'income') {
          cashDelta = cleanAmt;
        } else if (entry.type === 'expense') {
          cashDelta = entry.isCreditCardPurchase ? 0 : -cleanAmt;
        } else if (entry.type === 'contribution') {
          const isWithdrawal =
            typeof entry.assetDelta === 'number'
              ? entry.assetDelta < 0
              : Boolean(entry.subtitle?.toLowerCase().includes('withdrawal'));
          if (entry.isFromPaycheck) {
            cashDelta = 0;
            assetDelta = isWithdrawal ? -cleanAmt : cleanAmt + (entry.employerMatchAmount ?? 0);
          } else {
            cashDelta = entry.cashDelta === 0 ? 0 : isWithdrawal ? cleanAmt : -cleanAmt;
            assetDelta = isWithdrawal ? -cleanAmt : cleanAmt + (entry.employerMatchAmount ?? 0);
          }
        } else if (entry.type === 'debt_payment') {
          cashDelta = entry.cashDelta === 0 ? 0 : -cleanAmt;
          const nonPrincipal =
            (entry.interestAmount ?? 0) + (entry.escrowAmount ?? 0) + (entry.feesAmount ?? 0);
          principalAmount = Math.max(0, roundCurrency(cleanAmt - nonPrincipal));
        }

        return {
          ...entry,
          status: 'edited',
          title: updates.title.trim() || entry.title,
          date: updates.date || entry.date,
          amount: cleanAmt,
          cashDelta,
          assetDelta,
          principalAmount,
        };
      }),
    }));
  };

  const handleMergeDuplicateYield = (incomeId: string) => {
    updateState((prev) => ({
      ...prev,
      incomes: prev.incomes.map((i) => (i.id === incomeId ? { ...i, isActive: false } : i)),
    }));
  };

  const handleDismissDuplicateYield = (incomeId: string) => {
    updateState((prev) => ({
      ...prev,
      dismissedDuplicateYieldIncomeIds: Array.from(
        new Set([...(prev.dismissedDuplicateYieldIncomeIds ?? []), incomeId])
      ),
    }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-13 sm:h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ClearFlow
          </button>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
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
            overviewView={state.overviewView ?? 'net_worth'}
            summary={summary}
            netWorthSummary={netWorthSummary}
            cashAccount={
              state.cashAccount ?? {
                id: 'cash-checking',
                name: 'Cash / Checking',
                balance: state.startingBalance,
                balanceDate: todayIso,
              }
            }
            selectedPeriod={state.selectedPeriod}
            historyEntries={state.historyEntries ?? []}
            incomeCount={state.incomes.filter((i) => i.isActive).length}
            expenseCount={state.expenses.filter((e) => e.isActive).length}
            assetCount={state.assets.filter((a) => a.isActive).length}
            debtCount={(state.debts ?? []).filter((d) => d.isActive).length}
            onChangeOverviewView={handleChangeOverviewView}
            onChangePeriod={handleChangePeriod}
            onSaveCashAccount={handleSaveCashAccount}
            onConfirmHistory={handleConfirmHistory}
            onSkipHistory={handleSkipHistory}
            onRestoreHistory={handleRestoreHistory}
            onEditHistory={handleEditHistory}
            onNavigateTab={setActiveTab}
            onQuickAdd={(type) => setModalTarget({ type })}
          />
        )}

        {activeTab === 'income' && (
          <IncomeView
            incomes={state.incomes}
            assets={state.assets}
            derivedYields={summary.derivedYields}
            duplicateYields={duplicateYields}
            selectedPeriod={state.selectedPeriod}
            totalPeriodGrossIncome={summary.totalGrossIncome}
            totalPeriodTaxes={summary.totalTaxes}
            totalPeriodPayrollDeductions={summary.totalPayrollDeductions}
            totalPeriodPaidOutYield={summary.totalPaidOutYield}
            totalPeriodIncome={summary.totalIncome}
            onAdd={() => setModalTarget({ type: 'income' })}
            onEdit={(item) => setModalTarget({ type: 'income', item })}
            onEditAsset={(item) => setModalTarget({ type: 'asset', item })}
            onToggle={handleToggleIncome}
            onDelete={handleDeleteIncome}
            onMergeDuplicateYield={handleMergeDuplicateYield}
            onDismissDuplicateYield={handleDismissDuplicateYield}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesView
            expenses={state.expenses}
            assets={state.assets}
            debts={state.debts ?? []}
            debtSnapshots={netWorthSummary.debtSnapshots}
            historyEntries={state.historyEntries ?? []}
            savingsInvestingExpenseItems={summary.savingsInvestingExpenseItems}
            selectedPeriod={state.selectedPeriod}
            totalPeriodExpenses={summary.totalExpenses}
            fixedPeriodExpenses={summary.fixedExpenses}
            variablePeriodExpenses={summary.variableExpenses}
            totalTakeHomeAssetTransfers={summary.totalTakeHomeAssetTransfers}
            totalPayrollAssetContributions={summary.totalPayrollAssetContributions}
            onAdd={() => setModalTarget({ type: 'expense' })}
            onEdit={(item) => setModalTarget({ type: 'expense', item })}
            onEditAsset={(item) => setModalTarget({ type: 'asset', item })}
            onToggle={handleToggleExpense}
            onDelete={handleDeleteExpense}
          />
        )}

        {activeTab === 'assets' && (
          <AssetsView
            assets={state.assets}
            debts={state.debts ?? []}
            incomes={state.incomes}
            assetSnapshots={netWorthSummary.assetSnapshots}
            debtSnapshots={netWorthSummary.debtSnapshots}
            cashBalance={netWorthSummary.cashBalance}
            cashBalanceDate={state.cashAccount?.balanceDate ?? todayIso}
            selectedPeriod={state.selectedPeriod}
            totalTakeHomeAssetTransfers={summary.totalTakeHomeAssetTransfers}
            totalPayrollAssetContributions={summary.totalPayrollAssetContributions}
            totalEmployerMatches={summary.totalEmployerMatches}
            accessibleAssetsTotal={summary.accessibleAssetsTotal}
            propertyAssetsTotal={summary.propertyAssetsTotal}
            retirementAssetsTotal={summary.retirementAssetsTotal}
            totalReinvestedYield={summary.totalReinvestedYield}
            totalPaidOutYield={summary.totalPaidOutYield}
            onAdd={() => setModalTarget({ type: 'asset' })}
            onEdit={(item) => setModalTarget({ type: 'asset', item })}
            onUpdateAsset={handleSaveAsset}
            onRecordAssetContribution={handleRecordAssetContribution}
            onCorrectAssetBalance={handleCorrectAssetBalance}
            onToggle={handleToggleAsset}
            onDelete={handleDeleteAsset}
          />
        )}

        {activeTab === 'debts' && (
          <DebtsView
            debts={state.debts ?? []}
            debtSnapshots={netWorthSummary.debtSnapshots}
            assets={state.assets}
            expenses={state.expenses}
            totalDebts={netWorthSummary.totalDebts}
            hasEstimatedDebts={netWorthSummary.hasEstimatedDebts}
            onAdd={() => setModalTarget({ type: 'debt' })}
            onEdit={(item) => setModalTarget({ type: 'debt', item })}
            onToggle={handleToggleDebt}
            onDelete={handleDeleteDebt}
            onRecordPayment={handleRecordDebtPayment}
            onRecordCardPurchase={handleRecordCardPurchase}
            onCorrectDebtBalance={handleCorrectDebtBalance}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[48px] transition-colors whitespace-nowrap ${
                  active ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[10px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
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
        assets={state.assets}
        debts={state.debts ?? []}
        onClose={() => setModalTarget(null)}
        onSaveIncome={handleSaveIncome}
        onSaveExpense={handleSaveExpense}
        onSaveAsset={handleSaveAsset}
        onSaveDebt={handleSaveDebt}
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
