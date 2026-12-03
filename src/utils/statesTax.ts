import { ALL_STATE_CODES_SORTED, STATE_TAX_TABLES } from './taxTables';

export { ALL_STATE_CODES_SORTED as US_STATES, STATE_TAX_TABLES };

export function getStateRuleSet(code?: string, taxYear: 2025 | 2026 = 2026) {
  if (!code) return undefined;
  return STATE_TAX_TABLES[taxYear]?.[code] ?? STATE_TAX_TABLES[2026]?.[code];
}
