import type { BillCategory, Policy } from '../types';
import { round2 } from './format';

export interface EstimateInputItem {
  description: string;
  category: BillCategory;
  billedAmount: number;
}

export interface EstimateLine extends EstimateInputItem {
  insurance: number;
  patient: number;
  note: string;
}

export interface CoverageEstimate {
  lines: EstimateLine[];
  totalBilled: number;
  totalInsurance: number;
  totalPatient: number;
  deductibleApplied: number;
  cappedByCoverage: boolean;
}

/** Insurer share after co-pay. */
export function afterCopay(billed: number, copayPercentage: number): number {
  return round2((billed * (100 - copayPercentage)) / 100);
}

/**
 * Client-side mirror of the backend policy auto-check:
 * pharmacy consumables excluded, co-pay on eligible items, deductible absorbed first, capped at remaining coverage.
 */
export function estimateCoverage(items: EstimateInputItem[], policy: Policy | null, medicallyNecessary = true): CoverageEstimate {
  if (!policy) {
    // Self-pay: there is no insurer, so the patient pays every line in full.
    const lines = items.map<EstimateLine>((item) => {
      const billed = round2(Number(item.billedAmount) || 0);
      return { ...item, billedAmount: billed, insurance: 0, patient: billed, note: 'Self-pay (no insurance)' };
    });
    const totalBilled = round2(lines.reduce((s, l) => s + l.billedAmount, 0));
    return { lines, totalBilled, totalInsurance: 0, totalPatient: totalBilled, deductibleApplied: 0, cappedByCoverage: false };
  }
  let deductibleLeft = policy.deductibleRemaining;
  let coverageLeft = policy.remainingCoverage;
  let deductibleApplied = 0;
  let cappedByCoverage = false;

  const lines = items.map<EstimateLine>((item) => {
    const billed = round2(Number(item.billedAmount) || 0);
    let insurance: number;
    let note: string;
    if (item.category === 'PHARMACY') {
      insurance = 0;
      note = 'Non-medical consumables usually excluded';
    } else if (!medicallyNecessary) {
      insurance = 0;
      note = 'Not marked medically necessary';
    } else if (policy.copayPercentage > 0) {
      insurance = afterCopay(billed, policy.copayPercentage);
      note = `${policy.copayPercentage}% co-pay`;
    } else {
      insurance = billed;
      note = 'Covered 100%';
    }
    if (insurance > 0 && deductibleLeft > 0) {
      const absorbed = Math.min(insurance, deductibleLeft);
      insurance = round2(insurance - absorbed);
      deductibleLeft = round2(deductibleLeft - absorbed);
      deductibleApplied = round2(deductibleApplied + absorbed);
      note += ` + ₹${absorbed.toLocaleString('en-IN')} deductible`;
    }
    if (insurance > coverageLeft) {
      insurance = round2(Math.max(coverageLeft, 0));
      cappedByCoverage = true;
      note += ' (capped at remaining cover)';
    }
    coverageLeft = round2(coverageLeft - insurance);
    return { ...item, billedAmount: billed, insurance, patient: round2(billed - insurance), note };
  });

  const totalBilled = round2(lines.reduce((s, l) => s + l.billedAmount, 0));
  const totalInsurance = round2(lines.reduce((s, l) => s + l.insurance, 0));
  return {
    lines,
    totalBilled,
    totalInsurance,
    totalPatient: round2(totalBilled - totalInsurance),
    deductibleApplied,
    cappedByCoverage,
  };
}

export function copayReason(copayPercentage: number): string {
  return `${copayPercentage}% Policy Co-pay deducted per plan terms`;
}
