import React from 'react';
import { AlertTriangle, Pencil, Plus, Power, Sparkles, Trash2 } from 'lucide-react';
import {
  AssetAccount,
  BalancePeriod,
  DerivedYieldEntry,
  IncomeSource,
} from '../types/finance';
import {
  DuplicateYieldMatch,
  formatCurrency,
  formatOrdinalDay,
  formatShortDate,
  getEffectiveTaxConfig,
  getIncomePaycheckBreakdown,
  getIncomePaycheckDeductionsTotal,
  getIncomePaycheckGross,
  getPeriodGrossIncomeAmount,
  getPeriodIncomeAmount,
  getPeriodTaxAmount,
  PERIOD_LABELS,
} from '../utils/financeMath';

interface IncomeViewProps {
  incomes: IncomeSource[];
  assets: AssetAccount[];
  derivedYields: DerivedYieldEntry[];
  duplicateYields: DuplicateYieldMatch[];
  selectedPeriod: BalancePeriod;
  totalPeriodGrossIncome: number;
  totalPeriodTaxes: number;
  totalPeriodPayrollDeductions: number;
  totalPeriodPaidOutYield: number;
  totalPeriodIncome: number;
  onAdd: () => void;
  onEdit: (income: IncomeSource) => void;
  onEditAsset: (asset: AssetAccount) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onMergeDuplicateYield: (incomeId: string) => void;
  onDismissDuplicateYield: (incomeId: string) => void;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function describeIncomeSchedule(inc: IncomeSource): string {
  const gross = getIncomePaycheckGross(inc);
  switch (inc.frequency) {
    case 'hourly': {
      const rate = formatCurrency(inc.hourlyRate ?? 0);
      const hrs = inc.hoursPerWeek ?? 0;
      const cad = inc.hourlyPayCadence ?? 'biweekly';
      return `Hourly (${rate}/hr × ${hrs} hrs/wk) · Paid ${cad}`;
    }
    case 'daily':
      return `Daily · ${inc.daysPerWeek ?? 5} days/week · ${formatCurrency(gross)}/day`;
    case 'weekly':
      return `Weekly · Every ${WEEKDAY_SHORT[inc.dayOfWeek ?? 5]} · ${formatCurrency(gross)}`;
    case 'biweekly':
      return `Biweekly · Every other ${WEEKDAY_SHORT[inc.dayOfWeek ?? 5]} · ${formatCurrency(
        gross
      )}`;
    case 'monthly':
      return `Monthly · ${formatOrdinalDay(inc.dayOfMonth ?? 1)} · ${formatCurrency(gross)}`;
    case 'custom': {
      if (inc.customMode === 'monthDays') {
        const days = (inc.customMonthDays ?? [1, 15]).map(formatOrdinalDay).join(' & ');
        return `Custom · ${days} of month · ${formatCurrency(gross)} each`;
      }
      return `Custom · Every ${inc.customIntervalDays ?? 30} days · ${formatCurrency(gross)}`;
    }
    default:
      return '';
  }
}

export const IncomeView: React.FC<IncomeViewProps> = ({
  incomes,
  assets,
  derivedYields,
  duplicateYields,
  selectedPeriod,
  totalPeriodGrossIncome,
  totalPeriodTaxes,
  totalPeriodPayrollDeductions,
  totalPeriodPaidOutYield,
  totalPeriodIncome,
  onAdd,
  onEdit,
  onEditAsset,
  onToggle,
  onDelete,
  onMergeDuplicateYield,
  onDismissDuplicateYield,
}) => {
  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();
  const assetById = new Map(assets.map((a) => [a.id, a]));

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Total net {periodUnit} income
          </div>
          <div className="mt-1 font-mono text-3xl sm:text-4xl font-semibold text-emerald-700 tabular-nums">
            {formatCurrency(totalPeriodIncome)}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 mt-1 tabular-nums">
            <span>
              {incomes.filter((i) => i.isActive).length} active of {incomes.length}{' '}
              {incomes.length === 1 ? 'source' : 'sources'}
            </span>
            {(totalPeriodTaxes > 0 || totalPeriodPayrollDeductions > 0) && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Gross {formatCurrency(totalPeriodGrossIncome)}
                  {totalPeriodTaxes > 0 ? ` − ${formatCurrency(totalPeriodTaxes)} taxes` : ''}
                  {totalPeriodPayrollDeductions > 0
                    ? ` − ${formatCurrency(totalPeriodPayrollDeductions)} payroll ded.`
                    : ''}
                </span>
              </>
            )}
            {totalPeriodPaidOutYield > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700">
                  +{formatCurrency(totalPeriodPaidOutYield)} paid-out yield
                </span>
              </>
            )}
          </div>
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

      {/* Duplicate Yield Check Prompt (asks before merging/pausing manual income) */}
      {duplicateYields.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-amber-950">
                Possible duplicate interest / yield income detected
              </h2>
              <p className="text-xs text-amber-900 leading-relaxed">
                Enabling yield on an Asset automatically generates a linked estimate. Review any
                manual entry below before merging so you are never double-counted.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {duplicateYields.map((match) => (
              <div
                key={`${match.income.id}-${match.asset.id}`}
                className="bg-white border border-amber-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">
                    {match.reason}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Manual: {formatCurrency(getPeriodIncomeAmount(match.income, selectedPeriod))}/
                    {selectedPeriod.replace('ly', '')} · Auto Yield ({match.asset.name}):{' '}
                    {formatCurrency(match.derivedYield.periodYieldAmount)}/
                    {selectedPeriod.replace('ly', '')} (
                    {match.derivedYield.payoutMode === 'paid_out'
                      ? 'paid out'
                      : 'stays in account'}
                    )
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onMergeDuplicateYield(match.income.id)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    Pause manual entry
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismissDuplicateYield(match.income.id)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    Keep both
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Income Sources List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {incomes.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">No income sources yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Add your primary paycheck (with 2025/2026 Federal, FICA, and State tax calculation),
              hourly shifts, side hustles, or freelance work.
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
              const periodNet = getPeriodIncomeAmount(inc, selectedPeriod);
              const periodGross = getPeriodGrossIncomeAmount(inc, selectedPeriod);
              const periodTax = getPeriodTaxAmount(inc, selectedPeriod);
              const breakdown = getIncomePaycheckBreakdown(inc);
              const paycheckDed = getIncomePaycheckDeductionsTotal(inc);
              const taxCfg = getEffectiveTaxConfig(inc);

              return (
                <div
                  key={inc.id}
                  className={`p-4 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                    inc.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900 truncate">
                        {inc.name}
                      </h3>
                      {!inc.isActive && (
                        <span className="text-xs font-medium text-slate-500">· Paused</span>
                      )}
                      {taxCfg?.enabled && (
                        <span className="text-xs text-slate-500">
                          · {taxCfg.taxYear} {taxCfg.stateCode || 'Fed only'} (
                          {breakdown.wasOverridden
                            ? 'Pay-stub override'
                            : breakdown.isEstimate
                            ? 'Estimate'
                            : 'Exact'}
                          )
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-slate-500">
                      {describeIncomeSchedule(inc)}
                      {(breakdown.taxes.total > 0 || paycheckDed > 0) && (
                        <>
                          {' · '}
                          <span className="font-mono tabular-nums text-slate-700">
                            Net {formatCurrency(breakdown.finalNetPay)}/paycheck
                          </span>
                        </>
                      )}
                    </p>

                    {breakdown.unsupportedReasons.length > 0 && (
                      <p className="text-xs text-amber-700 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{breakdown.unsupportedReasons[0]}</span>
                      </p>
                    )}

                    {/* Linked deductions & bonuses summary */}
                    {((inc.deductions?.length ?? 0) > 0 || (inc.bonuses?.length ?? 0) > 0) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                        {breakdown.payrollAssetCredits.map((c, idx) => {
                          const linked = assetById.get(c.assetId);
                          return (
                            <span key={`${c.assetId}-${idx}`}>
                              {c.name} → {linked ? linked.name : 'Asset'} ({formatCurrency(c.amount)}
                              /paycheck)
                            </span>
                          );
                        })}
                        {breakdown.employerMatchCredits.map((m, idx) => {
                          const linked = assetById.get(m.assetId);
                          return (
                            <span key={`m-${m.assetId}-${idx}`} className="text-emerald-700">
                              Match → {linked ? linked.name : 'Asset'} (+{formatCurrency(m.amount)}
                              /paycheck)
                            </span>
                          );
                        })}
                        {(inc.bonuses ?? [])
                          .filter((b) => b.isActive)
                          .map((b) => (
                            <span key={b.id}>
                              Bonus: {b.name} {formatCurrency(b.amount)} (
                              {b.kind === 'one_time'
                                ? `One-time ${formatShortDate(b.date)} · doesn't repeat`
                                : `Recurring ${b.recurringFrequency}`}
                              )
                            </span>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="font-mono text-base sm:text-lg font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(periodNet)}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {periodTax > 0
                          ? `net (${formatCurrency(periodGross)} − ${formatCurrency(periodTax)} tax)`
                          : `per ${selectedPeriod.replace('ly', '')}`}
                      </div>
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

      {/* Auto-Derived Yield Entries Linked to Assets */}
      {derivedYields.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                Linked Asset Yield Estimates (Auto-Generated)
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Updates automatically when Asset balance or yield changes
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {derivedYields.map((dy) => {
              const sourceAsset = assetById.get(dy.assetId);
              const isPaidOut = dy.payoutMode === 'paid_out';
              return (
                <div
                  key={dy.id}
                  className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {dy.assetName} — Estimated Yield
                      </h3>
                      <span className="text-xs text-slate-500">
                        · {dy.effectiveApyPercent}% APY ({dy.payoutFrequency})
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {isPaidOut
                        ? `Paid out to you · Included in ${periodUnit} income & cash flow`
                        : 'Stays in account · Projected growth only (excluded from take-home & cash flow)'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-left sm:text-right">
                      <div
                        className={`font-mono text-base font-semibold tabular-nums ${
                          isPaidOut ? 'text-emerald-700' : 'text-slate-700'
                        }`}
                      >
                        {formatCurrency(dy.periodYieldAmount)}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {formatCurrency(dy.annualYieldAmount)}/yr{' '}
                        {isPaidOut ? 'cash inflow' : 'projected'}
                      </div>
                    </div>

                    {sourceAsset && (
                      <button
                        type="button"
                        onClick={() => onEditAsset(sourceAsset)}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Edit Asset
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
