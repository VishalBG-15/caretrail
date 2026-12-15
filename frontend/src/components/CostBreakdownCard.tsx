import { useState } from 'react';
import { CheckCircle2, IndianRupee, Loader2, Printer, Wallet } from 'lucide-react';
import type { BillItem, CareCaseDetail, Role } from '../types';
import { formatCurrency, formatDateTime, titleCase } from '../utils/format';
import { ItemStatusPill, PaymentPill } from './StatusPill';

interface Props {
  detail: CareCaseDetail;
  role: Role;
  onPay: () => Promise<void>;
  onPrint: () => void;
}

/** Plain-English sentence explaining what happened to one bill line. */
function coverageNote(item: BillItem, selfPay: boolean): string {
  const billed = formatCurrency(item.billedAmount);
  if (selfPay) return `Self-pay (no insurance). You pay the full ${billed}.`;
  const approved = formatCurrency(item.approvedAmount);
  const share = formatCurrency(item.billedAmount - item.approvedAmount);
  switch (item.itemStatus) {
    case 'APPROVED':
      return `Insurance paid the full ${billed}. You owe nothing for this line.`;
    case 'PARTIAL':
      return `Insurance paid ${approved} of ${billed}; your share is ${share}.`;
    case 'REJECTED':
      return `Not covered by insurance. You pay the full ${billed}.`;
    default:
      return `Billed ${billed}. Awaiting the insurer's decision.`;
  }
}

export default function CostBreakdownCard({ detail, role, onPay, onPrint }: Props) {
  const [paying, setPaying] = useState(false);
  const claim = detail.claim;
  if (!claim) return null;

  const decided = detail.status === 'SETTLED' || detail.status === 'REJECTED';
  const total = claim.totalBilled || 0;
  const covered = decided ? claim.totalApproved : 0;
  const remaining = decided ? claim.patientPayable : 0;
  const coveredPct = total > 0 ? (covered / total) * 100 : 0;
  const remainingPct = total > 0 ? (remaining / total) * 100 : 0;

  const handlePay = async () => {
    setPaying(true);
    try {
      await onPay();
    } finally {
      setPaying(false);
    }
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-4">
        <IndianRupee className="h-5 w-5 text-teal-600" />
        <h3 className="font-semibold text-slate-900">Cost Transparency &amp; Balance</h3>
        <span className="text-xs text-slate-500">
          {detail.selfPay ? 'Self-pay bill' : 'Claim'} {claim.claimNumber}
        </span>
        <span className="ml-auto">
          <PaymentPill status={claim.paymentStatus} />
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 px-5 pt-5 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Billed</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{formatCurrency(total)}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Insurance Approved</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {detail.selfPay ? 'No insurance' : decided ? formatCurrency(covered) : 'Pending'}
          </p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Patient Remaining</p>
          <p className="mt-1 text-xl font-bold text-amber-700">{decided ? formatCurrency(remaining) : 'Pending'}</p>
        </div>
      </div>

      <div className="px-5 pt-4">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
          {decided ? (
            <>
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${coveredPct}%` }} title={`Insurance ${formatCurrency(covered)}`} />
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${remainingPct}%` }} title={`Patient ${formatCurrency(remaining)}`} />
            </>
          ) : (
            <div className="h-full w-full animate-pulse bg-slate-200" />
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Insurance covered {decided ? `${coveredPct.toFixed(1)}%` : ''}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" />Patient remaining {decided ? `${remainingPct.toFixed(1)}%` : ''}</span>
          {!decided && <span className="text-slate-400">Split appears once the insurer settles the claim.</span>}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-2">Item</th>
              <th className="px-3 py-2 text-right">Billed</th>
              <th className="px-3 py-2 text-right">Approved</th>
              <th className="px-3 py-2 text-right">You Pay</th>
              <th className="px-5 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {detail.billItems.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="px-5 py-3">
                  <p className="font-medium text-slate-900">{item.description}</p>
                  <p className="text-xs text-slate-400">{titleCase(item.category)}</p>
                  <p className="mt-1 text-xs text-slate-600">{coverageNote(item, detail.selfPay)}</p>
                  {item.decisionReason && <p className="mt-0.5 text-xs italic text-slate-400">Reason: {item.decisionReason}</p>}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(item.billedAmount)}</td>
                <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{decided ? formatCurrency(item.approvedAmount) : '-'}</td>
                <td className="px-3 py-3 text-right tabular-nums text-amber-700">{decided ? formatCurrency(item.billedAmount - item.approvedAmount) : '-'}</td>
                <td className="px-5 py-3">
                  {detail.selfPay ? (
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                      Self-pay
                    </span>
                  ) : (
                    <ItemStatusPill status={item.itemStatus} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {claim.insurerRemarks && (
        <p className="mx-5 mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          <span className="font-semibold text-slate-700">Insurer remarks: </span>
          {claim.insurerRemarks}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 mt-4">
        {claim.paymentStatus === 'PAID_IN_FULL' && decided && (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            {claim.patientPaidAt ? `Balance paid on ${formatDateTime(claim.patientPaidAt)}` : 'Fully covered by insurance'}
          </span>
        )}
        {claim.paymentStatus === 'BALANCE_DUE' && role !== 'PATIENT' && (
          <span className="text-sm text-amber-700">Patient balance of {formatCurrency(claim.patientPayable)} is outstanding.</span>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {decided && (
            <button type="button" className="btn-secondary" onClick={onPrint}>
              <Printer className="h-4 w-4" /> {detail.selfPay ? 'Print Bill & Receipt' : 'Print Settlement Summary (EOB)'}
            </button>
          )}
          {role === 'PATIENT' && claim.paymentStatus === 'BALANCE_DUE' && decided && (
            <button type="button" className="btn-warning" onClick={handlePay} disabled={paying}>
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
              Pay Remaining {formatCurrency(claim.patientPayable)}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
