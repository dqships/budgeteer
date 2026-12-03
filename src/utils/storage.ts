import { createSampleFinanceState } from '../data/sampleData';
import {
  AssetAccount,
  FinanceState,
  IncomeSource,
  PaycheckTaxConfig,
} from '../types/finance';

const STORAGE_KEY = 'clearflow_finance_state_v1';
const IDB_NAME = 'clearflow_db';
const IDB_STORE = 'state_store';
const IDB_KEY = 'primary_state';

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface LegacySavingsGoal {
  id: string;
  name: string;
  targetAmount?: number;
  currentSaved?: number;
  targetDate?: string;
  autoEnabled?: boolean;
  contributionMode?: string;
  contributionMethod?: 'percentage' | 'fixed';
  percentageValue?: number;
  fixedAmount?: number;
  fixedCadence?: 'per_paycheck' | 'weekly' | 'biweekly' | 'monthly';
  manualMonthlyAmount?: number;
  transferDayOfMonth?: number;
  transactions?: {
    id: string;
    date: string;
    type: 'deposit' | 'withdrawal';
    amount: number;
    note?: string;
  }[];
  isActive?: boolean;
}

export function migrateFinanceState(raw: unknown): FinanceState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<FinanceState> & { savingsGoals?: LegacySavingsGoal[] };
  if (
    typeof obj.startingBalance !== 'number' ||
    !Array.isArray(obj.incomes) ||
    !Array.isArray(obj.expenses)
  ) {
    return null;
  }

  // Migrate incomes cleanly (preserving any legacy manual taxPerPaycheck as an override if set!)
  const incomes: IncomeSource[] = obj.incomes.map((inc) => {
    let taxConfig: PaycheckTaxConfig | undefined = inc.taxConfig;
    if (!taxConfig && (inc.taxState || (inc.taxPerPaycheck && inc.taxPerPaycheck > 0))) {
      const legacyTax = Math.max(0, inc.taxPerPaycheck ?? 0);
      taxConfig = {
        enabled: legacyTax > 0 || Boolean(inc.taxState),
        taxYear: 2026,
        stateCode: inc.taxState ?? '',
        filingStatus: 'single',
        overrides:
          legacyTax > 0
            ? {
                // Preserve exact user-entered tax amount without silently altering their numbers
                federal: legacyTax,
                socialSecurity: 0,
                medicare: 0,
                state: 0,
                statePayroll: 0,
                local: 0,
              }
            : undefined,
      };
    }

    return {
      ...inc,
      taxConfig,
      deductions: Array.isArray(inc.deductions) ? inc.deductions : [],
      bonuses: Array.isArray(inc.bonuses) ? inc.bonuses : [],
    };
  });

  // Migrate legacy savingsGoals -> assets (keeping existing user data intact)
  let assets: AssetAccount[] = [];
  if (Array.isArray(obj.assets)) {
    assets = obj.assets.map((a) => ({
      ...a,
      type: a.type ?? 'savings',
      balance: typeof a.balance === 'number' ? a.balance : 0,
      balanceDate: a.balanceDate || todayIso(),
      autoContributionEnabled: Boolean(a.autoContributionEnabled),
      contributionMethod: a.contributionMethod ?? 'percentage',
      percentageValue: a.percentageValue ?? 0,
      fixedAmount: a.fixedAmount ?? 0,
      fixedCadence: a.fixedCadence ?? 'per_paycheck',
      transferDayOfMonth: a.transferDayOfMonth ?? 25,
      transactions: Array.isArray(a.transactions) ? a.transactions : [],
      isActive: a.isActive ?? true,
    }));
  } else if (Array.isArray(obj.savingsGoals)) {
    assets = obj.savingsGoals.map((goal) => {
      const wasAuto =
        typeof goal.autoEnabled === 'boolean'
          ? goal.autoEnabled
          : goal.contributionMode !== 'manual';
      const method = goal.contributionMethod ?? 'percentage';
      const pct = goal.percentageValue ?? 0;
      const fixedAmt =
        goal.contributionMode === 'manual' && typeof goal.manualMonthlyAmount === 'number'
          ? goal.manualMonthlyAmount
          : goal.fixedAmount ?? 0;

      return {
        id: goal.id,
        name: goal.name,
        type: 'savings',
        balance: typeof goal.currentSaved === 'number' ? goal.currentSaved : 0,
        balanceDate: todayIso(),
        targetAmount: goal.targetAmount,
        targetDate: goal.targetDate || '',
        autoContributionEnabled: wasAuto,
        contributionMethod: method,
        percentageValue: pct,
        fixedAmount: fixedAmt,
        fixedCadence: goal.fixedCadence ?? 'per_paycheck',
        transferDayOfMonth: goal.transferDayOfMonth ?? 25,
        transactions: Array.isArray(goal.transactions) ? goal.transactions : [],
        isActive: goal.isActive ?? true,
      };
    });
  }

  return {
    schemaVersion: 2,
    startingBalance: obj.startingBalance,
    selectedPeriod: obj.selectedPeriod ?? 'monthly',
    cashFlowHorizon: obj.cashFlowHorizon ?? 'this_month',
    incomes,
    expenses: obj.expenses,
    assets,
    dismissedDuplicateYieldIncomeIds: Array.isArray(obj.dismissedDuplicateYieldIncomeIds)
      ? obj.dismissedDuplicateYieldIncomeIds
      : [],
    updatedAt: obj.updatedAt ?? new Date().toISOString(),
  };
}

export function loadInitialStateSync(): FinanceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const migrated = migrateFinanceState(JSON.parse(raw));
      if (migrated) return migrated;
    }
  } catch {
    // ignore corrupted localStorage and fall back cleanly
  }
  return createSampleFinanceState();
}

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadFromIndexedDB(): Promise<FinanceState | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        resolve(migrateFinanceState(req.result));
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function persistFinanceState(state: FinanceState): Promise<void> {
  const payload: FinanceState = {
    ...state,
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore quota errors on localStorage
  }

  const db = await openDatabase();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
  } catch {
    // ignore IndexedDB write issues
  }
}

export function validateImportedState(jsonText: string): FinanceState | null {
  try {
    return migrateFinanceState(JSON.parse(jsonText));
  } catch {
    return null;
  }
}
