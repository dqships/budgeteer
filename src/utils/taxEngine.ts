import {
  BonusItem,
  DeductionCategory,
  FilingStatus,
  IncomeSource,
  PaycheckBreakdown,
  PaycheckTaxConfig,
  PayrollDeduction,
  TaxYear,
} from '../types/finance';
import {
  FEDERAL_TABLES,
  STATE_TAX_TABLES,
  StateRuleSet,
  TaxBracket,
} from './taxTables';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function applyBrackets(taxableIncome: number, brackets: TaxBracket[]): number {
  if (!(taxableIncome > 0)) return 0;
  let total = 0;
  let prevLimit = 0;
  for (const bracket of brackets) {
    if (taxableIncome <= prevLimit) break;
    const slice = Math.min(taxableIncome, bracket.upTo) - prevLimit;
    if (slice > 0) {
      total += slice * bracket.rate;
    }
    prevLimit = bracket.upTo;
  }
  return total;
}

export interface DeductionTaxTreatment {
  preTaxFederal: boolean;
  preTaxState: boolean;
  preTaxFica: boolean;
}

export function getDeductionTaxTreatment(
  deduction: PayrollDeduction,
  stateRules?: StateRuleSet
): DeductionTaxTreatment {
  switch (deduction.category as DeductionCategory) {
    case 'retirement_traditional':
      return {
        preTaxFederal: true,
        preTaxState: !(stateRules?.nonConforming401kTaxable ?? false),
        preTaxFica: false,
      };
    case 'retirement_roth':
      return {
        preTaxFederal: false,
        preTaxState: false,
        preTaxFica: false,
      };
    case 'health_insurance':
      return {
        preTaxFederal: true,
        preTaxState: true,
        preTaxFica: true,
      };
    case 'hsa':
      return {
        preTaxFederal: true,
        preTaxState: !(stateRules?.nonConformingHsaTaxable ?? false),
        preTaxFica: true,
      };
    case 'fsa':
      return {
        preTaxFederal: true,
        preTaxState: true,
        preTaxFica: true,
      };
    case 'child_support':
    case 'garnishment':
    case 'union_dues':
      return {
        preTaxFederal: false,
        preTaxState: false,
        preTaxFica: false,
      };
    case 'custom':
      return {
        preTaxFederal: Boolean(deduction.customPreTaxFederal),
        preTaxState: Boolean(deduction.customPreTaxState),
        preTaxFica: Boolean(deduction.customPreTaxFica),
      };
    default:
      return {
        preTaxFederal: false,
        preTaxState: false,
        preTaxFica: false,
      };
  }
}

export function isDateActive(dateIso: string, startDate?: string, endDate?: string): boolean {
  if (startDate && dateIso < startDate) return false;
  if (endDate && dateIso > endDate) return false;
  return true;
}

export function getDeductionPerPaycheckAmount(
  deduction: PayrollDeduction,
  grossPaycheck: number,
  paychecksPerYear: number,
  asOfDateIso?: string
): number {
  if (!deduction.isActive) return 0;
  if (asOfDateIso && !isDateActive(asOfDateIso, deduction.startDate, deduction.endDate)) {
    return 0;
  }
  const raw = Math.max(0, deduction.amount);
  if (deduction.amountType === 'percentage') {
    return round2(grossPaycheck * (Math.min(100, raw) / 100));
  }
  if (deduction.frequency === 'per_paycheck') {
    return round2(raw);
  }
  const periodsPerYear =
    deduction.frequency === 'weekly' ? 52 : deduction.frequency === 'biweekly' ? 26 : 12;
  const annual = raw * periodsPerYear;
  return round2(annual / Math.max(1, paychecksPerYear));
}

export function getEmployerMatchPerPaycheck(
  deduction: PayrollDeduction,
  grossPaycheck: number,
  asOfDateIso?: string
): number {
  if (!deduction.isActive || !deduction.linkedAssetId) return 0;
  if (asOfDateIso && !isDateActive(asOfDateIso, deduction.startDate, deduction.endDate)) {
    return 0;
  }
  if (!deduction.employerMatchType || deduction.employerMatchType === 'none') return 0;
  const val = Math.max(0, deduction.employerMatchAmount ?? 0);
  if (deduction.employerMatchType === 'percentage') {
    return round2(grossPaycheck * (Math.min(100, val) / 100));
  }
  return round2(val);
}

