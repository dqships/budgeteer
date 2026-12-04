import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  DollarSign,
  Pencil,
  Plus,
  Power,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  AssetAccount,
  DebtAccount,
  DebtCategory,
  ExpenseItem,
  LiveDebtSnapshot,
} from '../types/finance';
import {
  computeLoanPaymentSplit,
  formatCurrency,
  formatOrdinalDay,
  formatShortDate,
  roundCurrency,
  toISODate,
} from '../utils/financeMath';

interface DebtsViewProps {
  debts: DebtAccount[];
  debtSnapshots: Record<string, LiveDebtSnapshot>;
  assets: AssetAccount[];
  expenses: ExpenseItem[];
  totalDebts: number;
  hasEstimatedDebts: boolean;
  onAdd: () => void;
  onEdit: (debt: DebtAccount) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onRecordPayment: (params: {
    debt: DebtAccount;
    amount: number;
    date: string;
    principal: number;
    interest: number;
    escrow: number;
    fees: number;
    isEstimate: boolean;
    deductFromCash: boolean;
  }) => void;
  onRecordCardPurchase: (params: {
    card: DebtAccount;
    description: string;
    amount: number;
    date: string;
  }) => void;
  onCorrectDebtBalance: (debt: DebtAccount, newBalance: number, date: string, note: string) => void;
}

export const DEBT_CATEGORY_LABELS: Record<DebtCategory, string> = {
  personal: 'Personal',
  auto: 'Auto',
  mortgage: 'Mortgage',
  student: 'Student',
  credit_card: 'Credit Card',
  medical: 'Medical',
  other: 'Other',
};

