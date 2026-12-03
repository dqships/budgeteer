import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  CheckCircle2,
  Gift,
  Sparkles,
} from 'lucide-react';
import { CashFlowHorizon, CashFlowResult } from '../types/finance';
import {
  formatCurrency,
  formatOrdinalDay,
  formatShortDate,
  HORIZON_LABELS,
  parseISODate,
} from '../utils/financeMath';

interface CashFlowLedgerProps {
  cashFlow: CashFlowResult;
  startingBalance: number;
  horizon: CashFlowHorizon;
  onChangeStartingBalance: (value: number) => void;
  onChangeHorizon: (horizon: CashFlowHorizon) => void;
}

type LedgerFilter = 'all' | 'income' | 'shortages';

export const CashFlowLedger: React.FC<CashFlowLedgerProps> = ({
  cashFlow,
  startingBalance,
  horizon,
  onChangeStartingBalance,
  onChangeHorizon,
}) => {
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [balanceInput, setBalanceInput] = useState<string>(String(startingBalance));
  const [isEditingBalance, setIsEditingBalance] = useState(false);

  const displayedInput = isEditingBalance ? balanceInput : String(startingBalance);

  const handleBalanceChange = (raw: string) => {
    setBalanceInput(raw);
    const cleaned = raw.replace(/[^0-9.-]/g, '');
    if (cleaned === '' || cleaned === '-' || cleaned === '.') {
      onChangeStartingBalance(0);
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
      onChangeStartingBalance(parsed);
    }
  };

  const filteredEvents = useMemo(() => {
    if (filter === 'income') {
      return cashFlow.events.filter(
        (e) => e.type === 'income' || e.type === 'bonus' || e.type === 'yield'
      );
    }
    if (filter === 'shortages') {
      return cashFlow.events.filter((e) => e.isNegativeBalance);
    }
    return cashFlow.events;
  }, [cashFlow.events, filter]);

  const hasShortage = cashFlow.lowestBalance < -0.004;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Paycheck-by-Paycheck Cash Flow
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Running balance across every paycheck, bonus, bill, paid yield, and asset transfer
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto overflow-x-auto max-w-full">
          {(Object.keys(HORIZON_LABELS) as CashFlowHorizon[]).map((key) => {
            const active = horizon === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChangeHorizon(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {HORIZON_LABELS[key]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Starting balance + Low-point diagnostic row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-b border-slate-200">
        <div className="flex items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <div>
            <label
              htmlFor="starting-balance-input"
              className="block text-xs font-medium text-slate-500"
            >
              Starting available balance
            </label>
            <span className="text-xs text-slate-400">Cash on hand right now</span>
          </div>
          <div className="relative w-32 shrink-0">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-500">
              $
            </span>
            <input
              id="starting-balance-input"
              type="text"
              inputMode="decimal"
              value={displayedInput}
              onFocus={() => {
                setBalanceInput(startingBalance === 0 ? '' : String(startingBalance));
                setIsEditingBalance(true);
              }}
              onBlur={() => {
                setIsEditingBalance(false);
                setBalanceInput(String(startingBalance));
              }}
              onChange={(e) => handleBalanceChange(e.target.value)}
              placeholder="0"
              className="w-full min-h-[44px] pl-7 pr-3 py-2 text-right font-mono text-base font-semibold tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900"
            />
          </div>
        </div>

        {cashFlow.events.length > 0 ? (
          hasShortage ? (
            <div className="flex items-start gap-3 bg-red-50/70 border border-red-200 rounded-xl px-4 py-3">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-red-800">
                  <span>Cash shortage detected</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(cashFlow.lowestBalance)}
                  </span>
                </div>
                <p className="text-xs text-red-700 mt-0.5 leading-relaxed">
                  Balance dips below $0 ({cashFlow.shortageEventCount}{' '}
                  {cashFlow.shortageEventCount === 1 ? 'transaction' : 'transactions'}), reaching{' '}
                  <span className="font-mono font-medium tabular-nums">
                    {formatCurrency(cashFlow.lowestBalance)}
                  </span>{' '}
                  on {cashFlow.lowestBalanceDate ? formatShortDate(cashFlow.lowestBalanceDate) : 'period start'}.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 bg-emerald-50/60 border border-emerald-200 rounded-xl px-4 py-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <span>All expenses covered</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Low {formatCurrency(cashFlow.lowestBalance)}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                  Your running balance stays at or above $0 between every paycheck. Ending balance:{' '}
                  <span className="font-mono font-medium tabular-nums">
                    {formatCurrency(cashFlow.endingBalance)}
                  </span>.
                </p>
              </div>
            </div>
          )
        ) : (
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
            Add income sources and bills to see your chronological cash-flow projection.
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-100">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span>{formatShortDate(cashFlow.startDate)}</span>
          <span aria-hidden="true">–</span>
          <span>{formatShortDate(cashFlow.endDate)}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{cashFlow.events.length} scheduled items</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              filter === 'all'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('income')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              filter === 'income'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Inflows
          </button>
          <button
            type="button"
            onClick={() => setFilter('shortages')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              filter === 'shortages'
                ? 'bg-red-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Shortages ({cashFlow.shortageEventCount})
          </button>
        </div>
      </div>

      {/* Chronological Ledger */}
      {cashFlow.events.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm font-medium text-slate-700">No scheduled cash-flow events yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Add an income source, expense, or asset transfer to trace your balance over time.
          </p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm font-medium text-slate-700">No matching events in this filter</p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="mt-2 text-xs font-medium text-slate-900 underline underline-offset-4"
          >
            Show all transactions
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {/* Starting balance anchor row */}
          {filter === 'all' && (
            <div className="grid grid-cols-12 items-center gap-2 py-3 text-xs bg-slate-50/70 px-2 rounded-t-lg">
              <div className="col-span-3 sm:col-span-2 font-mono text-slate-500">Start</div>
              <div className="col-span-5 sm:col-span-5 font-medium text-slate-700">
                Starting balance
              </div>
              <div className="col-span-4 sm:col-span-2 text-right font-mono text-slate-400 hidden sm:block">
                —
              </div>
              <div
                className={`col-span-4 sm:col-span-3 text-right font-mono font-semibold tabular-nums ${
                  startingBalance < 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatCurrency(startingBalance)}
              </div>
            </div>
          )}

          {/* Column header on sm+ */}
          <div className="hidden sm:grid grid-cols-12 gap-2 py-2.5 px-2 text-xs font-medium text-slate-400">
            <div className="col-span-2">Date</div>
            <div className="col-span-5">Description</div>
            <div className="col-span-2 text-right">Change</div>
            <div className="col-span-3 text-right">Running balance</div>
          </div>

          {filteredEvents.map((ev) => {
            const dt = parseISODate(ev.date);
            const dayLabel = formatOrdinalDay(dt.getDate());
            const dateText = formatShortDate(ev.date);

            return (
              <div
                key={ev.id}
                className={`grid grid-cols-12 items-center gap-2 py-3 px-2 transition-colors ${
                  ev.isNegativeBalance
                    ? 'bg-red-50/60 hover:bg-red-50'
                    : 'hover:bg-slate-50/80'
                }`}
              >
                {/* Date */}
                <div className="col-span-3 sm:col-span-2 min-w-0">
                  <div className="text-xs sm:text-sm font-medium text-slate-900 tabular-nums">
                    {dateText}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">{dayLabel}</div>
                </div>

                {/* Description */}
                <div className="col-span-5 sm:col-span-5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {ev.type === 'income' ? (
                      <ArrowUpRight className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    ) : ev.type === 'bonus' ? (
                      <Gift className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    ) : ev.type === 'yield' ? (
                      <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                    ) : ev.type === 'transfer' ? (
                      <ArrowRightLeft className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {ev.description}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 pl-5 truncate">{ev.subtitle}</div>
                </div>

                {/* Change + Running Balance */}
                <div className="col-span-4 sm:col-span-2 text-right font-mono text-xs sm:text-sm tabular-nums">
                  <span
                    className={
                      ev.amount >= 0
                        ? 'font-medium text-emerald-700'
                        : 'font-medium text-slate-700'
                    }
                  >
                    {formatCurrency(ev.amount, { signed: true })}
                  </span>
                  <div className="sm:hidden mt-0.5 text-xs font-semibold tabular-nums">
                    <span className={ev.isNegativeBalance ? 'text-red-600' : 'text-slate-900'}>
                      {formatCurrency(ev.runningBalance)}
                    </span>
                    {ev.isNegativeBalance && (
                      <span className="ml-1 text-[10px] font-sans font-semibold text-red-700">
                        Short
                      </span>
                    )}
                  </div>
                </div>

                <div className="hidden sm:flex col-span-3 items-center justify-end gap-2 font-mono text-sm font-semibold tabular-nums">
                  {ev.isNegativeBalance && (
                    <span className="text-[11px] font-sans font-semibold text-red-700">
                      Short
                    </span>
                  )}
                  <span className={ev.isNegativeBalance ? 'text-red-600' : 'text-slate-900'}>
                    {formatCurrency(ev.runningBalance)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
