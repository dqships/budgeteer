# ClearFlow

ClearFlow is a client-side personal finance, Net Worth, Cash Flow, and Paycheck Calculator web app built with React, TypeScript, Vite, and Tailwind CSS. All financial records stay local in the browser (`localStorage` + `IndexedDB`) with JSON import/export backups.

---

## Core Features

### Overview (Net Worth & Period Cash Flow)
- **Net Worth (default view):** `Total Assets` (Cash/Checking + Accessible Assets + Property + Retirement) minus `Total Debts`, calculated as of today. Income and expenses are tracked for cash flow without being added directly into Net Worth.
- **Period Cash Flow (optional toggle):** `Income - Expenses` normalized across Weekly, Biweekly, Monthly, Quarterly, or Annual periods.
- **Cash / Checking Anchor:** Configurable starting/current balance and balance date. Entries dated strictly before the balance date never alter Cash/Checking; post-date income adds to it and expenses, loan payments, and take-home transfers subtract from it.
- **Immutable History Ledger:** Chronological newest-first feed of paychecks, bonuses/yield income, expenses, asset contributions, debt payments, newly added debts, and balance corrections. Future items remain hidden until their date, recurring occurrences materialize marked `Scheduled`, and recorded entries can be confirmed, edited, or skipped without template edits rewriting past history.

### Income & Paycheck Calculator
- Supports hourly, daily, weekly, biweekly, monthly, and custom pay schedules (e.g., semi-monthly 1st & 15th or day intervals).
- **2025 & 2026 Federal, FICA, State & Local Withholding:** Statutory brackets, standard deductions/exemptions, Social Security wage caps, Additional Medicare threshold, and state payroll programs (disability / paid family leave) across all 50 US states + DC.
- **Per-line & Net Pay Overrides:** Estimates are labeled as estimates; any tax line or final net pay can be overridden to match an actual pay stub.
- **Pre/Post-Tax Deductions & Employer Match:** Traditional/Roth retirement, health insurance, HSA, FSA, child support, garnishments, union dues, and custom deductions with per-jurisdiction pre-tax conformity, optional start/end dates, asset account linking by ID, and employer match tracking (credited to the linked asset only, never take-home pay).
- **Bonuses & Commissions:** One-time or recurring supplemental payments using IRS supplemental withholding rules; one-time payments never repeat in recurring period summaries.

### Expenses & Linked Obligations
- Tracks fixed and variable recurring expenses plus automatic **Savings & Investing** entries:
  - Contributions from take-home pay appear under **Savings & Investing**, reduce cash flow, and credit the linked asset without lowering Net Worth.
  - Payroll deductions linked to assets appear marked `From paycheck` and are never subtracted from take-home pay twice.
- **Housing (Rent vs. Mortgage) & Car Payment (Lease vs. Loan):** Rent and leases create no debt; mortgages and auto loans link to Debt accounts by ID, optionally track P&I vs. escrow/insurance/fees, stop scheduled payments automatically at `$0` payoff (supporting partial final payments), and optionally link a **Property** asset. Deleting a payment schedule never deletes the linked debt.
- **Credit Card Charges:** Expenses marked as paid with a credit card count as expenses and raise the linked card debt without immediately reducing Cash/Checking.

### Debts
- Tracks `Credit Card`, `Auto`, `Mortgage`, `Student`, `Personal`, `Medical`, and `Other` liabilities (displayed as negative balances).
- Supports manual balance corrections, direct loan/card payments (splitting principal vs. interest/escrow/fees), and credit card purchases.
- Automatically flags loan balances as **Estimated** when APR or mortgage payment breakdowns are omitted.

### Assets & Yield Projections
- Categories: `Savings`, `Retirement`, `Investing`, `Property`, and `Other`, with **Retirement** totals separated from **Accessible Money** and **Property**.
- Supports manual contributions/withdrawals (with optional Cash/Checking sync), manual balance corrections, and automated take-home percentage or fixed transfers.
- **Yield Tracking:** Distinguishes APY vs. APR with daily/monthly/quarterly/annual compounding. Defaults to `Stays in account` (projected growth excluded from cash flow) with an option for `Paid out to me` (included in Income and History, labeled estimated), plus duplicate manual yield detection.

---

## Tech Stack

- **UI & Build:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa`
- **Persistence:** `localStorage` + `IndexedDB` with automatic `v1/v2 -> v3` schema migration and JSON backup import/export
- **Testing:** Node built-in test runner via `tsx`

---

## Getting Started

### Install dependencies
```bash
npm install
```

### Run development server
Runs on port `3000`:
```bash
npm run dev
```

### Type-check & test
```bash
npm run lint
npx tsx --test src/utils/__tests__/financeMath.test.ts
```

### Production build & preview
```bash
npm run build
npm run preview
```

---

## Project Structure

```text
src/
├── App.tsx                       # App shell, navigation tabs, state persistence & ledger actions
├── components/
│   ├── OverviewView.tsx          # Net Worth / Cash Flow summary, Cash anchor & balance sheet
│   ├── HistoryLedger.tsx         # Filterable, immutable transaction history feed
│   ├── IncomeView.tsx            # Income sources, paycheck tax breakdown & duplicate yield alerts
│   ├── ExpensesView.tsx          # Operating bills, credit card charges & Savings & Investing
│   ├── DebtsView.tsx             # Debt accounts, card purchases, payments & balance corrections
│   ├── AssetsView.tsx            # Asset accounts, property equity, yields & manual adjustments
│   ├── ItemFormModal.tsx         # Create/edit forms for Income, Expenses, Debts & Assets
│   └── DataBackupModal.tsx       # JSON export/import, sample data loader & full reset
├── data/
│   └── sampleData.ts             # Sample financial profile & empty state factory
├── types/
│   └── finance.ts                # Core TypeScript data models (schema v3)
└── utils/
    ├── financeMath.ts            # Net Worth, Cash Flow, loan splits, yields & History sync
    ├── taxTables.ts              # 2025 & 2026 Federal, FICA, State & Local tax tables
    ├── taxEngine.ts              # Paycheck & bonus withholding calculations
    ├── statesTax.ts              # State & local selector metadata
    ├── storage.ts                # localStorage / IndexedDB persistence & v1/v2 -> v3 migration
    └── __tests__/
        └── financeMath.test.ts   # Unit tests for taxes, loans, credit cards, history & migration
```
