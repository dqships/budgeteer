import { FilingStatus, TaxYear } from '../types/finance';

export interface TaxBracket {
  upTo: number; // upper limit of taxable income in this bracket (Infinity for top bracket)
  rate: number; // decimal rate e.g. 0.12
}

export interface FederalYearTable {
  taxYear: TaxYear;
  source: string;
  standardDeduction: Record<FilingStatus, number>;
  brackets: Record<FilingStatus, TaxBracket[]>;
  socialSecurityRate: number;
  socialSecurityWageCap: number;
  medicareRate: number;
  additionalMedicareRate: number;
  additionalMedicareThreshold: Record<FilingStatus, number>;
  supplementalRateUnder1M: number;
  supplementalRateOver1M: number;
}

export interface StatePayrollProgram {
  name: string;
  employeeRate: number;
  wageCap: number | 'ss_cap' | null; // null = uncapped
  annualMaxDollars?: number; // e.g., NY DBL $31.20/yr ($0.60/wk) or NY PFL $411.91/yr
  source: string;
}

export interface LocalTaxOption {
  code: string;
  label: string;
  kind: 'brackets' | 'surcharge_on_state' | 'flat';
  taxBase?: 'fica_gross' | 'state_taxable';
  brackets?: Record<FilingStatus, TaxBracket[]>;
  surchargeRate?: number;
  flatRate?: number;
  source: string;
}

export interface StateRuleSet {
  code: string;
  name: string;
  supportStatus: 'supported' | 'no_tax' | 'unsupported';
  unsupportedReason?: string;
  source: string;
  standardDeduction?: Record<FilingStatus, number>;
  personalExemption?: Record<FilingStatus, number>;
  exemptionPhaseout?: {
    startAgi: Record<FilingStatus, number>;
    stepDollars: number;
    reductionPerStep: number;
  };
  tieredExemptionSteps?: {
    startAgi: Record<FilingStatus, number>;
    stepWidth: number;
    factors: number[]; // e.g. [0.5, 0.25, 0]
  };
  linearDeductionPhaseout?: {
    baseDeduction: Record<FilingStatus, number>;
    minDeduction?: Record<FilingStatus, number>;
    startAgi: Record<FilingStatus, number>;
    endAgi: Record<FilingStatus, number>;
    alsoPhasesExemption?: boolean;
  };
  exemptionCredit?: Record<FilingStatus, number>; // e.g. CA $153, DE $110, AR $29, NE $176
  taxpayerTaxCredit?: {
    rateOnFederalStdDed: number;
    phaseoutRate: number;
    phaseoutStart: Record<FilingStatus, number>;
  };
  brackets?: Record<FilingStatus, TaxBracket[]>;
  highIncomeBracketOverride?: {
    minTaxableIncome: number;
    brackets: Record<FilingStatus, TaxBracket[]>;
  };
  surcharge?: {
    threshold: number;
    rate: number;
    label: string;
  };
  surchargeByStatus?: {
    thresholds: Record<FilingStatus, number>;
    rate: number;
    label: string;
  };
  minTaxOverAgi?: {
    agiThreshold: number;
    rate: number;
  };
  // Special state conformity flags
  usesFederalStandardDeduction?: boolean;
  deductsFederalTax?: boolean; // e.g. Alabama 100% federal tax deduction
  nonConforming401kTaxable?: boolean; // e.g. PA
  nonConformingHsaTaxable?: boolean; // e.g. CA, NJ
  slidingStdDeduction?: {
    maxAmount: Record<FilingStatus, number>;
    phaseoutStart: Record<FilingStatus, number>;
    phaseoutRate: number;
  };
  payrollPrograms?: StatePayrollProgram[];
  localOptions?: LocalTaxOption[];
  supportsCustomLocalRate?: boolean;
  notes?: string[];
}

