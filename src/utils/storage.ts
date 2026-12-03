import { createSampleFinanceState } from '../data/sampleData';
import { FinanceState, IncomeSource, SavingsGoal } from '../types/finance';

const STORAGE_KEY = 'clearflow_finance_state_v1';
const IDB_NAME = 'clearflow_db';
const IDB_STORE = 'state_store';
const IDB_KEY = 'primary_state';

function migrateFinanceState(raw: unknown): FinanceState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<FinanceState>;
  if (
    typeof obj.startingBalance !== 'number' ||
    !Array.isArray(obj.incomes) ||
    !Array.isArray(obj.expenses) ||
    !Array.isArray(obj.savingsGoals)
  ) {
    return null;
  }

  const incomes: IncomeSource[] = obj.incomes.map((inc) => ({
    ...inc,
    taxState: inc.taxState ?? '',
    taxPerPaycheck: typeof inc.taxPerPaycheck === 'number' ? inc.taxPerPaycheck : 0,
  }));

  const savingsGoals: SavingsGoal[] = obj.savingsGoals.map((goal) => {
    const legacy = goal as unknown as { contributionMode?: string; autoEnabled?: boolean };
    const autoEnabled =
      typeof legacy.autoEnabled === 'boolean'
        ? legacy.autoEnabled
        : legacy.contributionMode !== 'manual';

    return {
      ...goal,
      autoEnabled,
      transactions: Array.isArray(goal.transactions) ? goal.transactions : [],
    };
  });

  return {
    startingBalance: obj.startingBalance,
    selectedPeriod: obj.selectedPeriod ?? 'monthly',
    cashFlowHorizon: obj.cashFlowHorizon ?? 'this_month',
    incomes,
    expenses: obj.expenses,
    savingsGoals,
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
