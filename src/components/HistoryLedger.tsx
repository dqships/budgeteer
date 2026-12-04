import React, { useMemo, useState } from 'react';
import { Check, Pencil, RotateCcw, SkipForward } from 'lucide-react';
import {
  HistoryEntry,
  HistoryEntryType,
} from '../types/finance';
import {
  addDays,
  formatCurrency,
  formatShortDate,
  parseISODate,
  roundCurrency,
  toISODate,
} from '../utils/financeMath';

interface HistoryLedgerProps {
  entries: HistoryEntry[];
  todayIso?: string;
  onConfirmEntry: (id: string) => void;
  onSkipEntry: (id: string) => void;
  onRestoreEntry: (id: string) => void;
  onEditEntry: (id: string, updates: { title: string; amount: number; date: string }) => void;
}

type TypeFilter = 'all' | HistoryEntryType;
type DateFilter = 'all' | 'this_month' | 'last_30' | 'custom';

const TYPE_FILTER_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All Types' },
  { value: 'paycheck', label: 'Paychecks' },
  { value: 'income', label: 'Other Income' },
  { value: 'expense', label: 'Expenses' },
  { value: 'contribution', label: 'Contributions' },
  { value: 'debt_payment', label: 'Debt Payments' },
  { value: 'new_debt', label: 'New Debts' },
  { value: 'balance_correction', label: 'Corrections' },
];

const TYPE_LABELS: Record<HistoryEntryType, string> = {
  paycheck: 'Paycheck',
  income: 'Other income',
  expense: 'Expense',
  contribution: 'Contribution',
  debt_payment: 'Debt payment',
  new_debt: 'New debt',
  balance_correction: 'Correction',
};