function getEffectiveStateRules(taxYear: TaxYear, stateCode: string): StateRuleSet | undefined {
  if (!stateCode) return undefined;
  return STATE_TAX_TABLES[taxYear]?.[stateCode] ?? STATE_TAX_TABLES[2026]?.[stateCode];
}

function computeStateStandardDeductionOrExemption(
  state: StateRuleSet,
  annualStateAgi: number,
  filingStatus: FilingStatus,
  taxYear: TaxYear,
  annualFedTax = 0
): number {
  let deduction = state.usesFederalStandardDeduction
    ? FEDERAL_TABLES[taxYear].standardDeduction[filingStatus]
    : state.standardDeduction?.[filingStatus] ?? 0;

  let deductionPhaseoutFactor = 1;

  if (state.slidingStdDeduction) {
    const maxAmt = state.slidingStdDeduction.maxAmount[filingStatus];
    const start = state.slidingStdDeduction.phaseoutStart[filingStatus];
    const excess = Math.max(0, annualStateAgi - start);
    deduction = Math.max(0, maxAmt - excess * state.slidingStdDeduction.phaseoutRate);
  } else if (state.linearDeductionPhaseout) {
    const lp = state.linearDeductionPhaseout;
    const base = lp.baseDeduction[filingStatus];
    const min = lp.minDeduction?.[filingStatus] ?? 0;
    const start = lp.startAgi[filingStatus];
    const end = lp.endAgi[filingStatus];
    if (annualStateAgi <= start) {
      deductionPhaseoutFactor = 1;
      deduction = base;
    } else if (annualStateAgi >= end || end <= start) {
      deductionPhaseoutFactor = 0;
      deduction = min;
    } else {
      deductionPhaseoutFactor = Math.max(0, 1 - (annualStateAgi - start) / (end - start));
      deduction = min + (base - min) * deductionPhaseoutFactor;
    }
  }

  let exemption = state.personalExemption?.[filingStatus] ?? 0;
  if (state.exemptionPhaseout && exemption > 0) {
    const start = state.exemptionPhaseout.startAgi[filingStatus];
    if (annualStateAgi > start) {
      const steps = Math.ceil((annualStateAgi - start) / state.exemptionPhaseout.stepDollars);
      exemption = Math.max(0, exemption - steps * state.exemptionPhaseout.reductionPerStep);
    }
  }
  if (state.tieredExemptionSteps && exemption > 0) {
    const te = state.tieredExemptionSteps;
    const start = te.startAgi[filingStatus];
    if (annualStateAgi > start && te.factors.length > 0) {
      const idx = Math.min(
        te.factors.length - 1,
        Math.floor((annualStateAgi - start - 1e-6) / te.stepWidth)
      );
      exemption = exemption * (te.factors[Math.max(0, idx)] ?? 0);
    }
  }
  if (state.linearDeductionPhaseout?.alsoPhasesExemption && exemption > 0) {
    exemption = exemption * deductionPhaseoutFactor;
  }

  const fedTaxDed = state.deductsFederalTax ? Math.max(0, annualFedTax) : 0;

  return deduction + exemption + fedTaxDed;
}

function computeAnnualStateTax(params: {
  stateRules: StateRuleSet;
  annualStateGross: number;
  annualFedGross: number;
  annualFedTax: number;
  filingStatus: FilingStatus;
  taxYear: TaxYear;
}): { stateAnnual: number; stateTaxable: number } {
  const { stateRules, annualStateGross, annualFedGross, annualFedTax, filingStatus, taxYear } =
    params;
  if (stateRules.supportStatus !== 'supported' || !stateRules.brackets) {
    return { stateAnnual: 0, stateTaxable: 0 };
  }

  const stateDed = computeStateStandardDeductionOrExemption(
    stateRules,
    annualStateGross,
    filingStatus,
    taxYear,
    annualFedTax
  );
  const stateTaxable = Math.max(0, annualStateGross - stateDed);

  const activeBrackets =
    stateRules.highIncomeBracketOverride &&
    stateTaxable > stateRules.highIncomeBracketOverride.minTaxableIncome
      ? stateRules.highIncomeBracketOverride.brackets[filingStatus]
      : stateRules.brackets[filingStatus];

  let stateAnnual = applyBrackets(stateTaxable, activeBrackets);

  if (stateRules.surcharge && stateTaxable > stateRules.surcharge.threshold) {
    stateAnnual += (stateTaxable - stateRules.surcharge.threshold) * stateRules.surcharge.rate;
  }
  if (stateRules.surchargeByStatus) {
    const thresh = stateRules.surchargeByStatus.thresholds[filingStatus];
    if (stateTaxable > thresh) {
      stateAnnual += (stateTaxable - thresh) * stateRules.surchargeByStatus.rate;
    }
  }
  if (stateRules.minTaxOverAgi && annualFedGross > stateRules.minTaxOverAgi.agiThreshold) {
    stateAnnual = Math.max(stateAnnual, annualFedGross * stateRules.minTaxOverAgi.rate);
  }
  if (stateRules.exemptionCredit) {
    stateAnnual = Math.max(0, stateAnnual - stateRules.exemptionCredit[filingStatus]);
  }
  if (stateRules.taxpayerTaxCredit) {
    const fedStdDed = FEDERAL_TABLES[taxYear].standardDeduction[filingStatus];
    const maxCredit = fedStdDed * stateRules.taxpayerTaxCredit.rateOnFederalStdDed;
    const excessAgi = Math.max(
      0,
      annualStateGross - stateRules.taxpayerTaxCredit.phaseoutStart[filingStatus]
    );
    const credit = Math.max(0, maxCredit - excessAgi * stateRules.taxpayerTaxCredit.phaseoutRate);
    stateAnnual = Math.max(0, stateAnnual - credit);
  }

  return { stateAnnual, stateTaxable };
}

