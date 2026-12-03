import { createSampleFinanceState } from '../data/sampleData';
import { FinanceState } from '../types/finance';

const STORAGE_KEY = 'clearflow_finance_state_v1';
const IDB_NAME = 'clearflow_db';
const IDB_STORE = 'state_store';
const IDB_KEY = 'primary_state';

function isValidFinanceState(candidate: unknown): candidate is FinanceState {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Partial<FinanceState>;
  return (
    typeof obj.startingBalance === 'number' &&
    Array.isArray(obj.incomes) &&
    Array.isArray(obj.expenses) &&
    Array.isArray(obj.savingsGoals)
  );
}

export function loadInitialStateSync(): FinanceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidFinanceState(parsed)) {
        return parsed;
      }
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
        if (isValidFinanceState(req.result)) {
          resolve(req.result);
        } else {
          resolve(null);
        }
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
    const parsed = JSON.parse(jsonText);
    if (isValidFinanceState(parsed)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