export const HistoryLedger: React.FC<HistoryLedgerProps> = ({
  entries,
  todayIso: todayProp,
  onConfirmEntry,
  onSkipEntry,
  onRestoreEntry,
  onEditEntry,
}) => {
  const todayIso = todayProp ?? toISODate(new Date());
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [customStart, setCustomStart] = useState(() =>
    toISODate(addDays(parseISODate(todayIso), -30))
  );
  const [customEnd, setCustomEnd] = useState(todayIso);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');

  // Enforce future cutoff (<= todayIso) and newest-first order
  const visibleEntries = useMemo(() => {
    const todayDate = parseISODate(todayIso);
    const monthStart = `${todayIso.slice(0, 7)}-01`;
    const last30Start = toISODate(addDays(todayDate, -29));

    return entries
      .filter((entry) => {
        if (entry.date > todayIso) return false;
        if (typeFilter !== 'all' && entry.type !== typeFilter) return false;
        if (dateFilter === 'this_month' && entry.date < monthStart) return false;
        if (dateFilter === 'last_30' && entry.date < last30Start) return false;
        if (dateFilter === 'custom') {
          const upper = customEnd && customEnd < todayIso ? customEnd : todayIso;
          if (customStart && entry.date < customStart) return false;
          if (entry.date > upper) return false;
        }
        return true;
      })
      .slice()
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date); // newest first
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [entries, todayIso, typeFilter, dateFilter, customStart, customEnd]);

  const startEditing = (entry: HistoryEntry) => {
    setEditingId(entry.id);
    setEditTitle(entry.title);
    setEditAmount(String(entry.amount));
    setEditDate(entry.date);
  };

  const handleSaveEdit = (e: React.FormEvent, entry: HistoryEntry) => {
    e.preventDefault();
    const trimmed = editTitle.trim() || entry.title;
    const amt = roundCurrency(Math.max(0, Number(editAmount) || 0));
    const clampedDate = editDate && editDate <= todayIso ? editDate : entry.date;
    onEditEntry(entry.id, { title: trimmed, amount: amt, date: clampedDate });
    setEditingId(null);
  };

  const renderSignedDisplay = (entry: HistoryEntry) => {
    if (entry.type === 'balance_correction') {
      return typeof entry.newBalance === 'number'
        ? formatCurrency(entry.newBalance)
        : formatCurrency(entry.amount);
    }
    if (entry.type === 'new_debt') {
      return `-${formatCurrency(entry.amount)}`;
    }
    if (entry.type === 'paycheck' || entry.type === 'income') {
      return `+${formatCurrency(entry.amount)}`;
    }
    if (entry.type === 'contribution') {
      return entry.isFromPaycheck ? formatCurrency(entry.amount) : `-${formatCurrency(entry.amount)}`;
    }
    return `-${formatCurrency(entry.amount)}`;
  };

  const amountColorClass = (entry: HistoryEntry) => {
    if (entry.status === 'skipped') return 'text-slate-400 line-through';
    if (entry.type === 'paycheck' || entry.type === 'income') return 'text-emerald-700';
    if (entry.type === 'new_debt' || entry.type === 'debt_payment') return 'text-red-600';
    if (entry.type === 'contribution') return 'text-slate-800';
    if (entry.type === 'balance_correction') return 'text-slate-700';
    return 'text-slate-900';
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      {/* Header + Filters */}
      <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 tracking-tight">History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Recorded activity through today ({formatShortDate(todayIso)}), newest first
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {visibleEntries.length} {visibleEntries.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {/* Date Range Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl"
            role="group"
            aria-label="Date range filter"
          >
            {(
              [
                ['all', 'All Up to Today'],
                ['this_month', 'This Month'],
                ['last_30', 'Last 30 Days'],
                ['custom', 'Custom'],
              ] as [DateFilter, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setDateFilter(val)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[34px] ${
                  dateFilter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter history by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            {TYPE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {dateFilter === 'custom' && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">From</label>
              <input
                type="date"
                max={todayIso}
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Through (max today)
              </label>
              <input
                type="date"
                max={todayIso}
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        )}
      </div>

      {/* Entries List */}
      {visibleEntries.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">No history entries match this filter</p>
          <p className="text-xs text-slate-500 mt-1">
            Future scheduled items remain hidden until their date arrives.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
          {visibleEntries.map((entry) => {
            const isEditing = editingId === entry.id;
            const isScheduled = entry.status === 'scheduled';
            const isSkipped = entry.status === 'skipped';

            return (
              <div
                key={entry.id}
                className={`px-5 sm:px-6 py-3.5 transition-colors ${
                  isSkipped ? 'bg-slate-50/70 opacity-65' : 'bg-white'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => handleSaveEdit(e, entry)}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        aria-label="Entry title"
                        className="min-h-[38px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg sm:col-span-1"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        aria-label="Entry amount"
                        className="min-h-[38px] px-2.5 py-1.5 font-mono text-xs tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="date"
                        max={todayIso}
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        aria-label="Entry date"
                        className="min-h-[38px] px-2.5 py-1.5 font-mono text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                      >
                        Save Occurrence
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-xs font-medium text-slate-400 tabular-nums shrink-0">
                          {formatShortDate(entry.date)}
                        </span>
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {entry.title}
                        </span>
                        <span className="text-xs text-slate-400">· {TYPE_LABELS[entry.type]}</span>
                        {entry.status === 'scheduled' && (
                          <span className="text-xs font-medium text-amber-700">· Scheduled</span>
                        )}
                        {entry.status === 'confirmed' && (
                          <span className="text-xs font-medium text-emerald-700">· Confirmed</span>
                        )}
                        {entry.status === 'edited' && (
                          <span className="text-xs font-medium text-slate-600">· Edited</span>
                        )}
                        {entry.status === 'skipped' && (
                          <span className="text-xs font-medium text-slate-400">· Skipped</span>
                        )}
                        {entry.isFromPaycheck && (
                          <span className="text-xs font-medium text-slate-600">
                            · From paycheck
                          </span>
                        )}
                        {entry.isEstimated && (
                          <span className="text-xs font-medium text-slate-500">· Estimated</span>
                        )}
                      </div>

                      {entry.subtitle && (
                        <p className="text-xs text-slate-500 mt-0.5 truncate">{entry.subtitle}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-left sm:text-right">
                        <div
                          className={`font-mono text-sm sm:text-base font-semibold tabular-nums ${amountColorClass(
                            entry
                          )}`}
                        >
                          {renderSignedDisplay(entry)}
                        </div>
                        {entry.type === 'contribution' && (entry.employerMatchAmount ?? 0) > 0 && (
                          <div className="text-[11px] text-emerald-700 font-mono tabular-nums">
                            +{formatCurrency(entry.employerMatchAmount ?? 0)} match
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {isScheduled && (
                          <button
                            type="button"
                            onClick={() => onConfirmEntry(entry.id)}
                            title="Confirm scheduled entry"
                            aria-label={`Confirm ${entry.title}`}
                            className="min-h-[34px] px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 rounded-lg inline-flex items-center gap-1 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Confirm</span>
                          </button>
                        )}
                        {!isSkipped && entry.type !== 'new_debt' && entry.type !== 'balance_correction' && (
                          <button
                            type="button"
                            onClick={() => startEditing(entry)}
                            title="Edit this occurrence"
                            aria-label={`Edit ${entry.title}`}
                            className="min-h-[34px] px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only">Edit</span>
                          </button>
                        )}
                        {!isSkipped && entry.type !== 'new_debt' && entry.type !== 'balance_correction' && (
                          <button
                            type="button"
                            onClick={() => onSkipEntry(entry.id)}
                            title="Skip this occurrence"
                            aria-label={`Skip ${entry.title}`}
                            className="min-h-[34px] px-2 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-600 rounded-lg inline-flex items-center gap-1 transition-colors"
                          >
                            <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                            <span className="sr-only sm:not-sr-only">Skip</span>
                          </button>
                        )}
                        {isSkipped && (
                          <button
                            type="button"
                            onClick={() => onRestoreEntry(entry.id)}
                            className="min-h-[34px] px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Restore</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