export function calculatePaycheckBreakdown(params: {
  grossPaycheck: number;
  paychecksPerYear: number;
  taxConfig?: PaycheckTaxConfig;
  deductions?: PayrollDeduction[];
  asOfDateIso?: string;
}): PaycheckBreakdown {
  const grossPay = round2(Math.max(0, params.grossPaycheck));
  const paychecksPerYear = Math.max(1, params.paychecksPerYear);
  const config = params.taxConfig;
  const taxYear: TaxYear = config?.taxYear === 2025 ? 2025 : 2026;
  const fedTable = FEDERAL_TABLES[taxYear];
  const stateCode = config?.stateCode ?? '';
  const stateRules = getEffectiveStateRules(taxYear, stateCode);
  const filingStatus: FilingStatus = config?.filingStatus ?? 'single';

  // 1. Deductions
  let preTaxFederalDeductions = 0;
  let preTaxStateDeductions = 0;
  let preTaxFicaDeductions = 0;
  let postTaxDeductions = 0;
  const payrollAssetCredits: { assetId: string; amount: number; name: string }[] = [];
  const employerMatchCredits: { assetId: string; amount: number; name: string }[] = [];

  for (const ded of params.deductions ?? []) {
    const amt = getDeductionPerPaycheckAmount(ded, grossPay, paychecksPerYear, params.asOfDateIso);
    if (amt > 0) {
      const treatment = getDeductionTaxTreatment(ded, stateRules);
      if (treatment.preTaxFederal) preTaxFederalDeductions += amt;
      if (treatment.preTaxState) preTaxStateDeductions += amt;
      if (treatment.preTaxFica) preTaxFicaDeductions += amt;
      if (!treatment.preTaxFederal && !treatment.preTaxState && !treatment.preTaxFica) {
        postTaxDeductions += amt;
      }
      if (ded.linkedAssetId) {
        payrollAssetCredits.push({ assetId: ded.linkedAssetId, amount: amt, name: ded.name });
      }
    }
    const matchAmt = getEmployerMatchPerPaycheck(ded, grossPay, params.asOfDateIso);
    if (matchAmt > 0 && ded.linkedAssetId) {
      employerMatchCredits.push({
        assetId: ded.linkedAssetId,
        amount: matchAmt,
        name: `${ded.name} (Employer Match)`,
      });
    }
  }

  preTaxFederalDeductions = round2(preTaxFederalDeductions);
  preTaxStateDeductions = round2(preTaxStateDeductions);
  preTaxFicaDeductions = round2(preTaxFicaDeductions);
  postTaxDeductions = round2(postTaxDeductions);

  // Total cash deducted from gross paycheck for all payroll deductions (no double subtraction)
  const totalDeductionCashOut = round2(
    (params.deductions ?? []).reduce(
      (sum, d) => sum + getDeductionPerPaycheckAmount(d, grossPay, paychecksPerYear, params.asOfDateIso),
      0
    )
  );

  const unsupportedReasons: string[] = [];
  let stateSupportStatus: 'supported' | 'no_tax' | 'unsupported' = 'no_tax';

  if (!config?.enabled) {
    const net = round2(Math.max(0, grossPay - totalDeductionCashOut));
    return {
      isEstimate: false,
      taxYear,
      stateSupportStatus: stateRules?.supportStatus ?? 'no_tax',
      unsupportedReasons: [],
      grossPay,
      preTaxFederalDeductions,
      preTaxStateDeductions,
      preTaxFicaDeductions,
      postTaxDeductions,
      payrollAssetCredits,
      employerMatchCredits,
      taxes: {
        federal: 0,
        socialSecurity: 0,
        medicare: 0,
        state: 0,
        statePayroll: 0,
        local: 0,
        total: 0,
      },
      calculatedNetPay: net,
      finalNetPay: net,
      wasOverridden: false,
    };
  }

  // 2. Taxable annual wages
  const annualFedGross = Math.max(0, (grossPay - preTaxFederalDeductions) * paychecksPerYear);
  const annualStateGross = Math.max(0, (grossPay - preTaxStateDeductions) * paychecksPerYear);
  const annualFicaGross = Math.max(0, (grossPay - preTaxFicaDeductions) * paychecksPerYear);

  // 3. Federal Income Tax (IRS Pub 15-T style annualization)
  const multJobsFactor = config.multipleJobsOrSpouseWorks ? 0.5 : 1;
  const fedStdDed = fedTable.standardDeduction[filingStatus] * multJobsFactor;
  const fedTaxable = Math.max(0, annualFedGross - fedStdDed);
  const adjustedFedBrackets = fedTable.brackets[filingStatus].map((b) => ({
    upTo: b.upTo === Infinity ? Infinity : b.upTo * multJobsFactor,
    rate: b.rate,
  }));
  const annualFedBeforeCredits = applyBrackets(fedTaxable, adjustedFedBrackets);
  const annualFedAfterCredits = Math.max(
    0,
    annualFedBeforeCredits - Math.max(0, config.dependentsCreditAnnual ?? 0)
  );
  const calcFederal = round2(
    annualFedAfterCredits / paychecksPerYear + Math.max(0, config.extraWithholdingPerPaycheck ?? 0)
  );

  // 4. FICA: Social Security (capped) + Medicare + Additional Medicare
  const annualSs =
    Math.min(annualFicaGross, fedTable.socialSecurityWageCap) * fedTable.socialSecurityRate;
  const calcSocialSecurity = round2(annualSs / paychecksPerYear);

  const addMedThreshold = fedTable.additionalMedicareThreshold[filingStatus];
  const annualMedicare =
    annualFicaGross * fedTable.medicareRate +
    Math.max(0, annualFicaGross - addMedThreshold) * fedTable.additionalMedicareRate;
  const calcMedicare = round2(annualMedicare / paychecksPerYear);

  // 5. State Income Tax
  let calcState = 0;
  let calcStatePayroll = 0;
  let calcLocal = 0;
  let annualStateTaxLiability = 0;
  let stateTaxableForLocal = 0;

  if (stateCode && stateRules) {
    stateSupportStatus = stateRules.supportStatus;
    if (stateRules.supportStatus === 'unsupported') {
      unsupportedReasons.push(
        stateRules.unsupportedReason || `${stateRules.name} income tax rules are not yet supported.`
      );
    } else if (stateRules.supportStatus === 'supported' && stateRules.brackets) {
      const stateResult = computeAnnualStateTax({
        stateRules,
        annualStateGross,
        annualFedGross,
        annualFedTax: annualFedAfterCredits,
        filingStatus,
        taxYear,
      });
      annualStateTaxLiability = stateResult.stateAnnual;
      stateTaxableForLocal = stateResult.stateTaxable;
      calcState = round2(stateResult.stateAnnual / paychecksPerYear);
    }

    if (stateRules.nonConforming401kTaxable && preTaxFederalDeductions > preTaxStateDeductions) {
      // Informational note already surfaced in stateRules.notes
    }

    // State Payroll Programs (SDI, PFML, TDI/FLI)
    for (const prog of stateRules.payrollPrograms ?? []) {
      const cap =
        prog.wageCap === 'ss_cap' ? fedTable.socialSecurityWageCap : prog.wageCap ?? Infinity;
      const taxableProgWages = Math.min(annualFicaGross, cap);
      let annualProg = taxableProgWages * prog.employeeRate;
      if (typeof prog.annualMaxDollars === 'number') {
        annualProg = Math.min(annualProg, prog.annualMaxDollars);
      }
      calcStatePayroll += annualProg / paychecksPerYear;
    }

    if (stateCode === 'WA' && config.waCaresOptIn) {
      calcStatePayroll += (annualFicaGross * 0.0058) / paychecksPerYear;
    }
    calcStatePayroll = round2(calcStatePayroll);

    // Local Taxes (NYC, Yonkers, MD counties, Philadelphia, OH cities, or custom rate)
    const localCode = config.localCode ?? '';
    if (localCode && localCode !== 'NONE') {
      if (localCode === 'CUSTOM') {
        const rate = Math.max(0, config.customLocalRate ?? 0);
        const baseWages = stateCode === 'MD' ? stateTaxableForLocal : annualStateGross;
        calcLocal = round2((baseWages * rate) / paychecksPerYear);
      } else {
        const localOpt = stateRules.localOptions?.find((l) => l.code === localCode);
        if (localOpt) {
          if (localOpt.kind === 'brackets' && localOpt.brackets) {
            const localTaxable =
              localOpt.taxBase === 'state_taxable'
                ? stateTaxableForLocal
                : Math.max(0, annualStateGross - (stateRules.standardDeduction?.[filingStatus] ?? 0));
            calcLocal = round2(
              applyBrackets(localTaxable, localOpt.brackets[filingStatus]) / paychecksPerYear
            );
          } else if (localOpt.kind === 'surcharge_on_state' && localOpt.surchargeRate) {
            calcLocal = round2((annualStateTaxLiability * localOpt.surchargeRate) / paychecksPerYear);
          } else if (localOpt.kind === 'flat' && localOpt.flatRate) {
            const localBase =
              localOpt.taxBase === 'state_taxable' ? stateTaxableForLocal : annualFicaGross;
            calcLocal = round2((localBase * localOpt.flatRate) / paychecksPerYear);
          }
        } else {
          unsupportedReasons.push(`Selected local tax (${localCode}) is not supported for ${stateRules.name}.`);
        }
      }
    }
  } else if (stateCode && !stateRules) {
    stateSupportStatus = 'unsupported';
    unsupportedReasons.push(`State code "${stateCode}" is not recognized.`);
  }

  // 6. Apply User Line Overrides
  const ov = config.overrides;
  const federal = typeof ov?.federal === 'number' ? round2(Math.max(0, ov.federal)) : calcFederal;
  const socialSecurity =
    typeof ov?.socialSecurity === 'number'
      ? round2(Math.max(0, ov.socialSecurity))
      : calcSocialSecurity;
  const medicare =
    typeof ov?.medicare === 'number' ? round2(Math.max(0, ov.medicare)) : calcMedicare;
  const state = typeof ov?.state === 'number' ? round2(Math.max(0, ov.state)) : calcState;
  const statePayroll =
    typeof ov?.statePayroll === 'number'
      ? round2(Math.max(0, ov.statePayroll))
      : calcStatePayroll;
  const local = typeof ov?.local === 'number' ? round2(Math.max(0, ov.local)) : calcLocal;

  const totalTaxes = round2(federal + socialSecurity + medicare + state + statePayroll + local);
  const calculatedNetPay = round2(Math.max(0, grossPay - totalDeductionCashOut - totalTaxes));
  const hasNetOverride = typeof ov?.netPay === 'number';
  const finalNetPay = hasNetOverride ? round2(Math.max(0, ov!.netPay!)) : calculatedNetPay;
  const wasOverridden = Boolean(
    hasNetOverride ||
      typeof ov?.federal === 'number' ||
      typeof ov?.socialSecurity === 'number' ||
      typeof ov?.medicare === 'number' ||
      typeof ov?.state === 'number' ||
      typeof ov?.statePayroll === 'number' ||
      typeof ov?.local === 'number'
  );

  return {
    isEstimate: !hasNetOverride,
    taxYear,
    stateSupportStatus,
    unsupportedReasons,
    grossPay,
    preTaxFederalDeductions,
    preTaxStateDeductions,
    preTaxFicaDeductions,
    postTaxDeductions,
    payrollAssetCredits,
    employerMatchCredits,
    taxes: {
      federal,
      socialSecurity,
      medicare,
      state,
      statePayroll,
      local,
      total: totalTaxes,
    },
    calculatedNetPay,
    finalNetPay,
    wasOverridden,
  };
}

