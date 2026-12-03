export interface StateTaxInfo {
  code: string;
  name: string;
  approxEffectiveRate: number; // Approximate effective state income tax rate for middle-income withholding estimates
}

export const US_STATES: StateTaxInfo[] = [
  { code: 'AL', name: 'Alabama', approxEffectiveRate: 0.04 },
  { code: 'AK', name: 'Alaska', approxEffectiveRate: 0 },
  { code: 'AZ', name: 'Arizona', approxEffectiveRate: 0.025 },
  { code: 'AR', name: 'Arkansas', approxEffectiveRate: 0.039 },
  { code: 'CA', name: 'California', approxEffectiveRate: 0.06 },
  { code: 'CO', name: 'Colorado', approxEffectiveRate: 0.044 },
  { code: 'CT', name: 'Connecticut', approxEffectiveRate: 0.05 },
  { code: 'DE', name: 'Delaware', approxEffectiveRate: 0.052 },
  { code: 'DC', name: 'District of Columbia', approxEffectiveRate: 0.065 },
  { code: 'FL', name: 'Florida', approxEffectiveRate: 0 },
  { code: 'GA', name: 'Georgia', approxEffectiveRate: 0.052 },
  { code: 'HI', name: 'Hawaii', approxEffectiveRate: 0.065 },
  { code: 'ID', name: 'Idaho', approxEffectiveRate: 0.053 },
  { code: 'IL', name: 'Illinois', approxEffectiveRate: 0.0495 },
  { code: 'IN', name: 'Indiana', approxEffectiveRate: 0.0305 },
  { code: 'IA', name: 'Iowa', approxEffectiveRate: 0.044 },
  { code: 'KS', name: 'Kansas', approxEffectiveRate: 0.046 },
  { code: 'KY', name: 'Kentucky', approxEffectiveRate: 0.04 },
  { code: 'LA', name: 'Louisiana', approxEffectiveRate: 0.035 },
  { code: 'ME', name: 'Maine', approxEffectiveRate: 0.058 },
  { code: 'MD', name: 'Maryland', approxEffectiveRate: 0.048 },
  { code: 'MA', name: 'Massachusetts', approxEffectiveRate: 0.05 },
  { code: 'MI', name: 'Michigan', approxEffectiveRate: 0.0425 },
  { code: 'MN', name: 'Minnesota', approxEffectiveRate: 0.058 },
  { code: 'MS', name: 'Mississippi', approxEffectiveRate: 0.04 },
  { code: 'MO', name: 'Missouri', approxEffectiveRate: 0.044 },
  { code: 'MT', name: 'Montana', approxEffectiveRate: 0.049 },
  { code: 'NE', name: 'Nebraska', approxEffectiveRate: 0.046 },
  { code: 'NV', name: 'Nevada', approxEffectiveRate: 0 },
  { code: 'NH', name: 'New Hampshire', approxEffectiveRate: 0 },
  { code: 'NJ', name: 'New Jersey', approxEffectiveRate: 0.052 },
  { code: 'NM', name: 'New Mexico', approxEffectiveRate: 0.045 },
  { code: 'NY', name: 'New York', approxEffectiveRate: 0.06 },
  { code: 'NC', name: 'North Carolina', approxEffectiveRate: 0.045 },
  { code: 'ND', name: 'North Dakota', approxEffectiveRate: 0.0195 },
  { code: 'OH', name: 'Ohio', approxEffectiveRate: 0.032 },
  { code: 'OK', name: 'Oklahoma', approxEffectiveRate: 0.042 },
  { code: 'OR', name: 'Oregon', approxEffectiveRate: 0.075 },
  { code: 'PA', name: 'Pennsylvania', approxEffectiveRate: 0.0307 },
  { code: 'RI', name: 'Rhode Island', approxEffectiveRate: 0.044 },
  { code: 'SC', name: 'South Carolina', approxEffectiveRate: 0.05 },
  { code: 'SD', name: 'South Dakota', approxEffectiveRate: 0 },
  { code: 'TN', name: 'Tennessee', approxEffectiveRate: 0 },
  { code: 'TX', name: 'Texas', approxEffectiveRate: 0 },
  { code: 'UT', name: 'Utah', approxEffectiveRate: 0.0465 },
  { code: 'VT', name: 'Vermont', approxEffectiveRate: 0.055 },
  { code: 'VA', name: 'Virginia', approxEffectiveRate: 0.05 },
  { code: 'WA', name: 'Washington', approxEffectiveRate: 0 },
  { code: 'WV', name: 'West Virginia', approxEffectiveRate: 0.048 },
  { code: 'WI', name: 'Wisconsin', approxEffectiveRate: 0.05 },
  { code: 'WY', name: 'Wyoming', approxEffectiveRate: 0 },
];

export function getStateInfo(code?: string): StateTaxInfo | undefined {
  if (!code) return undefined;
  return US_STATES.find((s) => s.code === code);
}

/**
 * Estimates total federal + FICA (7.65%) + state withholding per paycheck
 * using standard single-filer brackets as a quick starting point users can adjust.
 */
export function estimatePaycheckTax(
  annualGross: number,
  paychecksPerYear: number,
  stateCode: string
): number {
  if (!(annualGross > 0) || !(paychecksPerYear > 0)) return 0;

  // 1. FICA (Social Security 6.2% up to cap + Medicare 1.45%)
  const ssTax = Math.min(annualGross, 176100) * 0.062;
  const medicareTax = annualGross * 0.0145;
  const fica = ssTax + medicareTax;

  // 2. Approximate Federal Income Tax (single standard deduction ~$15,000)
  const taxable = Math.max(0, annualGross - 15000);
  const brackets: [number, number][] = [
    [11925, 0.1],
    [48475, 0.12],
    [103350, 0.22],
    [197300, 0.24],
    [250525, 0.32],
    [626350, 0.35],
    [Infinity, 0.37],
  ];

  let federal = 0;
  let prev = 0;
  for (const [limit, rate] of brackets) {
    if (taxable <= prev) break;
    const chunk = Math.min(taxable, limit) - prev;
    federal += chunk * rate;
    prev = limit;
  }

  // 3. State Income Tax estimate
  const stateInfo = getStateInfo(stateCode);
  const stateRate = stateInfo?.approxEffectiveRate ?? 0;
  const stateTax = Math.max(0, annualGross - 4000) * stateRate;

  const annualTotalTax = federal + fica + stateTax;
  return Math.round(annualTotalTax / paychecksPerYear);
}
