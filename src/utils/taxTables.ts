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
  exemptionCredit?: Record<FilingStatus, number>; // e.g. CA $153
  brackets?: Record<FilingStatus, TaxBracket[]>;
  surcharge?: {
    threshold: number;
    rate: number;
    label: string;
  };
  // Special state conformity flags
  usesFederalStandardDeduction?: boolean;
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

function makeUnsupportedState(
  code: string,
  name: string,
  payrollPrograms?: StatePayrollProgram[],
  notes?: string[]
): StateRuleSet {
  return {
    code,
    name,
    supportStatus: 'unsupported',
    unsupportedReason: `Full ${name} state brackets/deductions are not yet included in the tax tables. Enter your state tax override from your pay stub.`,
    source: 'Not yet modeled — manual override required',
    payrollPrograms,
    notes,
  };
}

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

    // Explicitly flagged unsupported state income tax tables (never invent rates!)
    AL: makeUnsupportedState('AL', 'Alabama'),
    AR: makeUnsupportedState('AR', 'Arkansas'),
    DE: makeUnsupportedState('DE', 'Delaware'),
    HI: makeUnsupportedState('HI', 'Hawaii'),
    KS: makeUnsupportedState('KS', 'Kansas'),
    ME: makeUnsupportedState('ME', 'Maine'),
    MD: makeUnsupportedState('MD', 'Maryland', undefined, [
      'Maryland includes progressive state brackets plus mandatory county taxes (2.25%–3.30%).',
    ]),
    MS: makeUnsupportedState('MS', 'Mississippi'),
    MO: makeUnsupportedState('MO', 'Missouri'),
    MT: makeUnsupportedState('MT', 'Montana'),
    NE: makeUnsupportedState('NE', 'Nebraska'),
    NM: makeUnsupportedState('NM', 'New Mexico'),
    ND: makeUnsupportedState('ND', 'North Dakota'),
    OK: makeUnsupportedState('OK', 'Oklahoma'),
    RI: makeUnsupportedState(
      'RI',
      'Rhode Island',
      [
        {
          name: 'RI TDI / TCI',
          employeeRate: 0.011,
          wageCap: 100000,
          source: 'RI Dept. of Labor & Training 2026 (1.1% up to $100,000)',
        },
      ],
      ['RI TDI/TCI payroll tax is calculated; enter RI state income tax withholding manually.']
    ),
    SC: makeUnsupportedState('SC', 'South Carolina'),
    UT: makeUnsupportedState('UT', 'Utah', undefined, [
      'Utah uses a 4.45% rate offset by a complex income-phased tax credit; enter state tax manually.',
    ]),
    VT: makeUnsupportedState('VT', 'Vermont'),
    WV: makeUnsupportedState('WV', 'West Virginia'),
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
};

export const ALL_STATE_CODES_SORTED = Object.values(STATE_TAX_TABLES[2026])
  .map((s) => ({
    code: s.code,
    name: s.name,
    supportStatus: s.supportStatus,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