/**
 * Computes net bonus amount using IRS supplemental flat withholding (22% up to $1M, 37% over)
 * plus FICA (up to annual SS cap considering base wages) and state/local supplemental withholding.
 */
export function calculateBonusNetAmount(params: {
  bonus: BonusItem;
  annualBaseWages: number;
  taxConfig?: PaycheckTaxConfig;
}): { gross: number; tax: number; net: number } {
  const gross = round2(Math.max(0, params.bonus.amount));
  if (!params.bonus.isActive || gross <= 0) {
    return { gross: 0, tax: 0, net: 0 };
  }
  const config = params.taxConfig;
  if (!config?.enabled) {
    return { gross, tax: 0, net: gross };
  }

  const taxYear: TaxYear = config.taxYear === 2025 ? 2025 : 2026;
  const fedTable = FEDERAL_TABLES[taxYear];
  const filingStatus = config.filingStatus ?? 'single';

  // Federal supplemental rate (22% up to $1M, 37% above)
  let federalTax = 0;
  if (params.bonus.useSupplementalWithholding) {
    const over1M = Math.max(0, gross - 1000000);
    const under1M = gross - over1M;
    federalTax =
      under1M * fedTable.supplementalRateUnder1M + over1M * fedTable.supplementalRateOver1M;
  } else {
    // Marginal rate approximation when supplemental flat rate unchecked
    const baseTax = applyBrackets(
      Math.max(0, params.annualBaseWages - fedTable.standardDeduction[filingStatus]),
      fedTable.brackets[filingStatus]
    );
    const withBonusTax = applyBrackets(
      Math.max(0, params.annualBaseWages + gross - fedTable.standardDeduction[filingStatus]),
      fedTable.brackets[filingStatus]
    );
    federalTax = Math.max(0, withBonusTax - baseTax);
  }

  // FICA on bonus respecting remaining SS wage cap room
  const remainingSsRoom = Math.max(0, fedTable.socialSecurityWageCap - params.annualBaseWages);
  const ssTax = Math.min(gross, remainingSsRoom) * fedTable.socialSecurityRate;

  const addMedThresh = fedTable.additionalMedicareThreshold[filingStatus];
  const addMedBefore = Math.max(0, params.annualBaseWages - addMedThresh);
  const addMedAfter = Math.max(0, params.annualBaseWages + gross - addMedThresh);
  const medicareTax =
    gross * fedTable.medicareRate + (addMedAfter - addMedBefore) * fedTable.additionalMedicareRate;

  // State incremental tax on bonus
  let stateTax = 0;
  const stateRules = getEffectiveStateRules(taxYear, config.stateCode);
  if (stateRules?.supportStatus === 'supported' && stateRules.brackets) {
    const baseFed = applyBrackets(
      Math.max(0, params.annualBaseWages - fedTable.standardDeduction[filingStatus]),
      fedTable.brackets[filingStatus]
    );
    const baseState = computeAnnualStateTax({
      stateRules,
      annualStateGross: params.annualBaseWages,
      annualFedGross: params.annualBaseWages,
      annualFedTax: baseFed,
      filingStatus,
      taxYear,
    }).stateAnnual;
    const withBonusState = computeAnnualStateTax({
      stateRules,
      annualStateGross: params.annualBaseWages + gross,
      annualFedGross: params.annualBaseWages + gross,
      annualFedTax: baseFed + federalTax,
      filingStatus,
      taxYear,
    }).stateAnnual;
    stateTax = Math.max(0, withBonusState - baseState);
  }

  // State payroll on bonus (respecting wage caps)
  let statePayrollTax = 0;
  for (const prog of stateRules?.payrollPrograms ?? []) {
    const cap =
      prog.wageCap === 'ss_cap' ? fedTable.socialSecurityWageCap : prog.wageCap ?? Infinity;
    const room = Math.max(0, cap - params.annualBaseWages);
    statePayrollTax += Math.min(gross, room) * prog.employeeRate;
  }

  const totalTax = round2(
    Math.min(gross, federalTax + ssTax + medicareTax + stateTax + statePayrollTax)
  );
  return {
    gross,
    tax: totalTax,
    net: round2(Math.max(0, gross - totalTax)),
  };
}

export function getIncomePaycheckBreakdown(
  income: IncomeSource,
  grossPaycheck: number,
  paychecksPerYear: number,
  asOfDateIso?: string
): PaycheckBreakdown {
  return calculatePaycheckBreakdown({
    grossPaycheck,
    paychecksPerYear,
    taxConfig: income.taxConfig,
    deductions: income.deductions,
    asOfDateIso,
  });
}
