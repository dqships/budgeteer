import React, { useMemo, useState } from 'react';
import { Minus, Pencil, Plus, Power, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  AssetAccount,
  AssetType,
  BalancePeriod,
  DebtAccount,
  IncomeSource,
  LiveAssetSnapshot,
  LiveDebtSnapshot,
} from '../types/finance';
import {
  calculateAssetYieldMetrics,
  formatCurrency,
  formatShortDate,
  getAnnualPaycheckCount,
  getAnnualPaycheckNetOnly,
  getAssetLinkedPayrollStats,
  getPeriodTakeHomeAssetTransferAmount,
  PERIOD_LABELS,
  roundCurrency,
  toISODate,
} from '../utils/financeMath';

interface AssetsViewProps {
  assets: AssetAccount[];
  debts: DebtAccount[];
  incomes: IncomeSource[];
  assetSnapshots: Record<string, LiveAssetSnapshot>;
  debtSnapshots: Record<string, LiveDebtSnapshot>;
  cashBalance: number;
  cashBalanceDate: string;
  selectedPeriod: BalancePeriod;
  totalTakeHomeAssetTransfers: number;
  totalPayrollAssetContributions: number;
  totalEmployerMatches: number;
  accessibleAssetsTotal: number;
  propertyAssetsTotal: number;
  retirementAssetsTotal: number;
  totalReinvestedYield: number;
  totalPaidOutYield: number;
  onAdd: () => void;
  onEdit: (asset: AssetAccount) => void;
  onUpdateAsset: (asset: AssetAccount) => void;
  onRecordAssetContribution: (params: {
    asset: AssetAccount;
    mode: 'deposit' | 'withdrawal';
    amount: number;
    date: string;
    note: string;
    syncWithCash: boolean;
  }) => void;
  onCorrectAssetBalance: (asset: AssetAccount, newBalance: number, date: string, note: string) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
}

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  savings: 'Savings',
  retirement: 'Retirement',
  investing: 'Investing',
  property: 'Property',
  other: 'Other',
};

function describeAssetTransfer(asset: AssetAccount): string {
  if (asset.type === 'property') {
    return 'Property valuation · Manual corrections';
  }
  if (!asset.autoContributionEnabled) {
    return 'Manual tracking · Auto take-home transfer OFF';
  }
  if (asset.contributionMethod === 'percentage') {
    return `Take-home transfer · ${asset.percentageValue}% of net paychecks`;
  }
  if (asset.fixedCadence === 'per_paycheck') {
    return `Take-home transfer · ${formatCurrency(asset.fixedAmount)} per paycheck`;
  }
  return `Take-home transfer · ${formatCurrency(asset.fixedAmount)} ${asset.fixedCadence}`;
}