export const DebtsView: React.FC<DebtsViewProps> = ({
  debts,
  debtSnapshots,
  assets,
  expenses,
  totalDebts,
  hasEstimatedDebts,
  onAdd,
  onEdit,
  onToggle,
  onDelete,
  onRecordPayment,
  onRecordCardPurchase,
  onCorrectDebtBalance,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | DebtCategory>('all');
  const [activeAction, setActiveAction] = useState<{
    debtId: string;
    mode: 'payment' | 'purchase' | 'correction';
  } | null>(null);

  const todayIso = toISODate(new Date());
  const [draftAmount, setDraftAmount] = useState('');
  const [draftDate, setDraftDate] = useState(todayIso);
  const [draftDesc, setDraftDesc] = useState('');
  const [draftInterest, setDraftInterest] = useState('');
  const [draftEscrow, setDraftEscrow] = useState('');
  const [draftFees, setDraftFees] = useState('');
  const [deductFromCash, setDeductFromCash] = useState(true);

  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const filteredDebts = useMemo(() => {
    if (catFilter === 'all') return debts;
    return debts.filter((d) => d.category === catFilter);
  }, [debts, catFilter]);

  const openAction = (debt: DebtAccount, mode: 'payment' | 'purchase' | 'correction') => {
    if (activeAction?.debtId === debt.id && activeAction.mode === mode) {
      setActiveAction(null);
      return;
    }
    const snap = debtSnapshots[debt.id];
    const curBal = snap?.liveBalance ?? debt.balance;
    setActiveAction({ debtId: debt.id, mode });
    setDraftDate(todayIso);
    setDraftDesc('');
    setDraftInterest('');
    setDraftEscrow('');
    setDraftFees('');
    setDeductFromCash(true);

    if (mode === 'correction') {
      setDraftAmount(String(curBal));
    } else if (mode === 'payment') {
      setDraftAmount(debt.minimumPayment ? String(Math.min(curBal, debt.minimumPayment)) : '');
    } else {
      setDraftAmount('');
    }
  };

  const handleActionSubmit = (debt: DebtAccount, e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAction) return;
    const snap = debtSnapshots[debt.id];
    const curBal = snap?.liveBalance ?? debt.balance;
    const amt = roundCurrency(Math.max(0, Number(draftAmount) || 0));
    const date = draftDate && draftDate <= todayIso ? draftDate : todayIso;

    if (activeAction.mode === 'correction') {
      onCorrectDebtBalance(
        debt,
        amt,
        date,
        draftDesc.trim() || `Manual balance correction from -${formatCurrency(curBal)}`
      );
      setActiveAction(null);
      return;
    }

    if (!(amt > 0)) return;

    if (activeAction.mode === 'purchase') {
      onRecordCardPurchase({
        card: debt,
        description: draftDesc.trim() || `${debt.name} Purchase`,
        amount: amt,
        date,
      });
      setActiveAction(null);
      return;
    }

    // Debt Payment
    const explicitInterest = draftInterest.trim() !== '' ? Number(draftInterest) || 0 : undefined;
    const escrow = Math.max(0, Number(draftEscrow) || 0);
    const fees = Math.max(0, Number(draftFees) || 0);

    if (typeof explicitInterest === 'number') {
      const principal = Math.min(curBal, Math.max(0, roundCurrency(amt - explicitInterest - escrow - fees)));
      onRecordPayment({
        debt,
        amount: Math.min(amt, roundCurrency(curBal + explicitInterest + escrow + fees)),
        date,
        principal,
        interest: explicitInterest,
        escrow,
        fees,
        isEstimate: false,
        deductFromCash,
      });
    } else {
      const split = computeLoanPaymentSplit({
        debt,
        currentDebtBalance: curBal,
        scheduledPaymentAmount: amt,
        frequency: 'monthly',
        escrowAmount: escrow,
        feesAmount: fees,
        isMortgage: debt.category === 'mortgage',
        breakdownProvided: debt.category !== 'mortgage' || draftEscrow.trim() !== '',
      });
      onRecordPayment({
        debt,
        amount: split.actualPayment,
        date,
        principal: split.principal,
        interest: split.interest,
        escrow: split.escrow,
        fees: split.fees,
        isEstimate: debt.category !== 'credit_card' && split.isEstimate,
        deductFromCash,
      });
    }
    setActiveAction(null);
  };

  const categoriesPresent = useMemo(() => {
    const present = new Set(debts.map((d) => d.category));
    return (Object.keys(DEBT_CATEGORY_LABELS) as DebtCategory[]).filter((c) => present.has(c));
  }, [debts]);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Total active debt balance
            {hasEstimatedDebts ? ' · Includes estimated balances' : ''}
          </div>
          <div className="mt-1 font-mono text-3xl sm:text-4xl font-semibold text-red-600 tabular-nums">
            {totalDebts > 0 ? `-${formatCurrency(totalDebts)}` : '$0'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Adding existing debts updates Net Worth without counting as income or a new expense.
          </p>
        </div>

        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Debt</span>
        </button>
      </section>

      {/* Debts List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {debts.length > 0 && categoriesPresent.length > 1 && (
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 overflow-x-auto">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setCatFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                  catFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({debts.length})
              </button>
              {categoriesPresent.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                    catFilter === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {DEBT_CATEGORY_LABELS[cat]} (
                  {debts.filter((d) => d.category === cat).length})
                </button>
              ))}
            </div>
          </div>
        )}

        {debts.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CreditCard className="w-8 h-8 text-slate-300 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">No debts added yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Track credit cards, auto loans, mortgages, student loans, personal, or medical debt.
              Balances display as negative and update automatically as principal is paid down.
            </p>
            <button
              type="button"
              onClick={onAdd}
              className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add First Debt</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredDebts.map((debt) => {
              const snap = debtSnapshots[debt.id];
              const liveBal = snap?.liveBalance ?? debt.balance;
              const isPaidOff = snap?.isPaidOff ?? liveBal <= 0.004;
              const isEstimate = snap?.isEstimate ?? false;
              const linkedAsset = debt.linkedAssetId ? assetById.get(debt.linkedAssetId) : undefined;
              const linkedSchedules = expenses.filter((e) => e.linkedDebtId === debt.id);
              const isCreditCard = debt.category === 'credit_card';
              const isActing = activeAction?.debtId === debt.id;

              return (
                <div
                  key={debt.id}
                  className={`p-5 sm:px-6 transition-colors ${
                    debt.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {debt.name}
                        </h3>
                        <span className="text-xs font-medium text-slate-500">
                          · {DEBT_CATEGORY_LABELS[debt.category]}
                        </span>
                        {isPaidOff && (
                          <span className="text-xs font-medium text-emerald-700">· Paid off</span>
                        )}
                        {isEstimate && !isPaidOff && (
                          <span className="text-xs font-medium text-amber-700">· Estimated</span>
                        )}
                        {!debt.isActive && (
                          <span className="text-xs font-medium text-slate-400">· Paused</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-1 tabular-nums">
                        <span>As of {formatShortDate(debt.balanceDate)}</span>
                        {typeof debt.apr === 'number' ? (
                          <>
                            <span>·</span>
                            <span className="font-mono">{debt.apr}% APR</span>
                          </>
                        ) : (
                          !isCreditCard && (
                            <>
                              <span>·</span>
                              <span className="text-amber-700">No APR set</span>
                            </>
                          )
                        )}
                        {typeof debt.minimumPayment === 'number' && debt.minimumPayment > 0 && (
                          <>
                            <span>·</span>
                            <span>Min {formatCurrency(debt.minimumPayment)}</span>
                          </>
                        )}
                        {typeof debt.dueDayOfMonth === 'number' && (
                          <>
                            <span>·</span>
                            <span>Due {formatOrdinalDay(debt.dueDayOfMonth)}</span>
                          </>
                        )}
                      </div>

                      {(linkedAsset || linkedSchedules.length > 0) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          {linkedAsset && (
                            <span>
                              Linked property: <strong>{linkedAsset.name}</strong> (
                              {formatCurrency(linkedAsset.balance)})
                            </span>
                          )}
                          {linkedSchedules.map((sch) => (
                            <span key={sch.id}>
                              Linked schedule: <strong>{sch.name}</strong> (
                              {formatCurrency(sch.amount)})
                              {isPaidOff ? ' · stopped at payoff' : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <div
                          className={`font-mono text-lg sm:text-xl font-semibold tabular-nums ${
                            isPaidOff ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {isPaidOff ? '$0' : `-${formatCurrency(liveBal)}`}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {isEstimate && !isPaidOff ? 'Estimated balance' : 'Current balance'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggle(debt.id)}
                          aria-label={debt.isActive ? `Pause ${debt.name}` : `Activate ${debt.name}`}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                            debt.isActive
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(debt)}
                          aria-label={`Edit ${debt.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(debt.id)}
                          aria-label={`Delete ${debt.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions Row */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isPaidOff}
                      onClick={() => openAction(debt, 'payment')}
                      className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        isActing && activeAction?.mode === 'payment'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <DollarSign className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Make Payment</span>
                    </button>

                    {isCreditCard && (
                      <button
                        type="button"
                        onClick={() => openAction(debt, 'purchase')}
                        className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          isActing && activeAction?.mode === 'purchase'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Log Purchase</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openAction(debt, 'correction')}
                      className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        isActing && activeAction?.mode === 'correction'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Set Balance</span>
                    </button>
                  </div>

                  {/* Inline Action Drawer */}
                  {isActing && activeAction && (
                    <form
                      onSubmit={(e) => handleActionSubmit(debt, e)}
                      className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="text-xs font-semibold text-slate-800">
                        {activeAction.mode === 'payment'
                          ? `Record payment toward ${debt.name}`
                          : activeAction.mode === 'purchase'
                          ? `Log credit card purchase on ${debt.name}`
                          : `Correct balance for ${debt.name}`}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {activeAction.mode === 'correction' ? 'New Balance ($)' : 'Amount ($)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={activeAction.mode === 'correction' ? '0' : '0.01'}
                            required
                            autoFocus
                            value={draftAmount}
                            onChange={(e) => setDraftAmount(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Date
                          </label>
                          <input
                            type="date"
                            max={todayIso}
                            value={draftDate}
                            onChange={(e) => setDraftDate(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 font-mono text-sm bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                        {activeAction.mode !== 'payment' && (
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              {activeAction.mode === 'purchase' ? 'Purchase description' : 'Note'}
                            </label>
                            <input
                              type="text"
                              value={draftDesc}
                              onChange={(e) => setDraftDesc(e.target.value)}
                              placeholder={
                                activeAction.mode === 'purchase'
                                  ? 'e.g. Groceries, Gas'
                                  : 'e.g. Statement sync'
                              }
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        )}
                      </div>

                      {activeAction.mode === 'payment' && (
                        <>
                          <div className="grid grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Interest portion ($)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={draftInterest}
                                onChange={(e) => setDraftInterest(e.target.value)}
                                placeholder={typeof debt.apr === 'number' ? 'Auto APR' : 'Optional'}
                                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Escrow / Ins. ($)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={draftEscrow}
                                onChange={(e) => setDraftEscrow(e.target.value)}
                                placeholder="0"
                                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Fees ($)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={draftFees}
                                onChange={(e) => setDraftFees(e.target.value)}
                                placeholder="0"
                                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                              />
                            </div>
                          </div>

                          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={deductFromCash}
                              onChange={(e) => setDeductFromCash(e.target.checked)}
                              className="w-4 h-4 rounded border-slate-300 text-slate-900"
                            />
                            <span>
                              {isCreditCard
                                ? 'Lower Cash/Checking & Card balance (does not count as a second expense)'
                                : 'Deduct payment from Cash/Checking'}
                            </span>
                          </label>
                        </>
                      )}

                      {activeAction.mode === 'purchase' && (
                        <p className="text-[11px] text-slate-500">
                          Recorded as an Expense that increases this card&apos;s debt without
                          subtracting Cash/Checking until you pay the card.
                        </p>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveAction(null)}
                          className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="min-h-[38px] px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                        >
                          {activeAction.mode === 'payment'
                            ? 'Confirm Payment'
                            : activeAction.mode === 'purchase'
                            ? 'Save Purchase'
                            : 'Save Balance'}
                        </button>
                      </div>
                    </form>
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