export const FEDERAL_TABLES: Record<TaxYear, FederalYearTable> = {
  2026: {
    taxYear: 2026,
    source: 'IRS Rev. Proc. 2025-32 / SSA 2026 Wage Base',
    standardDeduction: {
      single: 16100,
      married_jointly: 32200,
      married_separately: 16100,
      head_of_household: 24150,
    },
    brackets: {
      single: [
        { upTo: 12400, rate: 0.1 },
        { upTo: 50400, rate: 0.12 },
        { upTo: 105700, rate: 0.22 },
        { upTo: 201775, rate: 0.24 },
        { upTo: 256225, rate: 0.32 },
        { upTo: 640600, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
      married_jointly: [
        { upTo: 24800, rate: 0.1 },
        { upTo: 100800, rate: 0.12 },
        { upTo: 211400, rate: 0.22 },
        { upTo: 403550, rate: 0.24 },
        { upTo: 512450, rate: 0.32 },
        { upTo: 768700, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
      married_separately: [
        { upTo: 12400, rate: 0.1 },
        { upTo: 50400, rate: 0.12 },
        { upTo: 105700, rate: 0.22 },
        { upTo: 201775, rate: 0.24 },
        { upTo: 256225, rate: 0.32 },
        { upTo: 384350, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
      head_of_household: [
        { upTo: 17700, rate: 0.1 },
        { upTo: 67450, rate: 0.12 },
        { upTo: 105700, rate: 0.22 },
        { upTo: 201750, rate: 0.24 },
        { upTo: 256200, rate: 0.32 },
        { upTo: 640600, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
    },
    socialSecurityRate: 0.062,
    socialSecurityWageCap: 184500,
    medicareRate: 0.0145,
    additionalMedicareRate: 0.009,
    additionalMedicareThreshold: {
      single: 200000,
      married_jointly: 250000,
      married_separately: 125000,
      head_of_household: 200000,
    },
    supplementalRateUnder1M: 0.22,
    supplementalRateOver1M: 0.37,
  },
  2025: {
    taxYear: 2025,
    source: 'IRS 2025 Brackets & Standard Deduction (OBBBA) / SSA 2025 Wage Base',
    standardDeduction: {
      single: 15750,
      married_jointly: 31500,
      married_separately: 15750,
      head_of_household: 23625,
    },
    brackets: {
      single: [
        { upTo: 11925, rate: 0.1 },
        { upTo: 48475, rate: 0.12 },
        { upTo: 103350, rate: 0.22 },
        { upTo: 197300, rate: 0.24 },
        { upTo: 250525, rate: 0.32 },
        { upTo: 626350, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
      married_jointly: [
        { upTo: 23850, rate: 0.1 },
        { upTo: 96950, rate: 0.12 },
        { upTo: 206700, rate: 0.22 },
        { upTo: 394600, rate: 0.24 },
        { upTo: 501050, rate: 0.32 },
        { upTo: 751600, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
      married_separately: [
        { upTo: 11925, rate: 0.1 },
        { upTo: 48475, rate: 0.12 },
        { upTo: 103350, rate: 0.22 },
        { upTo: 197300, rate: 0.24 },
        { upTo: 250525, rate: 0.32 },
        { upTo: 375800, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
      head_of_household: [
        { upTo: 17000, rate: 0.1 },
        { upTo: 64850, rate: 0.12 },
        { upTo: 103350, rate: 0.22 },
        { upTo: 197300, rate: 0.24 },
        { upTo: 250500, rate: 0.32 },
        { upTo: 626350, rate: 0.35 },
        { upTo: Infinity, rate: 0.37 },
      ],
    },
    socialSecurityRate: 0.062,
    socialSecurityWageCap: 176100,
    medicareRate: 0.0145,
    additionalMedicareRate: 0.009,
    additionalMedicareThreshold: {
      single: 200000,
      married_jointly: 250000,
      married_separately: 125000,
      head_of_household: 200000,
    },
    supplementalRateUnder1M: 0.22,
    supplementalRateOver1M: 0.37,
  },
};

const flatBracket = (rate: number): Record<FilingStatus, TaxBracket[]> => ({
  single: [{ upTo: Infinity, rate }],
  married_jointly: [{ upTo: Infinity, rate }],
  married_separately: [{ upTo: Infinity, rate }],
  head_of_household: [{ upTo: Infinity, rate }],
});

const zeroAmounts: Record<FilingStatus, number> = {
  single: 0,
  married_jointly: 0,
  married_separately: 0,
  head_of_household: 0,
};

export const STATE_TAX_TABLES: Record<TaxYear, Record<string, StateRuleSet>> = {
  2026: {
    AK: { code: 'AK', name: 'Alaska', supportStatus: 'no_tax', source: 'Alaska DOR (No personal income tax)' },
    FL: { code: 'FL', name: 'Florida', supportStatus: 'no_tax', source: 'Florida DOR (No personal income tax)' },
    NV: { code: 'NV', name: 'Nevada', supportStatus: 'no_tax', source: 'Nevada Dept. of Taxation (No personal income tax)' },
    NH: { code: 'NH', name: 'New Hampshire', supportStatus: 'no_tax', source: 'NH DRA (Interest & Dividends tax repealed 2025+)' },
    SD: { code: 'SD', name: 'South Dakota', supportStatus: 'no_tax', source: 'SD DOR (No personal income tax)' },
    TN: { code: 'TN', name: 'Tennessee', supportStatus: 'no_tax', source: 'TN DOR (No personal income tax)' },
    TX: { code: 'TX', name: 'Texas', supportStatus: 'no_tax', source: 'Texas Comptroller (No personal income tax)' },
    WY: { code: 'WY', name: 'Wyoming', supportStatus: 'no_tax', source: 'WY DOR (No personal income tax)' },
    WA: {
      code: 'WA',
      name: 'Washington',
      supportStatus: 'no_tax',
      source: 'WA DOR (No wage income tax) & WA ESD 2026 PFML',
      payrollPrograms: [
        {
          name: 'WA Paid Family & Medical Leave (PFML)',
          employeeRate: 0.00807,
          wageCap: 'ss_cap',
          source: 'WA Employment Security Dept 2026 (71.43% of 1.13%)',
        },
      ],
      notes: ['Optional WA Cares long-term care (0.58%) can be enabled if not exempt.'],
    },

    // Flat-tax states (2026 verified rates & deductions/exemptions)
    AZ: {
      code: 'AZ',
      name: 'Arizona',
      supportStatus: 'supported',
      source: 'AZ DOR 2026 (2.5% flat rate, federal-conforming standard deduction)',
      usesFederalStandardDeduction: true,
      brackets: flatBracket(0.025),
    },
    CO: {
      code: 'CO',
      name: 'Colorado',
      supportStatus: 'supported',
      source: 'CO DOR 2026 (4.4% flat on federal taxable income) & CO FAMLI',
      usesFederalStandardDeduction: true,
      brackets: flatBracket(0.044),
      payrollPrograms: [
        {
          name: 'CO FAMLI Paid Leave',
          employeeRate: 0.0044,
          wageCap: 'ss_cap',
          source: 'CO Dept. of Labor & Employment 2026 (50% of 0.88%)',
        },
      ],
    },
    GA: {
      code: 'GA',
      name: 'Georgia',
      supportStatus: 'supported',
      source: 'GA DOR 2026 (5.19% flat, $15,000 / $30,000 standard deduction)',
      standardDeduction: {
        single: 15000,
        married_jointly: 30000,
        married_separately: 15000,
        head_of_household: 15000,
      },
      brackets: flatBracket(0.0519),
    },
    ID: {
      code: 'ID',
      name: 'Idaho',
      supportStatus: 'supported',
      source: 'ID State Tax Commission 2026 (5.3% flat, federal-conforming std deduction)',
      usesFederalStandardDeduction: true,
      brackets: flatBracket(0.053),
    },
    IL: {
      code: 'IL',
      name: 'Illinois',
      supportStatus: 'supported',
      source: 'IL DOR 2026 (4.95% flat, $2,925 personal exemption)',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 2925,
        married_jointly: 5850,
        married_separately: 2925,
        head_of_household: 2925,
      },
      brackets: flatBracket(0.0495),
    },
    IN: {
      code: 'IN',
      name: 'Indiana',
      supportStatus: 'supported',
      source: 'IN DOR 2026 (2.95% flat, $1,000 personal exemption)',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 1000,
        married_jointly: 2000,
        married_separately: 1000,
        head_of_household: 1000,
      },
      brackets: flatBracket(0.0295),
      supportsCustomLocalRate: true,
      notes: ['Indiana county income taxes vary by county; enter local rate if applicable.'],
    },
    IA: {
      code: 'IA',
      name: 'Iowa',
      supportStatus: 'supported',
      source: 'IA DOR 2026 (3.8% flat, federal-conforming standard deduction)',
      usesFederalStandardDeduction: true,
      brackets: flatBracket(0.038),
    },
    KY: {
      code: 'KY',
      name: 'Kentucky',
      supportStatus: 'supported',
      source: 'KY DOR 2026 (3.5% flat, $3,360 standard deduction)',
      standardDeduction: {
        single: 3360,
        married_jointly: 6720,
        married_separately: 3360,
        head_of_household: 3360,
      },
      brackets: flatBracket(0.035),
      supportsCustomLocalRate: true,
      notes: ['Kentucky city/county occupational taxes may apply locally.'],
    },
    LA: {
      code: 'LA',
      name: 'Louisiana',
      supportStatus: 'supported',
      source: 'LA DOR 2026 (3.0% flat, $12,500 / $25,000 standard deduction)',
      standardDeduction: {
        single: 12500,
        married_jointly: 25000,
        married_separately: 12500,
        head_of_household: 25000,
      },
      brackets: flatBracket(0.03),
    },
    MA: {
      code: 'MA',
      name: 'Massachusetts',
      supportStatus: 'supported',
      source: 'MA DOR 2026 (5.0% + 4% surtax >$1,107,750, personal exemptions) & MA PFML',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 4400,
        married_jointly: 8800,
        married_separately: 4400,
        head_of_household: 6800,
      },
      brackets: flatBracket(0.05),
      surcharge: {
        threshold: 1107750,
        rate: 0.04,
        label: 'MA Fair Share 4% surtax',
      },
      payrollPrograms: [
        {
          name: 'MA Paid Family & Medical Leave (PFML)',
          employeeRate: 0.0046,
          wageCap: 'ss_cap',
          source: 'MA Dept. of Family & Medical Leave 2026 (0.46% employee share)',
        },
      ],
    },
    MI: {
      code: 'MI',
      name: 'Michigan',
      supportStatus: 'supported',
      source: 'MI Dept. of Treasury 2026 (4.25% flat, $5,900 personal exemption)',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 5900,
        married_jointly: 11800,
        married_separately: 5900,
        head_of_household: 5900,
      },
      brackets: flatBracket(0.0425),
      supportsCustomLocalRate: true,
      notes: ['Some Michigan cities (e.g., Detroit) levy local city income taxes.'],
    },
    NC: {
      code: 'NC',
      name: 'North Carolina',
      supportStatus: 'supported',
      source: 'NC DOR 2026 (3.99% flat, $12,750 / $25,500 / $19,125 standard deduction)',
      standardDeduction: {
        single: 12750,
        married_jointly: 25500,
        married_separately: 12750,
        head_of_household: 19125,
      },
      brackets: flatBracket(0.0399),
    },
    OH: {
      code: 'OH',
      name: 'Ohio',
      supportStatus: 'supported',
      source: 'Ohio Dept. of Taxation 2026 (0% <= $26,050; 2.75% > $26,050)',
      standardDeduction: zeroAmounts,
      brackets: {
        single: [
          { upTo: 26050, rate: 0 },
          { upTo: Infinity, rate: 0.0275 },
        ],
        married_jointly: [
          { upTo: 26050, rate: 0 },
          { upTo: Infinity, rate: 0.0275 },
        ],
        married_separately: [
          { upTo: 26050, rate: 0 },
          { upTo: Infinity, rate: 0.0275 },
        ],
        head_of_household: [
          { upTo: 26050, rate: 0 },
          { upTo: Infinity, rate: 0.0275 },
        ],
      },
      supportsCustomLocalRate: true,
      notes: ['Ohio municipalities levy separate local income taxes (often 1%–2.5%). Enter local rate if applicable.'],
    },
    PA: {
      code: 'PA',
      name: 'Pennsylvania',
      supportStatus: 'supported',
      source: 'PA Dept. of Revenue 2026 (3.07% flat, no standard deduction; 401k taxable)',
      standardDeduction: zeroAmounts,
      nonConforming401kTaxable: true,
      brackets: flatBracket(0.0307),
      localOptions: [
        {
          code: 'PHILA_RES',
          label: 'Philadelphia Resident (3.735%)',
          kind: 'flat',
          flatRate: 0.03735,
          source: 'City of Philadelphia Wage Tax eff. July 1, 2026',
        },
        {
          code: 'PHILA_NONRES',
          label: 'Philadelphia Non-Resident (3.425%)',
          kind: 'flat',
          flatRate: 0.03425,
          source: 'City of Philadelphia Wage Tax eff. July 1, 2026',
        },
      ],
      supportsCustomLocalRate: true,
      notes: [
        'Pennsylvania does not exclude employee 401(k)/403(b) contributions from state taxable income.',
        'Most PA municipalities outside Philadelphia levy a 1%–2% Earned Income Tax (EIT); enter custom local rate if applicable.',
      ],
    },

    // Graduated states + DC (2026 verified brackets)
    CA: {
      code: 'CA',
      name: 'California',
      supportStatus: 'supported',
      source: 'CA FTB 2026 Schedule X/Y/Z & CA EDD 2026 SDI (1.3% uncapped)',
      standardDeduction: {
        single: 5900,
        married_jointly: 11800,
        married_separately: 5900,
        head_of_household: 11800,
      },
      exemptionCredit: {
        single: 153,
        married_jointly: 306,
        married_separately: 153,
        head_of_household: 153,
      },
      nonConformingHsaTaxable: true,
      brackets: {
        single: [
          { upTo: 11456, rate: 0.01 },
          { upTo: 27157, rate: 0.02 },
          { upTo: 42861, rate: 0.04 },
          { upTo: 59498, rate: 0.06 },
          { upTo: 75197, rate: 0.08 },
          { upTo: 384109, rate: 0.093 },
          { upTo: 460927, rate: 0.103 },
          { upTo: 768213, rate: 0.113 },
          { upTo: Infinity, rate: 0.123 },
        ],
        married_separately: [
          { upTo: 11456, rate: 0.01 },
          { upTo: 27157, rate: 0.02 },
          { upTo: 42861, rate: 0.04 },
          { upTo: 59498, rate: 0.06 },
          { upTo: 75197, rate: 0.08 },
          { upTo: 384109, rate: 0.093 },
          { upTo: 460927, rate: 0.103 },
          { upTo: 768213, rate: 0.113 },
          { upTo: Infinity, rate: 0.123 },
        ],
        married_jointly: [
          { upTo: 22912, rate: 0.01 },
          { upTo: 54314, rate: 0.02 },
          { upTo: 85722, rate: 0.04 },
          { upTo: 118996, rate: 0.06 },
          { upTo: 150394, rate: 0.08 },
          { upTo: 768218, rate: 0.093 },
          { upTo: 921854, rate: 0.103 },
          { upTo: 1536426, rate: 0.113 },
          { upTo: Infinity, rate: 0.123 },
        ],
        head_of_household: [
          { upTo: 22927, rate: 0.01 },
          { upTo: 54316, rate: 0.02 },
          { upTo: 70018, rate: 0.04 },
          { upTo: 86654, rate: 0.06 },
          { upTo: 102356, rate: 0.08 },
          { upTo: 522385, rate: 0.093 },
          { upTo: 626864, rate: 0.103 },
          { upTo: 1044771, rate: 0.113 },
          { upTo: Infinity, rate: 0.123 },
        ],
      },
      surcharge: {
        threshold: 1000000,
        rate: 0.01,
        label: 'CA Mental Health Services Tax (1% > $1M)',
      },
      payrollPrograms: [
        {
          name: 'CA SDI / PFL',
          employeeRate: 0.013,
          wageCap: null,
          source: 'CA EDD 2026 SDI Rate (1.3%, no wage cap)',
        },
      ],
      notes: ['California does not exclude HSA contributions from state taxable income.'],
    },
    NY: {
      code: 'NY',
      name: 'New York',
      supportStatus: 'supported',
      source: 'NYS DTF 2026 (Pub. NYS-50-T / IT-2104) & NY DBL/PFL 2026',
      standardDeduction: {
        single: 8000,
        married_jointly: 16050,
        married_separately: 8000,
        head_of_household: 11200,
      },
      brackets: {
        single: [
          { upTo: 8500, rate: 0.039 },
          { upTo: 11700, rate: 0.044 },
          { upTo: 13900, rate: 0.0515 },
          { upTo: 80650, rate: 0.054 },
          { upTo: 215400, rate: 0.059 },
          { upTo: 1077550, rate: 0.0685 },
          { upTo: 5000000, rate: 0.0965 },
          { upTo: 25000000, rate: 0.103 },
          { upTo: Infinity, rate: 0.109 },
        ],
        married_separately: [
          { upTo: 8500, rate: 0.039 },
          { upTo: 11700, rate: 0.044 },
          { upTo: 13900, rate: 0.0515 },
          { upTo: 80650, rate: 0.054 },
          { upTo: 215400, rate: 0.059 },
          { upTo: 1077550, rate: 0.0685 },
          { upTo: 5000000, rate: 0.0965 },
          { upTo: 25000000, rate: 0.103 },
          { upTo: Infinity, rate: 0.109 },
        ],
        married_jointly: [
          { upTo: 17150, rate: 0.039 },
          { upTo: 23600, rate: 0.044 },
          { upTo: 27900, rate: 0.0515 },
          { upTo: 161550, rate: 0.054 },
          { upTo: 323200, rate: 0.059 },
          { upTo: 2155350, rate: 0.0685 },
          { upTo: 5000000, rate: 0.0965 },
          { upTo: 25000000, rate: 0.103 },
          { upTo: Infinity, rate: 0.109 },
        ],
        head_of_household: [
          { upTo: 12800, rate: 0.039 },
          { upTo: 17650, rate: 0.044 },
          { upTo: 20900, rate: 0.0515 },
          { upTo: 107650, rate: 0.054 },
          { upTo: 269300, rate: 0.059 },
          { upTo: 1616450, rate: 0.0685 },
          { upTo: 5000000, rate: 0.0965 },
          { upTo: 25000000, rate: 0.103 },
          { upTo: Infinity, rate: 0.109 },
        ],
      },
      payrollPrograms: [
        {
          name: 'NY DBL Disability',
          employeeRate: 0.005,
          wageCap: null,
          annualMaxDollars: 31.2,
          source: 'NYS Workers Compensation Board (0.5% capped at $0.60/wk)',
        },
        {
          name: 'NY Paid Family Leave (PFL)',
          employeeRate: 0.00432,
          wageCap: 95349,
          annualMaxDollars: 411.91,
          source: 'NYS Dept. of Financial Services 2026 PFL Rate (0.432% up to $95,349)',
        },
      ],
      localOptions: [
        {
          code: 'NYC',
          label: 'New York City (NYC Resident)',
          kind: 'brackets',
          source: 'NYS DTF 2026 NYC Local Tax Brackets (3.078%–3.876%)',
          brackets: {
            single: [
              { upTo: 12000, rate: 0.03078 },
              { upTo: 25000, rate: 0.03762 },
              { upTo: 50000, rate: 0.03819 },
              { upTo: Infinity, rate: 0.03876 },
            ],
            married_separately: [
              { upTo: 12000, rate: 0.03078 },
              { upTo: 25000, rate: 0.03762 },
              { upTo: 50000, rate: 0.03819 },
              { upTo: Infinity, rate: 0.03876 },
            ],
            married_jointly: [
              { upTo: 21600, rate: 0.03078 },
              { upTo: 45000, rate: 0.03762 },
              { upTo: 90000, rate: 0.03819 },
              { upTo: Infinity, rate: 0.03876 },
            ],
            head_of_household: [
              { upTo: 14400, rate: 0.03078 },
              { upTo: 30000, rate: 0.03762 },
              { upTo: 60000, rate: 0.03819 },
              { upTo: Infinity, rate: 0.03876 },
            ],
          },
        },
        {
          code: 'YONKERS',
          label: 'Yonkers Resident (16.75% NYS surcharge)',
          kind: 'surcharge_on_state',
          surchargeRate: 0.1675,
          source: 'NYS DTF Yonkers Resident Income Tax Surcharge (16.75%)',
        },
      ],
    },
    NJ: {
      code: 'NJ',
      name: 'New Jersey',
      supportStatus: 'supported',
      source: 'NJ Division of Taxation 2026 & NJ Dept. of Labor 2026 TDI/FLI',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 1000,
        married_jointly: 2000,
        married_separately: 1000,
        head_of_household: 2000,
      },
      nonConformingHsaTaxable: true,
      brackets: {
        single: [
          { upTo: 20000, rate: 0.014 },
          { upTo: 35000, rate: 0.0175 },
          { upTo: 40000, rate: 0.035 },
          { upTo: 75000, rate: 0.05525 },
          { upTo: 500000, rate: 0.0637 },
          { upTo: 1000000, rate: 0.0897 },
          { upTo: Infinity, rate: 0.1075 },
        ],
        married_separately: [
          { upTo: 20000, rate: 0.014 },
          { upTo: 35000, rate: 0.0175 },
          { upTo: 40000, rate: 0.035 },
          { upTo: 75000, rate: 0.05525 },
          { upTo: 500000, rate: 0.0637 },
          { upTo: 1000000, rate: 0.0897 },
          { upTo: Infinity, rate: 0.1075 },
        ],
        married_jointly: [
          { upTo: 20000, rate: 0.014 },
          { upTo: 50000, rate: 0.0175 },
          { upTo: 70000, rate: 0.0245 },
          { upTo: 80000, rate: 0.035 },
          { upTo: 150000, rate: 0.05525 },
          { upTo: 500000, rate: 0.0637 },
          { upTo: 1000000, rate: 0.0897 },
          { upTo: Infinity, rate: 0.1075 },
        ],
        head_of_household: [
          { upTo: 20000, rate: 0.014 },
          { upTo: 50000, rate: 0.0175 },
          { upTo: 70000, rate: 0.0245 },
          { upTo: 80000, rate: 0.035 },
          { upTo: 150000, rate: 0.05525 },
          { upTo: 500000, rate: 0.0637 },
          { upTo: 1000000, rate: 0.0897 },
          { upTo: Infinity, rate: 0.1075 },
        ],
      },
      payrollPrograms: [
        {
          name: 'NJ TDI & FLI (Disability + Family Leave)',
          employeeRate: 0.0042,
          wageCap: 43300,
          source: 'NJ Dept. of Labor 2026 (0.19% TDI + 0.23% FLI up to $43,300)',
        },
      ],
      notes: ['New Jersey does not exclude HSA contributions from NJ gross income.'],
    },
    VA: {
      code: 'VA',
      name: 'Virginia',
      supportStatus: 'supported',
      source: 'Virginia Dept. of Taxation 2026 (2%–5.75%, $8,750 / $17,500 standard deduction)',
      standardDeduction: {
        single: 8750,
        married_jointly: 17500,
        married_separately: 8750,
        head_of_household: 8750,
      },
      personalExemption: {
        single: 930,
        married_jointly: 1860,
        married_separately: 930,
        head_of_household: 930,
      },
      brackets: {
        single: [
          { upTo: 3000, rate: 0.02 },
          { upTo: 5000, rate: 0.03 },
          { upTo: 17000, rate: 0.05 },
          { upTo: Infinity, rate: 0.0575 },
        ],
        married_jointly: [
          { upTo: 3000, rate: 0.02 },
          { upTo: 5000, rate: 0.03 },
          { upTo: 17000, rate: 0.05 },
          { upTo: Infinity, rate: 0.0575 },
        ],
        married_separately: [
          { upTo: 3000, rate: 0.02 },
          { upTo: 5000, rate: 0.03 },
          { upTo: 17000, rate: 0.05 },
          { upTo: Infinity, rate: 0.0575 },
        ],
        head_of_household: [
          { upTo: 3000, rate: 0.02 },
          { upTo: 5000, rate: 0.03 },
          { upTo: 17000, rate: 0.05 },
          { upTo: Infinity, rate: 0.0575 },
        ],
      },
    },
    OR: {
      code: 'OR',
      name: 'Oregon',
      supportStatus: 'supported',
      source: 'OR DOR 2026 (4.75%–9.9%, $2,910/$5,820/$4,685 std deduction) & Paid Leave Oregon',
      standardDeduction: {
        single: 2910,
        married_jointly: 5820,
        married_separately: 2910,
        head_of_household: 4685,
      },
      brackets: {
        single: [
          { upTo: 4550, rate: 0.0475 },
          { upTo: 11400, rate: 0.0675 },
          { upTo: 125000, rate: 0.0875 },
          { upTo: Infinity, rate: 0.099 },
        ],
        married_separately: [
          { upTo: 4550, rate: 0.0475 },
          { upTo: 11400, rate: 0.0675 },
          { upTo: 125000, rate: 0.0875 },
          { upTo: Infinity, rate: 0.099 },
        ],
        married_jointly: [
          { upTo: 9100, rate: 0.0475 },
          { upTo: 22800, rate: 0.0675 },
          { upTo: 250000, rate: 0.0875 },
          { upTo: Infinity, rate: 0.099 },
        ],
        head_of_household: [
          { upTo: 9100, rate: 0.0475 },
          { upTo: 22800, rate: 0.0675 },
          { upTo: 250000, rate: 0.0875 },
          { upTo: Infinity, rate: 0.099 },
        ],
      },
      payrollPrograms: [
        {
          name: 'Paid Leave Oregon',
          employeeRate: 0.006,
          wageCap: 'ss_cap',
          source: 'Oregon Employment Dept. 2026 (60% of 1.0%)',
        },
      ],
    },
    MN: {
      code: 'MN',
      name: 'Minnesota',
      supportStatus: 'supported',
      source: 'MN Dept. of Revenue 2026 (5.35%–9.85%, $15,300/$30,600/$23,000 std deduction)',
      standardDeduction: {
        single: 15300,
        married_jointly: 30600,
        married_separately: 15300,
        head_of_household: 23000,
      },
      brackets: {
        single: [
          { upTo: 33310, rate: 0.0535 },
          { upTo: 109430, rate: 0.068 },
          { upTo: 203150, rate: 0.0785 },
          { upTo: Infinity, rate: 0.0985 },
        ],
        married_separately: [
          { upTo: 24350, rate: 0.0535 },
          { upTo: 96740, rate: 0.068 },
          { upTo: 168965, rate: 0.0785 },
          { upTo: Infinity, rate: 0.0985 },
        ],
        married_jointly: [
          { upTo: 48700, rate: 0.0535 },
          { upTo: 193480, rate: 0.068 },
          { upTo: 337930, rate: 0.0785 },
          { upTo: Infinity, rate: 0.0985 },
        ],
        head_of_household: [
          { upTo: 41010, rate: 0.0535 },
          { upTo: 164800, rate: 0.068 },
          { upTo: 270060, rate: 0.0785 },
          { upTo: Infinity, rate: 0.0985 },
        ],
      },
    },
    CT: {
      code: 'CT',
      name: 'Connecticut',
      supportStatus: 'supported',
      source: 'CT DRS 2026 (2.0%–6.99% brackets, personal exemption) & CT Paid Leave',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 15000,
        married_jointly: 24000,
        married_separately: 12000,
        head_of_household: 19000,
      },
      exemptionPhaseout: {
        startAgi: {
          single: 30000,
          married_jointly: 48000,
          married_separately: 24000,
          head_of_household: 38000,
        },
        stepDollars: 1000,
        reductionPerStep: 1000,
      },
      brackets: {
        single: [
          { upTo: 10000, rate: 0.02 },
          { upTo: 50000, rate: 0.045 },
          { upTo: 100000, rate: 0.055 },
          { upTo: 200000, rate: 0.06 },
          { upTo: 250000, rate: 0.065 },
          { upTo: 500000, rate: 0.069 },
          { upTo: Infinity, rate: 0.0699 },
        ],
        married_separately: [
          { upTo: 10000, rate: 0.02 },
          { upTo: 50000, rate: 0.045 },
          { upTo: 100000, rate: 0.055 },
          { upTo: 200000, rate: 0.06 },
          { upTo: 250000, rate: 0.065 },
          { upTo: 500000, rate: 0.069 },
          { upTo: Infinity, rate: 0.0699 },
        ],
        married_jointly: [
          { upTo: 20000, rate: 0.02 },
          { upTo: 100000, rate: 0.045 },
          { upTo: 200000, rate: 0.055 },
          { upTo: 400000, rate: 0.06 },
          { upTo: 500000, rate: 0.065 },
          { upTo: 1000000, rate: 0.069 },
          { upTo: Infinity, rate: 0.0699 },
        ],
        head_of_household: [
          { upTo: 16000, rate: 0.02 },
          { upTo: 80000, rate: 0.045 },
          { upTo: 160000, rate: 0.055 },
          { upTo: 320000, rate: 0.06 },
          { upTo: 400000, rate: 0.065 },
          { upTo: 800000, rate: 0.069 },
          { upTo: Infinity, rate: 0.0699 },
        ],
      },
      payrollPrograms: [
        {
          name: 'CT Paid Leave',
          employeeRate: 0.005,
          wageCap: 'ss_cap',
          source: 'CT Paid Leave Authority 2026 (0.5%)',
        },
      ],
    },
    DC: {
      code: 'DC',
      name: 'District of Columbia',
      supportStatus: 'supported',
      source: 'DC OTR 2026 (4.0%–10.75%, federal-conforming standard deduction)',
      usesFederalStandardDeduction: true,
      brackets: {
        single: [
          { upTo: 10000, rate: 0.04 },
          { upTo: 40000, rate: 0.06 },
          { upTo: 60000, rate: 0.065 },
          { upTo: 250000, rate: 0.085 },
          { upTo: 500000, rate: 0.0925 },
          { upTo: 1000000, rate: 0.0975 },
          { upTo: Infinity, rate: 0.1075 },
        ],
        married_jointly: [
          { upTo: 10000, rate: 0.04 },
          { upTo: 40000, rate: 0.06 },
          { upTo: 60000, rate: 0.065 },
          { upTo: 250000, rate: 0.085 },
          { upTo: 500000, rate: 0.0925 },
          { upTo: 1000000, rate: 0.0975 },
          { upTo: Infinity, rate: 0.1075 },
        ],
        married_separately: [
          { upTo: 10000, rate: 0.04 },
          { upTo: 40000, rate: 0.06 },
          { upTo: 60000, rate: 0.065 },
          { upTo: 250000, rate: 0.085 },
          { upTo: 500000, rate: 0.0925 },
          { upTo: 1000000, rate: 0.0975 },
          { upTo: Infinity, rate: 0.1075 },
        ],
        head_of_household: [
          { upTo: 10000, rate: 0.04 },
          { upTo: 40000, rate: 0.06 },
          { upTo: 60000, rate: 0.065 },
          { upTo: 250000, rate: 0.085 },
          { upTo: 500000, rate: 0.0925 },
          { upTo: 1000000, rate: 0.0975 },
          { upTo: Infinity, rate: 0.1075 },
        ],
      },
    },
    WI: {
      code: 'WI',
      name: 'Wisconsin',
      supportStatus: 'supported',
      source: 'WI DOR 2026 (3.5%–7.65% brackets, sliding standard deduction)',
      slidingStdDeduction: {
        maxAmount: {
          single: 13960,
          married_jointly: 25840,
          married_separately: 12270,
          head_of_household: 18030,
        },
        phaseoutStart: {
          single: 19090,
          married_jointly: 27460,
          married_separately: 13040,
          head_of_household: 19090,
        },
        phaseoutRate: 0.12,
      },
      brackets: {
        single: [
          { upTo: 15110, rate: 0.035 },
          { upTo: 51950, rate: 0.044 },
          { upTo: 332720, rate: 0.053 },
          { upTo: Infinity, rate: 0.0765 },
        ],
        married_separately: [
          { upTo: 10075, rate: 0.035 },
          { upTo: 34630, rate: 0.044 },
          { upTo: 221815, rate: 0.053 },
          { upTo: Infinity, rate: 0.0765 },
        ],
        married_jointly: [
          { upTo: 20150, rate: 0.035 },
          { upTo: 69260, rate: 0.044 },
          { upTo: 443630, rate: 0.053 },
          { upTo: Infinity, rate: 0.0765 },
        ],
        head_of_household: [
          { upTo: 15110, rate: 0.035 },
          { upTo: 51950, rate: 0.044 },
          { upTo: 332720, rate: 0.053 },
          { upTo: Infinity, rate: 0.0765 },
        ],
      },
    },

    AL: {
      code: 'AL',
      name: 'Alabama',
      supportStatus: 'supported',
      source: 'AL DOR 2026 (2%–5% brackets, sliding std. deduction, 100% federal tax deduction)',
      deductsFederalTax: true,
      linearDeductionPhaseout: {
        baseDeduction: {
          single: 3000,
          married_jointly: 8500,
          married_separately: 4250,
          head_of_household: 5200,
        },
        minDeduction: {
          single: 2500,
          married_jointly: 5000,
          married_separately: 2500,
          head_of_household: 3000,
        },
        startAgi: {
          single: 26000,
          married_jointly: 26000,
          married_separately: 13000,
          head_of_household: 26000,
        },
        endAgi: {
          single: 35500,
          married_jointly: 35500,
          married_separately: 17750,
          head_of_household: 35500,
        },
      },
      personalExemption: {
        single: 1500,
        married_jointly: 3000,
        married_separately: 1500,
        head_of_household: 3000,
      },
      brackets: {
        single: [
          { upTo: 500, rate: 0.02 },
          { upTo: 3000, rate: 0.04 },
          { upTo: Infinity, rate: 0.05 },
        ],
        married_jointly: [
          { upTo: 1000, rate: 0.02 },
          { upTo: 6000, rate: 0.04 },
          { upTo: Infinity, rate: 0.05 },
        ],
        married_separately: [
          { upTo: 500, rate: 0.02 },
          { upTo: 3000, rate: 0.04 },
          { upTo: Infinity, rate: 0.05 },
        ],
        head_of_household: [
          { upTo: 500, rate: 0.02 },
          { upTo: 3000, rate: 0.04 },
          { upTo: Infinity, rate: 0.05 },
        ],
      },
      notes: ['Alabama allows deducting 100% of federal income tax withheld from AL taxable income.'],
    },
    AR: {
      code: 'AR',
      name: 'Arkansas',
      supportStatus: 'supported',
      source: 'AR DFA 2026 (0%–3.7% brackets, $2,470/$4,940 std. deduction, $29/$58 personal credit)',
      standardDeduction: {
        single: 2470,
        married_jointly: 4940,
        married_separately: 2470,
        head_of_household: 2470,
      },
      exemptionCredit: {
        single: 29,
        married_jointly: 58,
        married_separately: 29,
        head_of_household: 29,
      },
      brackets: {
        single: [
          { upTo: 5600, rate: 0 },
          { upTo: 11200, rate: 0.02 },
          { upTo: 16000, rate: 0.03 },
          { upTo: 26400, rate: 0.034 },
          { upTo: Infinity, rate: 0.037 },
        ],
        married_jointly: [
          { upTo: 5600, rate: 0 },
          { upTo: 11200, rate: 0.02 },
          { upTo: 16000, rate: 0.03 },
          { upTo: 26400, rate: 0.034 },
          { upTo: Infinity, rate: 0.037 },
        ],
        married_separately: [
          { upTo: 5600, rate: 0 },
          { upTo: 11200, rate: 0.02 },
          { upTo: 16000, rate: 0.03 },
          { upTo: 26400, rate: 0.034 },
          { upTo: Infinity, rate: 0.037 },
        ],
        head_of_household: [
          { upTo: 5600, rate: 0 },
          { upTo: 11200, rate: 0.02 },
          { upTo: 16000, rate: 0.03 },
          { upTo: 26400, rate: 0.034 },
          { upTo: Infinity, rate: 0.037 },
        ],
      },
      highIncomeBracketOverride: {
        minTaxableIncome: 94700,
        brackets: {
          single: [
            { upTo: 4700, rate: 0.02 },
            { upTo: Infinity, rate: 0.037 },
          ],
          married_jointly: [
            { upTo: 4700, rate: 0.02 },
            { upTo: Infinity, rate: 0.037 },
          ],
          married_separately: [
            { upTo: 4700, rate: 0.02 },
            { upTo: Infinity, rate: 0.037 },
          ],
          head_of_household: [
            { upTo: 4700, rate: 0.02 },
            { upTo: Infinity, rate: 0.037 },
          ],
        },
      },
    },
    DE: {
      code: 'DE',
      name: 'Delaware',
      supportStatus: 'supported',
      source: 'DE Division of Revenue 2026 (0%–6.6%, $3,250/$6,500 std. deduction, $110 credit)',
      standardDeduction: {
        single: 3250,
        married_jointly: 6500,
        married_separately: 3250,
        head_of_household: 3250,
      },
      exemptionCredit: {
        single: 110,
        married_jointly: 220,
        married_separately: 110,
        head_of_household: 110,
      },
      brackets: {
        single: [
          { upTo: 2000, rate: 0 },
          { upTo: 5000, rate: 0.022 },
          { upTo: 10000, rate: 0.039 },
          { upTo: 20000, rate: 0.048 },
          { upTo: 25000, rate: 0.052 },
          { upTo: 60000, rate: 0.0555 },
          { upTo: Infinity, rate: 0.066 },
        ],
        married_jointly: [
          { upTo: 2000, rate: 0 },
          { upTo: 5000, rate: 0.022 },
          { upTo: 10000, rate: 0.039 },
          { upTo: 20000, rate: 0.048 },
          { upTo: 25000, rate: 0.052 },
          { upTo: 60000, rate: 0.0555 },
          { upTo: Infinity, rate: 0.066 },
        ],
        married_separately: [
          { upTo: 2000, rate: 0 },
          { upTo: 5000, rate: 0.022 },
          { upTo: 10000, rate: 0.039 },
          { upTo: 20000, rate: 0.048 },
          { upTo: 25000, rate: 0.052 },
          { upTo: 60000, rate: 0.0555 },
          { upTo: Infinity, rate: 0.066 },
        ],
        head_of_household: [
          { upTo: 2000, rate: 0 },
          { upTo: 5000, rate: 0.022 },
          { upTo: 10000, rate: 0.039 },
          { upTo: 20000, rate: 0.048 },
          { upTo: 25000, rate: 0.052 },
          { upTo: 60000, rate: 0.0555 },
          { upTo: Infinity, rate: 0.066 },
        ],
      },
      supportsCustomLocalRate: true,
      notes: ['Wilmington wage tax (1.25%) can be added via Local Tax if applicable.'],
    },
    HI: {
      code: 'HI',
      name: 'Hawaii',
      supportStatus: 'supported',
      source: 'HI DOTAX 2026 (1.4%–11.0%, Act 46 increased standard deduction $8,000/$16,000)',
      standardDeduction: {
        single: 8000,
        married_jointly: 16000,
        married_separately: 8000,
        head_of_household: 12000,
      },
      personalExemption: {
        single: 1144,
        married_jointly: 2288,
        married_separately: 1144,
        head_of_household: 1144,
      },
      brackets: {
        single: [
          { upTo: 9600, rate: 0.014 },
          { upTo: 14400, rate: 0.032 },
          { upTo: 19200, rate: 0.055 },
          { upTo: 24000, rate: 0.064 },
          { upTo: 36000, rate: 0.068 },
          { upTo: 48000, rate: 0.072 },
          { upTo: 125000, rate: 0.076 },
          { upTo: 175000, rate: 0.079 },
          { upTo: 225000, rate: 0.0825 },
          { upTo: 275000, rate: 0.09 },
          { upTo: 325000, rate: 0.1 },
          { upTo: Infinity, rate: 0.11 },
        ],
        married_jointly: [
          { upTo: 19200, rate: 0.014 },
          { upTo: 28800, rate: 0.032 },
          { upTo: 38400, rate: 0.055 },
          { upTo: 48000, rate: 0.064 },
          { upTo: 72000, rate: 0.068 },
          { upTo: 96000, rate: 0.072 },
          { upTo: 250000, rate: 0.076 },
          { upTo: 350000, rate: 0.079 },
          { upTo: 450000, rate: 0.0825 },
          { upTo: 550000, rate: 0.09 },
          { upTo: 650000, rate: 0.1 },
          { upTo: Infinity, rate: 0.11 },
        ],
        married_separately: [
          { upTo: 9600, rate: 0.014 },
          { upTo: 14400, rate: 0.032 },
          { upTo: 19200, rate: 0.055 },
          { upTo: 24000, rate: 0.064 },
          { upTo: 36000, rate: 0.068 },
          { upTo: 48000, rate: 0.072 },
          { upTo: 125000, rate: 0.076 },
          { upTo: 175000, rate: 0.079 },
          { upTo: 225000, rate: 0.0825 },
          { upTo: 275000, rate: 0.09 },
          { upTo: 325000, rate: 0.1 },
          { upTo: Infinity, rate: 0.11 },
        ],
        head_of_household: [
          { upTo: 14400, rate: 0.014 },
          { upTo: 21600, rate: 0.032 },
          { upTo: 28800, rate: 0.055 },
          { upTo: 36000, rate: 0.064 },
          { upTo: 54000, rate: 0.068 },
          { upTo: 72000, rate: 0.072 },
          { upTo: 187500, rate: 0.076 },
          { upTo: 262500, rate: 0.079 },
          { upTo: 337500, rate: 0.0825 },
          { upTo: 412500, rate: 0.09 },
          { upTo: 487500, rate: 0.1 },
          { upTo: Infinity, rate: 0.11 },
        ],
      },
    },
    KS: {
      code: 'KS',
      name: 'Kansas',
      supportStatus: 'supported',
      source: 'KS DOR 2026 (5.20% / 5.58% brackets, $3,805/$8,640 std. ded., $9,160/$18,320 exemption)',
      standardDeduction: {
        single: 3805,
        married_jointly: 8640,
        married_separately: 4320,
        head_of_household: 6480,
      },
      personalExemption: {
        single: 9160,
        married_jointly: 18320,
        married_separately: 9160,
        head_of_household: 9160,
      },
      brackets: {
        single: [
          { upTo: 23000, rate: 0.052 },
          { upTo: Infinity, rate: 0.0558 },
        ],
        married_jointly: [
          { upTo: 46000, rate: 0.052 },
          { upTo: Infinity, rate: 0.0558 },
        ],
        married_separately: [
          { upTo: 23000, rate: 0.052 },
          { upTo: Infinity, rate: 0.0558 },
        ],
        head_of_household: [
          { upTo: 23000, rate: 0.052 },
          { upTo: Infinity, rate: 0.0558 },
        ],
      },
    },
    ME: {
      code: 'ME',
      name: 'Maine',
      supportStatus: 'supported',
      source: 'Maine Revenue Services 2026 (5.8%–7.15% + 2% surtax >$1M/$1.5M, std. ded. phaseout)',
      linearDeductionPhaseout: {
        baseDeduction: {
          single: 15700,
          married_jointly: 31400,
          married_separately: 15700,
          head_of_household: 23550,
        },
        startAgi: {
          single: 102250,
          married_jointly: 204550,
          married_separately: 102250,
          head_of_household: 153400,
        },
        endAgi: {
          single: 177250,
          married_jointly: 354550,
          married_separately: 177250,
          head_of_household: 265900,
        },
      },
      personalExemption: {
        single: 5300,
        married_jointly: 10600,
        married_separately: 5300,
        head_of_household: 5300,
      },
      brackets: {
        single: [
          { upTo: 27400, rate: 0.058 },
          { upTo: 64850, rate: 0.0675 },
          { upTo: Infinity, rate: 0.0715 },
        ],
        married_jointly: [
          { upTo: 54850, rate: 0.058 },
          { upTo: 129750, rate: 0.0675 },
          { upTo: Infinity, rate: 0.0715 },
        ],
        married_separately: [
          { upTo: 27400, rate: 0.058 },
          { upTo: 64850, rate: 0.0675 },
          { upTo: Infinity, rate: 0.0715 },
        ],
        head_of_household: [
          { upTo: 41100, rate: 0.058 },
          { upTo: 97300, rate: 0.0675 },
          { upTo: Infinity, rate: 0.0715 },
        ],
      },
      surchargeByStatus: {
        thresholds: {
          single: 1000000,
          married_jointly: 1500000,
          married_separately: 750000,
          head_of_household: 1500000,
        },
        rate: 0.02,
        label: '2% High-Income Surtax',
      },
    },
    MD: {
      code: 'MD',
      name: 'Maryland',
      supportStatus: 'supported',
      source: 'Comptroller of Maryland 2026 (2.0%–6.5% state brackets + county local tax)',
      standardDeduction: {
        single: 3400,
        married_jointly: 6800,
        married_separately: 3400,
        head_of_household: 6800,
      },
      personalExemption: {
        single: 3200,
        married_jointly: 6400,
        married_separately: 3200,
        head_of_household: 3200,
      },
      tieredExemptionSteps: {
        startAgi: {
          single: 100000,
          married_separately: 100000,
          married_jointly: 150000,
          head_of_household: 150000,
        },
        stepWidth: 25000,
        factors: [0.5, 0.25, 0],
      },
      brackets: {
        single: [
          { upTo: 1000, rate: 0.02 },
          { upTo: 2000, rate: 0.03 },
          { upTo: 3000, rate: 0.04 },
          { upTo: 100000, rate: 0.0475 },
          { upTo: 125000, rate: 0.05 },
          { upTo: 150000, rate: 0.0525 },
          { upTo: 250000, rate: 0.055 },
          { upTo: 500000, rate: 0.0575 },
          { upTo: 1000000, rate: 0.0625 },
          { upTo: Infinity, rate: 0.065 },
        ],
        married_separately: [
          { upTo: 1000, rate: 0.02 },
          { upTo: 2000, rate: 0.03 },
          { upTo: 3000, rate: 0.04 },
          { upTo: 100000, rate: 0.0475 },
          { upTo: 125000, rate: 0.05 },
          { upTo: 150000, rate: 0.0525 },
          { upTo: 250000, rate: 0.055 },
          { upTo: 500000, rate: 0.0575 },
          { upTo: 1000000, rate: 0.0625 },
          { upTo: Infinity, rate: 0.065 },
        ],
        married_jointly: [
          { upTo: 1000, rate: 0.02 },
          { upTo: 2000, rate: 0.03 },
          { upTo: 3000, rate: 0.04 },
          { upTo: 150000, rate: 0.0475 },
          { upTo: 175000, rate: 0.05 },
          { upTo: 225000, rate: 0.0525 },
          { upTo: 300000, rate: 0.055 },
          { upTo: 600000, rate: 0.0575 },
          { upTo: 1200000, rate: 0.0625 },
          { upTo: Infinity, rate: 0.065 },
        ],
        head_of_household: [
          { upTo: 1000, rate: 0.02 },
          { upTo: 2000, rate: 0.03 },
          { upTo: 3000, rate: 0.04 },
          { upTo: 150000, rate: 0.0475 },
          { upTo: 175000, rate: 0.05 },
          { upTo: 225000, rate: 0.0525 },
          { upTo: 300000, rate: 0.055 },
          { upTo: 600000, rate: 0.0575 },
          { upTo: 1200000, rate: 0.0625 },
          { upTo: Infinity, rate: 0.065 },
        ],
      },
      localOptions: [
        {
          code: 'MD_320',
          label: "Montgomery / PG / Howard / Balt. City & Co. / Allegany / Queen Anne's / St. Mary's / Calvert / Caroline / Somerset / Wicomico (3.20%)",
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.032,
          source: 'Comptroller of MD 2026 County Tax Rates (3.20%)',
        },
        {
          code: 'MD_ANNE_ARUNDEL',
          label: 'Anne Arundel County (Tiered 2.70%–3.20%)',
          kind: 'brackets',
          taxBase: 'state_taxable',
          brackets: {
            single: [
              { upTo: 50000, rate: 0.027 },
              { upTo: 400000, rate: 0.0294 },
              { upTo: Infinity, rate: 0.032 },
            ],
            married_separately: [
              { upTo: 50000, rate: 0.027 },
              { upTo: 400000, rate: 0.0294 },
              { upTo: Infinity, rate: 0.032 },
            ],
            married_jointly: [
              { upTo: 75000, rate: 0.027 },
              { upTo: 480000, rate: 0.0294 },
              { upTo: Infinity, rate: 0.032 },
            ],
            head_of_household: [
              { upTo: 75000, rate: 0.027 },
              { upTo: 480000, rate: 0.0294 },
              { upTo: Infinity, rate: 0.032 },
            ],
          },
          source: 'Comptroller of MD 2026 Anne Arundel Tiered Rates',
        },
        {
          code: 'MD_FREDERICK',
          label: 'Frederick County (Tiered 2.25%–3.20%)',
          kind: 'brackets',
          taxBase: 'state_taxable',
          brackets: {
            single: [
              { upTo: 25000, rate: 0.0225 },
              { upTo: 50000, rate: 0.0275 },
              { upTo: 150000, rate: 0.0296 },
              { upTo: Infinity, rate: 0.032 },
            ],
            married_separately: [
              { upTo: 25000, rate: 0.0225 },
              { upTo: 50000, rate: 0.0275 },
              { upTo: 150000, rate: 0.0296 },
              { upTo: Infinity, rate: 0.032 },
            ],
            married_jointly: [
              { upTo: 25000, rate: 0.0225 },
              { upTo: 50000, rate: 0.0275 },
              { upTo: 150000, rate: 0.0296 },
              { upTo: Infinity, rate: 0.032 },
            ],
            head_of_household: [
              { upTo: 25000, rate: 0.0225 },
              { upTo: 50000, rate: 0.0275 },
              { upTo: 150000, rate: 0.0296 },
              { upTo: Infinity, rate: 0.032 },
            ],
          },
          source: 'Comptroller of MD 2026 Frederick County Tiered Rates',
        },
        {
          code: 'MD_330',
          label: 'Dorchester / Kent County (3.30%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.033,
          source: 'Comptroller of MD 2026 County Tax Rates (3.30%)',
        },
        {
          code: 'MD_306',
          label: 'Harford County (3.06%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.0306,
          source: 'Comptroller of MD 2026 County Tax Rates (3.06%)',
        },
        {
          code: 'MD_303',
          label: 'Carroll / Charles County (3.03%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.0303,
          source: 'Comptroller of MD 2026 County Tax Rates (3.03%)',
        },
        {
          code: 'MD_295',
          label: 'Washington County (2.95%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.0295,
          source: 'Comptroller of MD 2026 County Tax Rates (2.95%)',
        },
        {
          code: 'MD_274',
          label: 'Cecil County (2.74%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.0274,
          source: 'Comptroller of MD 2026 County Tax Rates (2.74%)',
        },
        {
          code: 'MD_265',
          label: 'Garrett County (2.65%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.0265,
          source: 'Comptroller of MD 2026 County Tax Rates (2.65%)',
        },
        {
          code: 'MD_240',
          label: 'Talbot County (2.40%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.024,
          source: 'Comptroller of MD 2026 County Tax Rates (2.40%)',
        },
        {
          code: 'MD_225',
          label: 'Worcester County / Nonresident (2.25%)',
          kind: 'flat',
          taxBase: 'state_taxable',
          flatRate: 0.0225,
          source: 'Comptroller of MD 2026 County Tax Rates (2.25%)',
        },
      ],
      supportsCustomLocalRate: true,
      notes: ['Maryland requires selecting your county under Local Tax (2.25%–3.30% on MD taxable income).'],
    },
    MS: {
      code: 'MS',
      name: 'Mississippi',
      supportStatus: 'supported',
      source: 'MS DOR 2026 (0% first $10k, 4.0% over $10k; $2,300 std. ded., $6,000 exemption)',
      standardDeduction: {
        single: 2300,
        married_jointly: 4600,
        married_separately: 2300,
        head_of_household: 3400,
      },
      personalExemption: {
        single: 6000,
        married_jointly: 12000,
        married_separately: 6000,
        head_of_household: 8000,
      },
      brackets: {
        single: [
          { upTo: 10000, rate: 0 },
          { upTo: Infinity, rate: 0.04 },
        ],
        married_jointly: [
          { upTo: 10000, rate: 0 },
          { upTo: Infinity, rate: 0.04 },
        ],
        married_separately: [
          { upTo: 10000, rate: 0 },
          { upTo: Infinity, rate: 0.04 },
        ],
        head_of_household: [
          { upTo: 10000, rate: 0 },
          { upTo: Infinity, rate: 0.04 },
        ],
      },
    },
    MO: {
      code: 'MO',
      name: 'Missouri',
      supportStatus: 'supported',
      source: 'MO DOR 2026 (0%–4.7% brackets, uses Federal standard deduction)',
      usesFederalStandardDeduction: true,
      brackets: {
        single: [
          { upTo: 1313, rate: 0 },
          { upTo: 2626, rate: 0.02 },
          { upTo: 3939, rate: 0.025 },
          { upTo: 5252, rate: 0.03 },
          { upTo: 6565, rate: 0.035 },
          { upTo: 7878, rate: 0.04 },
          { upTo: 9191, rate: 0.045 },
          { upTo: Infinity, rate: 0.047 },
        ],
        married_jointly: [
          { upTo: 1313, rate: 0 },
          { upTo: 2626, rate: 0.02 },
          { upTo: 3939, rate: 0.025 },
          { upTo: 5252, rate: 0.03 },
          { upTo: 6565, rate: 0.035 },
          { upTo: 7878, rate: 0.04 },
          { upTo: 9191, rate: 0.045 },
          { upTo: Infinity, rate: 0.047 },
        ],
        married_separately: [
          { upTo: 1313, rate: 0 },
          { upTo: 2626, rate: 0.02 },
          { upTo: 3939, rate: 0.025 },
          { upTo: 5252, rate: 0.03 },
          { upTo: 6565, rate: 0.035 },
          { upTo: 7878, rate: 0.04 },
          { upTo: 9191, rate: 0.045 },
          { upTo: Infinity, rate: 0.047 },
        ],
        head_of_household: [
          { upTo: 1313, rate: 0 },
          { upTo: 2626, rate: 0.02 },
          { upTo: 3939, rate: 0.025 },
          { upTo: 5252, rate: 0.03 },
          { upTo: 6565, rate: 0.035 },
          { upTo: 7878, rate: 0.04 },
          { upTo: 9191, rate: 0.045 },
          { upTo: Infinity, rate: 0.047 },
        ],
      },
      localOptions: [
        {
          code: 'MO_KC_STL',
          label: 'Kansas City / St. Louis Earnings Tax (1.0%)',
          kind: 'flat',
          flatRate: 0.01,
          source: 'Kansas City / St. Louis 1% Earnings Tax',
        },
      ],
      supportsCustomLocalRate: true,
    },
    MT: {
      code: 'MT',
      name: 'Montana',
      supportStatus: 'supported',
      source: 'MT DOR 2026 (4.7% / 5.65% brackets, widened thresholds, Federal std. deduction)',
      usesFederalStandardDeduction: true,
      brackets: {
        single: [
          { upTo: 47500, rate: 0.047 },
          { upTo: Infinity, rate: 0.0565 },
        ],
        married_jointly: [
          { upTo: 95000, rate: 0.047 },
          { upTo: Infinity, rate: 0.0565 },
        ],
        married_separately: [
          { upTo: 47500, rate: 0.047 },
          { upTo: Infinity, rate: 0.0565 },
        ],
        head_of_household: [
          { upTo: 71250, rate: 0.047 },
          { upTo: Infinity, rate: 0.0565 },
        ],
      },
    },
    NE: {
      code: 'NE',
      name: 'Nebraska',
      supportStatus: 'supported',
      source: 'NE DOR 2026 (2.46%–4.55% top rate, $8,850/$17,700 std. ded., $176 credit)',
      standardDeduction: {
        single: 8850,
        married_jointly: 17700,
        married_separately: 8850,
        head_of_household: 12950,
      },
      exemptionCredit: {
        single: 176,
        married_jointly: 352,
        married_separately: 176,
        head_of_household: 176,
      },
      brackets: {
        single: [
          { upTo: 4130, rate: 0.0246 },
          { upTo: 24760, rate: 0.0351 },
          { upTo: Infinity, rate: 0.0455 },
        ],
        married_jointly: [
          { upTo: 8250, rate: 0.0246 },
          { upTo: 49530, rate: 0.0351 },
          { upTo: Infinity, rate: 0.0455 },
        ],
        married_separately: [
          { upTo: 4130, rate: 0.0246 },
          { upTo: 24760, rate: 0.0351 },
          { upTo: Infinity, rate: 0.0455 },
        ],
        head_of_household: [
          { upTo: 7700, rate: 0.0246 },
          { upTo: 39620, rate: 0.0351 },
          { upTo: Infinity, rate: 0.0455 },
        ],
      },
    },
    NM: {
      code: 'NM',
      name: 'New Mexico',
      supportStatus: 'supported',
      source: 'NM TRD 2026 (1.5%–5.9% brackets, uses Federal standard deduction)',
      usesFederalStandardDeduction: true,
      brackets: {
        single: [
          { upTo: 5500, rate: 0.015 },
          { upTo: 16500, rate: 0.032 },
          { upTo: 33500, rate: 0.043 },
          { upTo: 66500, rate: 0.047 },
          { upTo: 210000, rate: 0.049 },
          { upTo: Infinity, rate: 0.059 },
        ],
        married_separately: [
          { upTo: 5500, rate: 0.015 },
          { upTo: 16500, rate: 0.032 },
          { upTo: 33500, rate: 0.043 },
          { upTo: 66500, rate: 0.047 },
          { upTo: 210000, rate: 0.049 },
          { upTo: Infinity, rate: 0.059 },
        ],
        married_jointly: [
          { upTo: 8000, rate: 0.015 },
          { upTo: 25000, rate: 0.032 },
          { upTo: 50000, rate: 0.043 },
          { upTo: 100000, rate: 0.047 },
          { upTo: 315000, rate: 0.049 },
          { upTo: Infinity, rate: 0.059 },
        ],
        head_of_household: [
          { upTo: 8000, rate: 0.015 },
          { upTo: 25000, rate: 0.032 },
          { upTo: 50000, rate: 0.043 },
          { upTo: 100000, rate: 0.047 },
          { upTo: 315000, rate: 0.049 },
          { upTo: Infinity, rate: 0.059 },
        ],
      },
    },
    ND: {
      code: 'ND',
      name: 'North Dakota',
      supportStatus: 'supported',
      source: 'ND Office of State Tax Commissioner 2026 (0% / 1.95% / 2.50%, Federal std. ded.)',
      usesFederalStandardDeduction: true,
      brackets: {
        single: [
          { upTo: 48475, rate: 0 },
          { upTo: 244825, rate: 0.0195 },
          { upTo: Infinity, rate: 0.025 },
        ],
        married_jointly: [
          { upTo: 80975, rate: 0 },
          { upTo: 298075, rate: 0.0195 },
          { upTo: Infinity, rate: 0.025 },
        ],
        married_separately: [
          { upTo: 48475, rate: 0 },
          { upTo: 244825, rate: 0.0195 },
          { upTo: Infinity, rate: 0.025 },
        ],
        head_of_household: [
          { upTo: 64750, rate: 0 },
          { upTo: 244825, rate: 0.0195 },
          { upTo: Infinity, rate: 0.025 },
        ],
      },
    },
    OK: {
      code: 'OK',
      name: 'Oklahoma',
      supportStatus: 'supported',
      source: 'OK Tax Commission 2026 (HB 2764 0%–4.50% condensed brackets, $6,350 std. ded.)',
      standardDeduction: {
        single: 6350,
        married_jointly: 12700,
        married_separately: 6350,
        head_of_household: 9350,
      },
      personalExemption: {
        single: 1000,
        married_jointly: 2000,
        married_separately: 1000,
        head_of_household: 1000,
      },
      brackets: {
        single: [
          { upTo: 3750, rate: 0 },
          { upTo: 4900, rate: 0.025 },
          { upTo: 7200, rate: 0.035 },
          { upTo: Infinity, rate: 0.045 },
        ],
        married_separately: [
          { upTo: 3750, rate: 0 },
          { upTo: 4900, rate: 0.025 },
          { upTo: 7200, rate: 0.035 },
          { upTo: Infinity, rate: 0.045 },
        ],
        married_jointly: [
          { upTo: 7500, rate: 0 },
          { upTo: 9800, rate: 0.025 },
          { upTo: 14400, rate: 0.035 },
          { upTo: Infinity, rate: 0.045 },
        ],
        head_of_household: [
          { upTo: 7500, rate: 0 },
          { upTo: 9800, rate: 0.025 },
          { upTo: 14400, rate: 0.035 },
          { upTo: Infinity, rate: 0.045 },
        ],
      },
    },
    RI: {
      code: 'RI',
      name: 'Rhode Island',
      supportStatus: 'supported',
      source: 'RI Div. of Taxation 2026 (3.75%–5.99% + TDI/TCI 1.1% up to $100k)',
      linearDeductionPhaseout: {
        baseDeduction: {
          single: 11200,
          married_jointly: 22400,
          married_separately: 11200,
          head_of_household: 16800,
        },
        startAgi: {
          single: 261000,
          married_jointly: 261000,
          married_separately: 261000,
          head_of_household: 261000,
        },
        endAgi: {
          single: 290800,
          married_jointly: 290800,
          married_separately: 290800,
          head_of_household: 290800,
        },
        alsoPhasesExemption: true,
      },
      personalExemption: {
        single: 5250,
        married_jointly: 10500,
        married_separately: 5250,
        head_of_household: 5250,
      },
      brackets: {
        single: [
          { upTo: 82050, rate: 0.0375 },
          { upTo: 186450, rate: 0.0475 },
          { upTo: Infinity, rate: 0.0599 },
        ],
        married_jointly: [
          { upTo: 82050, rate: 0.0375 },
          { upTo: 186450, rate: 0.0475 },
          { upTo: Infinity, rate: 0.0599 },
        ],
        married_separately: [
          { upTo: 82050, rate: 0.0375 },
          { upTo: 186450, rate: 0.0475 },
          { upTo: Infinity, rate: 0.0599 },
        ],
        head_of_household: [
          { upTo: 82050, rate: 0.0375 },
          { upTo: 186450, rate: 0.0475 },
          { upTo: Infinity, rate: 0.0599 },
        ],
      },
      payrollPrograms: [
        {
          name: 'RI TDI / TCI',
          employeeRate: 0.011,
          wageCap: 100000,
          source: 'RI Dept. of Labor & Training 2026 (1.1% up to $100,000)',
        },
      ],
    },
    SC: {
      code: 'SC',
      name: 'South Carolina',
      supportStatus: 'supported',
      source: 'SC DOR 2026 (Act 110: 1.99% / 5.21% brackets + SCIAD income-adjusted deduction)',
      linearDeductionPhaseout: {
        baseDeduction: {
          single: 15000,
          married_jointly: 30000,
          married_separately: 15000,
          head_of_household: 22500,
        },
        startAgi: {
          single: 40000,
          married_jointly: 80000,
          married_separately: 40000,
          head_of_household: 60000,
        },
        endAgi: {
          single: 95000,
          married_jointly: 190000,
          married_separately: 95000,
          head_of_household: 142500,
        },
      },
      brackets: {
        single: [
          { upTo: 30000, rate: 0.0199 },
          { upTo: Infinity, rate: 0.0521 },
        ],
        married_jointly: [
          { upTo: 30000, rate: 0.0199 },
          { upTo: Infinity, rate: 0.0521 },
        ],
        married_separately: [
          { upTo: 30000, rate: 0.0199 },
          { upTo: Infinity, rate: 0.0521 },
        ],
        head_of_household: [
          { upTo: 30000, rate: 0.0199 },
          { upTo: Infinity, rate: 0.0521 },
        ],
      },
    },
    UT: {
      code: 'UT',
      name: 'Utah',
      supportStatus: 'supported',
      source: 'Utah State Tax Commission 2026 (4.45% flat rate offset by 6% Taxpayer Tax Credit)',
      standardDeduction: zeroAmounts,
      brackets: flatBracket(0.0445),
      taxpayerTaxCredit: {
        rateOnFederalStdDed: 0.06,
        phaseoutRate: 0.013,
        phaseoutStart: {
          single: 18696,
          married_jointly: 37392,
          married_separately: 18696,
          head_of_household: 28045,
        },
      },
    },
    VT: {
      code: 'VT',
      name: 'Vermont',
      supportStatus: 'supported',
      source: 'VT Dept. of Taxes 2026 (3.35%–8.75%, $7,850/$15,700 std. ded., $5,400 exemption)',
      standardDeduction: {
        single: 7850,
        married_jointly: 15700,
        married_separately: 7850,
        head_of_household: 11450,
      },
      personalExemption: {
        single: 5400,
        married_jointly: 10800,
        married_separately: 5400,
        head_of_household: 5400,
      },
      minTaxOverAgi: {
        agiThreshold: 150000,
        rate: 0.03,
      },
      brackets: {
        single: [
          { upTo: 50750, rate: 0.0335 },
          { upTo: 122850, rate: 0.066 },
          { upTo: 256300, rate: 0.076 },
          { upTo: Infinity, rate: 0.0875 },
        ],
        married_jointly: [
          { upTo: 84700, rate: 0.0335 },
          { upTo: 204750, rate: 0.066 },
          { upTo: 312050, rate: 0.076 },
          { upTo: Infinity, rate: 0.0875 },
        ],
        married_separately: [
          { upTo: 42350, rate: 0.0335 },
          { upTo: 102375, rate: 0.066 },
          { upTo: 156025, rate: 0.076 },
          { upTo: Infinity, rate: 0.0875 },
        ],
        head_of_household: [
          { upTo: 68000, rate: 0.0335 },
          { upTo: 175600, rate: 0.066 },
          { upTo: 284300, rate: 0.076 },
          { upTo: Infinity, rate: 0.0875 },
        ],
      },
    },
    WV: {
      code: 'WV',
      name: 'West Virginia',
      supportStatus: 'supported',
      source: 'WV Tax Division 2026 (2.11%–4.58% brackets, $2,000 personal exemption)',
      standardDeduction: zeroAmounts,
      personalExemption: {
        single: 2000,
        married_jointly: 4000,
        married_separately: 2000,
        head_of_household: 2000,
      },
      brackets: {
        single: [
          { upTo: 10000, rate: 0.0211 },
          { upTo: 25000, rate: 0.0281 },
          { upTo: 40000, rate: 0.0316 },
          { upTo: 60000, rate: 0.0422 },
          { upTo: Infinity, rate: 0.0458 },
        ],
        married_jointly: [
          { upTo: 10000, rate: 0.0211 },
          { upTo: 25000, rate: 0.0281 },
          { upTo: 40000, rate: 0.0316 },
          { upTo: 60000, rate: 0.0422 },
          { upTo: Infinity, rate: 0.0458 },
        ],
        married_separately: [
          { upTo: 5000, rate: 0.0211 },
          { upTo: 12500, rate: 0.0281 },
          { upTo: 20000, rate: 0.0316 },
          { upTo: 30000, rate: 0.0422 },
          { upTo: Infinity, rate: 0.0458 },
        ],
        head_of_household: [
          { upTo: 10000, rate: 0.0211 },
          { upTo: 25000, rate: 0.0281 },
          { upTo: 40000, rate: 0.0316 },
          { upTo: 60000, rate: 0.0422 },
          { upTo: Infinity, rate: 0.0458 },
        ],
      },
    },
  },
  2025: {} as Record<string, StateRuleSet>,
};

// Populate 2025 state tables cleanly from 2026 baseline + verified 2025 statutory differences
STATE_TAX_TABLES[2025] = {
  ...STATE_TAX_TABLES[2026],
  GA: {
    ...STATE_TAX_TABLES[2026].GA,
    source: 'GA DOR 2025 (5.39% flat, $12,000 / $24,000 standard deduction)',
    standardDeduction: {
      single: 12000,
      married_jointly: 24000,
      married_separately: 12000,
      head_of_household: 12000,
    },
    brackets: flatBracket(0.0539),
  },
  IL: {
    ...STATE_TAX_TABLES[2026].IL,
    source: 'IL DOR 2025 (4.95% flat, $2,850 personal exemption)',
    personalExemption: {
      single: 2850,
      married_jointly: 5700,
      married_separately: 2850,
      head_of_household: 2850,
    },
  },
  IN: {
    ...STATE_TAX_TABLES[2026].IN,
    source: 'IN DOR 2025 (3.00% flat, $1,000 personal exemption)',
    brackets: flatBracket(0.03),
  },
  KY: {
    ...STATE_TAX_TABLES[2026].KY,
    source: 'KY DOR 2025 (4.0% flat, $3,270 standard deduction)',
    standardDeduction: {
      single: 3270,
      married_jointly: 6540,
      married_separately: 3270,
      head_of_household: 3270,
    },
    brackets: flatBracket(0.04),
  },
  NC: {
    ...STATE_TAX_TABLES[2026].NC,
    source: 'NC DOR 2025 (4.25% flat, $12,750 / $25,500 / $19,125 standard deduction)',
    brackets: flatBracket(0.0425),
  },
  MI: {
    ...STATE_TAX_TABLES[2026].MI,
    source: 'MI Dept. of Treasury 2025 (4.25% flat, $5,800 personal exemption)',
    personalExemption: {
      single: 5800,
      married_jointly: 11600,
      married_separately: 5800,
      head_of_household: 5800,
    },
  },
  VA: {
    ...STATE_TAX_TABLES[2026].VA,
    source: 'Virginia Dept. of Taxation 2025 (2%–5.75%, $8,500 / $17,000 standard deduction)',
    standardDeduction: {
      single: 8500,
      married_jointly: 17000,
      married_separately: 8500,
      head_of_household: 8500,
    },
  },
  CA: {
    ...STATE_TAX_TABLES[2026].CA,
    source: 'CA FTB 2025 & CA EDD 2025 SDI (1.2% uncapped)',
    standardDeduction: {
      single: 5706,
      married_jointly: 11412,
      married_separately: 5706,
      head_of_household: 11412,
    },
    payrollPrograms: [
      {
        name: 'CA SDI / PFL',
        employeeRate: 0.012,
        wageCap: null,
        source: 'CA EDD 2025 SDI Rate (1.2%, no wage cap)',
      },
    ],
  },
  NY: {
    ...STATE_TAX_TABLES[2026].NY,
    source: 'NYS DTF 2025 (4.0%–10.9%) & NY DBL/PFL 2025',
    brackets: {
      ...STATE_TAX_TABLES[2026].NY.brackets!,
      single: [
        { upTo: 8500, rate: 0.04 },
        { upTo: 11700, rate: 0.045 },
        { upTo: 13900, rate: 0.0525 },
        { upTo: 80650, rate: 0.055 },
        { upTo: 215400, rate: 0.06 },
        { upTo: 1077550, rate: 0.0685 },
        { upTo: 5000000, rate: 0.0965 },
        { upTo: 25000000, rate: 0.103 },
        { upTo: Infinity, rate: 0.109 },
      ],
    },
    payrollPrograms: [
      {
        name: 'NY DBL Disability',
        employeeRate: 0.005,
        wageCap: null,
        annualMaxDollars: 31.2,
        source: 'NYS Workers Compensation Board (0.5% capped at $0.60/wk)',
      },
      {
        name: 'NY Paid Family Leave (PFL)',
        employeeRate: 0.00388,
        wageCap: 91375,
        annualMaxDollars: 354.53,
        source: 'NYS Dept. of Financial Services 2025 PFL Rate (0.388%, max $354.53)',
      },
    ],
  },
  AR: {
    ...STATE_TAX_TABLES[2026].AR,
    source: 'AR DFA 2025 (0%–3.9% brackets, $2,470/$4,940 std. deduction, $29/$58 personal credit)',
    brackets: {
      single: [
        { upTo: 5600, rate: 0 },
        { upTo: 11200, rate: 0.02 },
        { upTo: 16000, rate: 0.03 },
        { upTo: 26400, rate: 0.034 },
        { upTo: Infinity, rate: 0.039 },
      ],
      married_jointly: [
        { upTo: 5600, rate: 0 },
        { upTo: 11200, rate: 0.02 },
        { upTo: 16000, rate: 0.03 },
        { upTo: 26400, rate: 0.034 },
        { upTo: Infinity, rate: 0.039 },
      ],
      married_separately: [
        { upTo: 5600, rate: 0 },
        { upTo: 11200, rate: 0.02 },
        { upTo: 16000, rate: 0.03 },
        { upTo: 26400, rate: 0.034 },
        { upTo: Infinity, rate: 0.039 },
      ],
      head_of_household: [
        { upTo: 5600, rate: 0 },
        { upTo: 11200, rate: 0.02 },
        { upTo: 16000, rate: 0.03 },
        { upTo: 26400, rate: 0.034 },
        { upTo: Infinity, rate: 0.039 },
      ],
    },
    highIncomeBracketOverride: {
      minTaxableIncome: 94700,
      brackets: {
        single: [
          { upTo: 4700, rate: 0.02 },
          { upTo: Infinity, rate: 0.039 },
        ],
        married_jointly: [
          { upTo: 4700, rate: 0.02 },
          { upTo: Infinity, rate: 0.039 },
        ],
        married_separately: [
          { upTo: 4700, rate: 0.02 },
          { upTo: Infinity, rate: 0.039 },
        ],
        head_of_household: [
          { upTo: 4700, rate: 0.02 },
          { upTo: Infinity, rate: 0.039 },
        ],
      },
    },
  },
  HI: {
    ...STATE_TAX_TABLES[2026].HI,
    source: 'HI DOTAX 2025 (1.4%–11.0%, $4,400/$8,800/$6,424 std. deduction)',
    standardDeduction: {
      single: 4400,
      married_jointly: 8800,
      married_separately: 4400,
      head_of_household: 6424,
    },
  },
  KS: {
    ...STATE_TAX_TABLES[2026].KS,
    source: 'KS DOR 2025 (5.20% / 5.58% brackets, $3,605/$8,240 std. ded., $9,160/$18,320 exemption)',
    standardDeduction: {
      single: 3605,
      married_jointly: 8240,
      married_separately: 4120,
      head_of_household: 6180,
    },
  },
  ME: {
    ...STATE_TAX_TABLES[2026].ME,
    source: 'Maine Revenue Services 2025 (5.8%–7.15%, $15,000/$30,000 std. ded., $5,150 exemption)',
    surchargeByStatus: undefined,
    linearDeductionPhaseout: {
      baseDeduction: {
        single: 15000,
        married_jointly: 30000,
        married_separately: 15000,
        head_of_household: 22500,
      },
      startAgi: {
        single: 100000,
        married_jointly: 200000,
        married_separately: 100000,
        head_of_household: 150000,
      },
      endAgi: {
        single: 175000,
        married_jointly: 350000,
        married_separately: 175000,
        head_of_household: 262500,
      },
    },
    personalExemption: {
      single: 5150,
      married_jointly: 10300,
      married_separately: 5150,
      head_of_household: 5150,
    },
    brackets: {
      single: [
        { upTo: 26800, rate: 0.058 },
        { upTo: 63450, rate: 0.0675 },
        { upTo: Infinity, rate: 0.0715 },
      ],
      married_jointly: [
        { upTo: 53600, rate: 0.058 },
        { upTo: 126900, rate: 0.0675 },
        { upTo: Infinity, rate: 0.0715 },
      ],
      married_separately: [
        { upTo: 26800, rate: 0.058 },
        { upTo: 63450, rate: 0.0675 },
        { upTo: Infinity, rate: 0.0715 },
      ],
      head_of_household: [
        { upTo: 40200, rate: 0.058 },
        { upTo: 95150, rate: 0.0675 },
        { upTo: Infinity, rate: 0.0715 },
      ],
    },
  },
  MD: {
    ...STATE_TAX_TABLES[2026].MD,
    source: 'Comptroller of Maryland 2025 (2.0%–6.5% state brackets + 2025 county local tax)',
    standardDeduction: {
      single: 3350,
      married_jointly: 6700,
      married_separately: 3350,
      head_of_household: 6700,
    },
    localOptions: [
      {
        code: 'MD_320',
        label: "Montgomery / PG / Howard / Balt. City & Co. / Kent / Queen Anne's / St. Mary's / Calvert / Caroline / Somerset / Wicomico (3.20%)",
        kind: 'flat',
        taxBase: 'state_taxable',
        flatRate: 0.032,
        source: 'Comptroller of MD 2025 County Tax Rates (3.20%)',
      },
      ...STATE_TAX_TABLES[2026].MD.localOptions!.filter(
        (opt) => opt.code !== 'MD_320' && opt.code !== 'MD_330' && opt.code !== 'MD_303'
      ),
      {
        code: 'MD_330',
        label: 'Dorchester County (3.30%)',
        kind: 'flat',
        taxBase: 'state_taxable',
        flatRate: 0.033,
        source: 'Comptroller of MD 2025 County Tax Rates (3.30%)',
      },
      {
        code: 'MD_303',
        label: 'Allegany / Carroll / Charles County (3.03%)',
        kind: 'flat',
        taxBase: 'state_taxable',
        flatRate: 0.0303,
        source: 'Comptroller of MD 2025 County Tax Rates (3.03%)',
      },
    ],
  },
  MS: {
    ...STATE_TAX_TABLES[2026].MS,
    source: 'MS DOR 2025 (0% first $10k, 4.4% over $10k; $2,300 std. ded., $6,000 exemption)',
    brackets: {
      single: [
        { upTo: 10000, rate: 0 },
        { upTo: Infinity, rate: 0.044 },
      ],
      married_jointly: [
        { upTo: 10000, rate: 0 },
        { upTo: Infinity, rate: 0.044 },
      ],
      married_separately: [
        { upTo: 10000, rate: 0 },
        { upTo: Infinity, rate: 0.044 },
      ],
      head_of_household: [
        { upTo: 10000, rate: 0 },
        { upTo: Infinity, rate: 0.044 },
      ],
    },
  },
  MT: {
    ...STATE_TAX_TABLES[2026].MT,
    source: 'MT DOR 2025 (4.7% / 5.9% brackets, uses Federal standard deduction)',
    brackets: {
      single: [
        { upTo: 21100, rate: 0.047 },
        { upTo: Infinity, rate: 0.059 },
      ],
      married_jointly: [
        { upTo: 42200, rate: 0.047 },
        { upTo: Infinity, rate: 0.059 },
      ],
      married_separately: [
        { upTo: 21100, rate: 0.047 },
        { upTo: Infinity, rate: 0.059 },
      ],
      head_of_household: [
        { upTo: 31700, rate: 0.047 },
        { upTo: Infinity, rate: 0.059 },
      ],
    },
  },
  NE: {
    ...STATE_TAX_TABLES[2026].NE,
    source: 'NE DOR 2025 (2.46%–5.20% brackets, $8,600/$17,200 std. ded., $176 credit)',
    standardDeduction: {
      single: 8600,
      married_jointly: 17200,
      married_separately: 8600,
      head_of_household: 12600,
    },
    brackets: {
      single: [
        { upTo: 2999, rate: 0.0246 },
        { upTo: 17999, rate: 0.0351 },
        { upTo: 28999, rate: 0.0501 },
        { upTo: Infinity, rate: 0.052 },
      ],
      married_jointly: [
        { upTo: 5999, rate: 0.0246 },
        { upTo: 35999, rate: 0.0351 },
        { upTo: 57999, rate: 0.0501 },
        { upTo: Infinity, rate: 0.052 },
      ],
      married_separately: [
        { upTo: 2999, rate: 0.0246 },
        { upTo: 17999, rate: 0.0351 },
        { upTo: 28999, rate: 0.0501 },
        { upTo: Infinity, rate: 0.052 },
      ],
      head_of_household: [
        { upTo: 7510, rate: 0.0246 },
        { upTo: 38590, rate: 0.0351 },
        { upTo: 57630, rate: 0.0501 },
        { upTo: Infinity, rate: 0.052 },
      ],
    },
  },
  OK: {
    ...STATE_TAX_TABLES[2026].OK,
    source: 'OK Tax Commission 2025 (0.25%–4.75% brackets, $6,350/$12,700 std. ded.)',
    brackets: {
      single: [
        { upTo: 1000, rate: 0.0025 },
        { upTo: 2500, rate: 0.0075 },
        { upTo: 3750, rate: 0.0175 },
        { upTo: 4900, rate: 0.0275 },
        { upTo: 7200, rate: 0.0375 },
        { upTo: Infinity, rate: 0.0475 },
      ],
      married_separately: [
        { upTo: 1000, rate: 0.0025 },
        { upTo: 2500, rate: 0.0075 },
        { upTo: 3750, rate: 0.0175 },
        { upTo: 4900, rate: 0.0275 },
        { upTo: 7200, rate: 0.0375 },
        { upTo: Infinity, rate: 0.0475 },
      ],
      married_jointly: [
        { upTo: 2000, rate: 0.0025 },
        { upTo: 5000, rate: 0.0075 },
        { upTo: 7500, rate: 0.0175 },
        { upTo: 9800, rate: 0.0275 },
        { upTo: 14400, rate: 0.0375 },
        { upTo: Infinity, rate: 0.0475 },
      ],
      head_of_household: [
        { upTo: 2000, rate: 0.0025 },
        { upTo: 5000, rate: 0.0075 },
        { upTo: 7500, rate: 0.0175 },
        { upTo: 9800, rate: 0.0275 },
        { upTo: 14400, rate: 0.0375 },
        { upTo: Infinity, rate: 0.0475 },
      ],
    },
  },
  RI: {
    ...STATE_TAX_TABLES[2026].RI,
    source: 'RI Div. of Taxation 2025 (3.75%–5.99% + TDI 1.3% up to $89,200)',
    linearDeductionPhaseout: {
      baseDeduction: {
        single: 10900,
        married_jointly: 21800,
        married_separately: 10900,
        head_of_household: 16350,
      },
      startAgi: {
        single: 254250,
        married_jointly: 254250,
        married_separately: 254250,
        head_of_household: 254250,
      },
      endAgi: {
        single: 283250,
        married_jointly: 283250,
        married_separately: 283250,
        head_of_household: 283250,
      },
      alsoPhasesExemption: true,
    },
    personalExemption: {
      single: 5100,
      married_jointly: 10200,
      married_separately: 5100,
      head_of_household: 5100,
    },
    brackets: {
      single: [
        { upTo: 79900, rate: 0.0375 },
        { upTo: 181650, rate: 0.0475 },
        { upTo: Infinity, rate: 0.0599 },
      ],
      married_jointly: [
        { upTo: 79900, rate: 0.0375 },
        { upTo: 181650, rate: 0.0475 },
        { upTo: Infinity, rate: 0.0599 },
      ],
      married_separately: [
        { upTo: 79900, rate: 0.0375 },
        { upTo: 181650, rate: 0.0475 },
        { upTo: Infinity, rate: 0.0599 },
      ],
      head_of_household: [
        { upTo: 79900, rate: 0.0375 },
        { upTo: 181650, rate: 0.0475 },
        { upTo: Infinity, rate: 0.0599 },
      ],
    },
    payrollPrograms: [
      {
        name: 'RI TDI / TCI',
        employeeRate: 0.013,
        wageCap: 89200,
        source: 'RI Dept. of Labor & Training 2025 (1.3% up to $89,200)',
      },
    ],
  },
  SC: {
    ...STATE_TAX_TABLES[2026].SC,
    source: 'SC DOR 2025 (0% / 3% / 6% brackets, Federal standard deduction)',
    linearDeductionPhaseout: undefined,
    usesFederalStandardDeduction: true,
    brackets: {
      single: [
        { upTo: 3560, rate: 0 },
        { upTo: 17830, rate: 0.03 },
        { upTo: Infinity, rate: 0.06 },
      ],
      married_jointly: [
        { upTo: 3560, rate: 0 },
        { upTo: 17830, rate: 0.03 },
        { upTo: Infinity, rate: 0.06 },
      ],
      married_separately: [
        { upTo: 3560, rate: 0 },
        { upTo: 17830, rate: 0.03 },
        { upTo: Infinity, rate: 0.06 },
      ],
      head_of_household: [
        { upTo: 3560, rate: 0 },
        { upTo: 17830, rate: 0.03 },
        { upTo: Infinity, rate: 0.06 },
      ],
    },
  },
  UT: {
    ...STATE_TAX_TABLES[2026].UT,
    source: 'Utah State Tax Commission 2025 (4.50% flat rate offset by 6% Taxpayer Tax Credit)',
    brackets: flatBracket(0.045),
    taxpayerTaxCredit: {
      rateOnFederalStdDed: 0.06,
      phaseoutRate: 0.013,
      phaseoutStart: {
        single: 18213,
        married_jointly: 36426,
        married_separately: 18213,
        head_of_household: 27320,
      },
    },
  },
  VT: {
    ...STATE_TAX_TABLES[2026].VT,
    source: 'VT Dept. of Taxes 2025 (3.35%–8.75%, $7,650/$15,300 std. ded., $5,300 exemption)',
    standardDeduction: {
      single: 7650,
      married_jointly: 15300,
      married_separately: 7650,
      head_of_household: 11450,
    },
    personalExemption: {
      single: 5300,
      married_jointly: 10600,
      married_separately: 5300,
      head_of_household: 5300,
    },
    brackets: {
      single: [
        { upTo: 49400, rate: 0.0335 },
        { upTo: 119700, rate: 0.066 },
        { upTo: 249700, rate: 0.076 },
        { upTo: Infinity, rate: 0.0875 },
      ],
      married_jointly: [
        { upTo: 82500, rate: 0.0335 },
        { upTo: 199450, rate: 0.066 },
        { upTo: 304000, rate: 0.076 },
        { upTo: Infinity, rate: 0.0875 },
      ],
      married_separately: [
        { upTo: 41250, rate: 0.0335 },
        { upTo: 99725, rate: 0.066 },
        { upTo: 152000, rate: 0.076 },
        { upTo: Infinity, rate: 0.0875 },
      ],
      head_of_household: [
        { upTo: 66200, rate: 0.0335 },
        { upTo: 171000, rate: 0.066 },
        { upTo: 276850, rate: 0.076 },
        { upTo: Infinity, rate: 0.0875 },
      ],
    },
  },
  WV: {
    ...STATE_TAX_TABLES[2026].WV,
    source: 'WV Tax Division 2025 (2.22%–4.82% brackets, $2,000 personal exemption)',
    brackets: {
      single: [
        { upTo: 10000, rate: 0.0222 },
        { upTo: 25000, rate: 0.0296 },
        { upTo: 40000, rate: 0.0333 },
        { upTo: 60000, rate: 0.0444 },
        { upTo: Infinity, rate: 0.0482 },
      ],
      married_jointly: [
        { upTo: 10000, rate: 0.0222 },
        { upTo: 25000, rate: 0.0296 },
        { upTo: 40000, rate: 0.0333 },
        { upTo: 60000, rate: 0.0444 },
        { upTo: Infinity, rate: 0.0482 },
      ],
      married_separately: [
        { upTo: 5000, rate: 0.0222 },
        { upTo: 12500, rate: 0.0296 },
        { upTo: 20000, rate: 0.0333 },
        { upTo: 30000, rate: 0.0444 },
        { upTo: Infinity, rate: 0.0482 },
      ],
      head_of_household: [
        { upTo: 10000, rate: 0.0222 },
        { upTo: 25000, rate: 0.0296 },
        { upTo: 40000, rate: 0.0333 },
        { upTo: 60000, rate: 0.0444 },
        { upTo: Infinity, rate: 0.0482 },
      ],
    },
  },
};

export const ALL_STATE_CODES_SORTED = Object.values(STATE_TAX_TABLES[2026])
  .map((s) => ({
    code: s.code,
    name: s.name,
    supportStatus: s.supportStatus,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