export const AssetsView: React.FC<AssetsViewProps> = ({
  assets,
  debts,
  incomes,
  assetSnapshots,
  debtSnapshots,
  cashBalance,
  cashBalanceDate,
  selectedPeriod,
  totalTakeHomeAssetTransfers,
  totalPayrollAssetContributions,
  totalEmployerMatches,
  accessibleAssetsTotal,
  propertyAssetsTotal,
  retirementAssetsTotal,
  totalReinvestedYield,
  totalPaidOutYield,
  onAdd,
  onEdit,
  onUpdateAsset,
  onRecordAssetContribution,
  onCorrectAssetBalance,
  onToggle,
  onDelete,
}) => {
  const [typeFilter, setTypeFilter] = useState<'all' | AssetType>('all');
  const [activeAdjust, setActiveAdjust] = useState<{
    assetId: string;
    mode: 'deposit' | 'withdrawal' | 'correction';
  } | null>(null);
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustDate, setAdjustDate] = useState(toISODate(new Date()));
  const [adjustNote, setAdjustNote] = useState('');
  const [syncCashBalance, setSyncCashBalance] = useState(true);

  const todayIso = toISODate(new Date());
  const periodUnit = PERIOD_LABELS[selectedPeriod].toLowerCase();
  const totalAnnualPaycheckNet = useMemo(
    () => incomes.reduce((sum, inc) => sum + getAnnualPaycheckNetOnly(inc), 0),
    [incomes]
  );
  const annualPaychecks = useMemo(() => getAnnualPaycheckCount(incomes), [incomes]);
  const debtById = useMemo(() => new Map(debts.map((d) => [d.id, d])), [debts]);

  const filteredAssets = useMemo(() => {
    if (typeFilter === 'all') return assets;
    return assets.filter((a) => a.type === typeFilter);
  }, [assets, typeFilter]);

  const openAdjustDrawer = (
    asset: AssetAccount,
    mode: 'deposit' | 'withdrawal' | 'correction'
  ) => {
    if (activeAdjust?.assetId === asset.id && activeAdjust.mode === mode) {
      setActiveAdjust(null);
      return;
    }
    const liveBal = assetSnapshots[asset.id]?.liveBalance ?? asset.balance;
    setActiveAdjust({ assetId: asset.id, mode });
    setAdjustAmount(mode === 'correction' ? String(liveBal) : '');
    setAdjustDate(todayIso);
    setAdjustNote('');
    setSyncCashBalance(true);
  };

  const handleConfirmAdjustment = (asset: AssetAccount, e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAdjust) return;
    const rawAmt = roundCurrency(Math.max(0, Number(adjustAmount) || 0));
    const date = adjustDate && adjustDate <= todayIso ? adjustDate : todayIso;

    if (activeAdjust.mode === 'correction') {
      onCorrectAssetBalance(
        asset,
        rawAmt,
        date,
        adjustNote.trim() || `Balance set to ${formatCurrency(rawAmt)}`
      );
      setActiveAdjust(null);
      setAdjustAmount('');
      setAdjustNote('');
      return;
    }

    if (!(rawAmt > 0)) return;
    const liveBal = assetSnapshots[asset.id]?.liveBalance ?? asset.balance;
    const appliedAmount =
      activeAdjust.mode === 'deposit' ? rawAmt : Math.min(liveBal, rawAmt);
    if (appliedAmount <= 0) {
      setActiveAdjust(null);
      return;
    }

    onRecordAssetContribution({
      asset,
      mode: activeAdjust.mode,
      amount: appliedAmount,
      date,
      note: adjustNote.trim(),
      syncWithCash: syncCashBalance,
    });

    setActiveAdjust(null);
    setAdjustAmount('');
    setAdjustNote('');
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Strip: Accessible vs Property vs Retirement */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-8">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Accessible money (Cash, Savings, Investing)
              </div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(accessibleAssetsTotal)}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                Includes {formatCurrency(cashBalance)} Cash/Checking (as of{' '}
                {formatShortDate(cashBalanceDate)})
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Property assets (Homes, Vehicles)
              </div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-slate-900 tabular-nums">
                {formatCurrency(propertyAssetsTotal)}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">
                Retirement assets (401k, IRA, Roth)
              </div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-slate-700 tabular-nums">
                {formatCurrency(retirementAssetsTotal)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Asset</span>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
          <span>
            Take-home contributions ({periodUnit}):{' '}
            <strong className="font-mono text-slate-800">
              {formatCurrency(totalTakeHomeAssetTransfers)}
            </strong>
          </span>
          {totalPayrollAssetContributions > 0 && (
            <span>
              From paycheck ({periodUnit}):{' '}
              <strong className="font-mono text-slate-800">
                {formatCurrency(totalPayrollAssetContributions)}
              </strong>
            </span>
          )}
          {totalEmployerMatches > 0 && (
            <span>
              Employer match ({periodUnit}):{' '}
              <strong className="font-mono text-emerald-700">
                +{formatCurrency(totalEmployerMatches)}
              </strong>
            </span>
          )}
          {(totalReinvestedYield > 0 || totalPaidOutYield > 0) && (
            <span>
              Est. yield ({periodUnit}):{' '}
              <strong className="font-mono text-slate-800">
                {formatCurrency(totalReinvestedYield + totalPaidOutYield)}
              </strong>
              {totalReinvestedYield > 0 && totalPaidOutYield === 0
                ? ' (stays in accounts)'
                : totalPaidOutYield > 0
                ? ` (${formatCurrency(totalPaidOutYield)} paid out)`
                : ''}
            </span>
          )}
        </div>
      </section>

      {/* Assets List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {assets.length > 0 && (
          <div className="px-4 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-3 overflow-x-auto">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(
                [
                  ['all', `All (${assets.length})`],
                  ['savings', `Savings (${assets.filter((a) => a.type === 'savings').length})`],
                  [
                    'retirement',
                    `Retirement (${assets.filter((a) => a.type === 'retirement').length})`,
                  ],
                  ['investing', `Investing (${assets.filter((a) => a.type === 'investing').length})`],
                  ['property', `Property (${assets.filter((a) => a.type === 'property').length})`],
                  ['other', `Other (${assets.filter((a) => a.type === 'other').length})`],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTypeFilter(val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap min-h-[36px] ${
                    typeFilter === val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {assets.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-slate-900">No asset accounts yet</h2>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Add Savings, Retirement (401k/IRA), Investing, Property (home/car value), or Other
              accounts.
            </p>
            <button
              type="button"
              onClick={onAdd}
              className="mt-5 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add First Asset Account</span>
            </button>
          </div>
        ) : filteredAssets.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No {ASSET_TYPE_LABELS[typeFilter as AssetType]} accounts added yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredAssets.map((asset) => {
              const liveBal = assetSnapshots[asset.id]?.liveBalance ?? asset.balance;
              const periodTransfer = getPeriodTakeHomeAssetTransferAmount(
                asset,
                totalAnnualPaycheckNet,
                annualPaychecks,
                selectedPeriod
              );
              const linkedPayroll = getAssetLinkedPayrollStats(asset.id, incomes, selectedPeriod);
              const yieldMetrics = calculateAssetYieldMetrics(asset, selectedPeriod, liveBal);
              const linkedDebt = asset.linkedDebtId ? debtById.get(asset.linkedDebtId) : undefined;
              const linkedDebtBal = asset.linkedDebtId
                ? debtSnapshots[asset.linkedDebtId]?.liveBalance ?? linkedDebt?.balance ?? 0
                : 0;

              const hasTarget = typeof asset.targetAmount === 'number' && asset.targetAmount > 0;
              const pctComplete = hasTarget
                ? Math.min(100, Math.round((liveBal / (asset.targetAmount ?? 1)) * 100))
                : 0;

              const isAdjustingThis = activeAdjust?.assetId === asset.id;

              return (
                <div
                  key={asset.id}
                  className={`p-5 sm:px-6 transition-colors ${
                    asset.isActive ? 'bg-white' : 'bg-slate-50/70 opacity-65'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {asset.name}
                        </h3>
                        <span className="text-xs font-medium text-slate-500">
                          · {ASSET_TYPE_LABELS[asset.type]}
                        </span>
                        {!asset.isActive && (
                          <span className="text-xs font-medium text-slate-400">· Paused</span>
                        )}
                      </div>

                      <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                        {describeAssetTransfer(asset)}
                        {asset.balanceDate && (
                          <>
                            {' · '}
                            <span>Anchor {formatShortDate(asset.balanceDate)}</span>
                          </>
                        )}
                        {asset.targetDate && (
                          <>
                            {' · '}
                            <span>Goal {formatShortDate(asset.targetDate)}</span>
                          </>
                        )}
                      </p>

                      {(linkedDebt ||
                        linkedPayroll.periodEmployeePayroll > 0 ||
                        linkedPayroll.periodEmployerMatch > 0 ||
                        asset.yieldConfig?.enabled) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
                          {linkedDebt && (
                            <span>
                              Linked loan: <strong>{linkedDebt.name}</strong> (
                              <span className="text-red-600 font-mono">
                                {linkedDebtBal > 0 ? `-${formatCurrency(linkedDebtBal)}` : '$0'}
                              </span>
                              ) · Equity{' '}
                              <strong className="font-mono text-slate-900">
                                {formatCurrency(liveBal - linkedDebtBal)}
                              </strong>
                            </span>
                          )}
                          {linkedPayroll.periodEmployeePayroll > 0 && (
                            <span>
                              From paycheck ({linkedPayroll.linkedSourceNames.join(', ')}):{' '}
                              <strong className="font-mono text-slate-800">
                                +{formatCurrency(linkedPayroll.periodEmployeePayroll)}
                              </strong>
                              /{selectedPeriod.replace('ly', '')}
                            </span>
                          )}
                          {linkedPayroll.periodEmployerMatch > 0 && (
                            <span className="text-emerald-700">
                              Employer match:{' '}
                              <strong className="font-mono">
                                +{formatCurrency(linkedPayroll.periodEmployerMatch)}
                              </strong>
                              /{selectedPeriod.replace('ly', '')}
                            </span>
                          )}
                          {asset.yieldConfig?.enabled && yieldMetrics.annualYieldAmount > 0 && (
                            <span>
                              Est. yield ({yieldMetrics.effectiveApyPercent}% APY):{' '}
                              <strong className="font-mono text-slate-800">
                                {formatCurrency(yieldMetrics.annualYieldAmount)}/yr
                              </strong>{' '}
                              (
                              {asset.yieldConfig.payoutMode === 'paid_out'
                                ? 'paid out to cash flow'
                                : 'stays in account'}
                              )
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="font-mono text-lg sm:text-xl font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(liveBal)}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {asset.autoContributionEnabled
                            ? `+${formatCurrency(periodTransfer)}/${selectedPeriod.replace(
                                'ly',
                                ''
                              )} in Expenses`
                            : 'current value'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggle(asset.id)}
                          aria-label={
                            asset.isActive ? `Pause ${asset.name}` : `Activate ${asset.name}`
                          }
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                            asset.isActive
                              ? 'text-slate-700 hover:bg-slate-100'
                              : 'text-slate-400 hover:bg-slate-200'
                          }`}
                        >
                          <Power className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(asset)}
                          aria-label={`Edit ${asset.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(asset.id)}
                          aria-label={`Delete ${asset.name}`}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress + Controls */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {hasTarget ? (
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-mono tabular-nums text-slate-700 font-medium">
                            {formatCurrency(liveBal)} of{' '}
                            {formatCurrency(asset.targetAmount ?? 0)} target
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
                    ) : (
                      <div className="text-xs text-slate-400">
                        Projections never overwrite your recorded balance
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {asset.type !== 'property' && (
                        <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAsset({ ...asset, autoContributionEnabled: true })
                            }
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                              asset.autoContributionEnabled
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Auto ON
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateAsset({ ...asset, autoContributionEnabled: false })
                            }
                            className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors min-h-[36px] ${
                              !asset.autoContributionEnabled
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Auto OFF
                          </button>
                        </div>
                      )}

                      {asset.type !== 'property' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openAdjustDrawer(asset, 'deposit')}
                            className={`inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                              isAdjustingThis && activeAdjust?.mode === 'deposit'
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                            }`}
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openAdjustDrawer(asset, 'withdrawal')}
                            disabled={liveBal <= 0}
                            className={`inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                              isAdjustingThis && activeAdjust?.mode === 'withdrawal'
                                ? 'bg-red-600 text-white border-red-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => openAdjustDrawer(asset, 'correction')}
                        className={`inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                          isAdjustingThis && activeAdjust?.mode === 'correction'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Set Balance</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Deposit / Withdrawal / Correction Drawer */}
                  {isAdjustingThis && activeAdjust && (
                    <form
                      onSubmit={(e) => handleConfirmAdjustment(asset, e)}
                      className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {activeAdjust.mode === 'deposit'
                            ? `Record contribution to ${asset.name}`
                            : activeAdjust.mode === 'withdrawal'
                            ? `Record withdrawal from ${asset.name}`
                            : `Correct current balance for ${asset.name}`}
                        </span>
                        {activeAdjust.mode !== 'correction' && (
                          <div className="flex items-center gap-1.5">
                            {[50, 100, 200, 500].map((preset) => (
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
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {activeAdjust.mode === 'correction' ? 'New Balance ($)' : 'Amount ($)'}
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={activeAdjust.mode === 'correction' ? '0' : '0.01'}
                            required
                            autoFocus
                            value={adjustAmount}
                            onChange={(e) => setAdjustAmount(e.target.value)}
                            placeholder="200"
                            className="w-full min-h-[42px] px-3 py-2 font-mono text-sm tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Date
                          </label>
                          <input
                            type="date"
                            max={todayIso}
                            value={adjustDate}
                            onChange={(e) => setAdjustDate(e.target.value)}
                            className="w-full min-h-[42px] px-3 py-2 font-mono text-sm bg-white border border-slate-300 rounded-xl"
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
                              activeAdjust.mode === 'correction'
                                ? 'e.g. Monthly statement sync'
                                : activeAdjust.mode === 'deposit'
                                ? 'e.g. Transfer from checking'
                                : 'e.g. Emergency withdrawal'
                            }
                            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                        {activeAdjust.mode !== 'correction' ? (
                          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={syncCashBalance}
                              onChange={(e) => setSyncCashBalance(e.target.checked)}
                              className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <span>
                              {activeAdjust.mode === 'deposit'
                                ? 'Move from Cash/Checking (recorded in Expenses & History)'
                                : 'Return funds to Cash/Checking'}
                            </span>
                          </label>
                        ) : (
                          <span className="text-[11px] text-slate-500">
                            Records a balance correction in History without counting as cash flow.
                          </span>
                        )}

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
                              activeAdjust.mode === 'deposit'
                                ? 'bg-emerald-700 hover:bg-emerald-800'
                                : activeAdjust.mode === 'withdrawal'
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-slate-900 hover:bg-slate-800'
                            }`}
                          >
                            {activeAdjust.mode === 'deposit'
                              ? 'Confirm Add'
                              : activeAdjust.mode === 'withdrawal'
                              ? 'Confirm Remove'
                              : 'Save Balance'}
                          </button>
                        </div>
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
