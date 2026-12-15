import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Activity, Printer, X } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CareCaseDetail } from '../types';
import { formatCurrencyExact, formatDate, formatDateTime, formatLakh, patientSnapshot, titleCase } from '../utils/format';
import { PAYMENT_LABEL, STATUS_LABEL } from '../utils/status';

interface Props {
  open: boolean;
  detail: CareCaseDetail;
  onClose: () => void;
}

/** Printable Explanation of Benefits. While open, body gets .eob-printing so @media print hides the app (see index.css). */
export default function SettlementPrintModal({ open, detail, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('eob-printing');
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('eob-printing');
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !detail.claim) return null;
  const { claim, policy, patient, patientProfile, clinicalRecord } = detail;
  const patientLine = [patient.fullName, patientSnapshot(patientProfile.age, patientProfile.gender, patientProfile.city)]
    .filter(Boolean)
    .join(' · ');

  const handlePrint = () => {
    toast.success('Opening print dialog. Choose "Save as PDF" to export.');
    window.setTimeout(() => window.print(), 150);
  };

  return createPortal(
    <div className="eob-portal fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 p-4 print:static print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
        <button type="button" className="btn-primary" onClick={handlePrint}>
          <Printer className="h-4 w-4" /> Print / Save PDF
        </button>
        <button type="button" className="btn-secondary" onClick={onClose}>
          <X className="h-4 w-4" /> Close
        </button>
      </div>

      <article className="eob-sheet mx-auto max-w-3xl rounded-xl bg-white p-8 text-slate-800 shadow-2xl print:rounded-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between border-b-2 border-teal-600 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white"><Activity className="h-4 w-4" /></span>
              <span className="text-xl font-bold">Care<span className="text-teal-600">Trail</span></span>
            </div>
            <p className="mt-1 text-sm font-semibold text-slate-700">{detail.hospitalName}</p>
          </div>
          <div className="text-right">
            <h1 className="text-lg font-bold uppercase tracking-wide text-slate-900">
              {policy ? 'Explanation of Benefits' : 'Itemised Bill & Receipt'}
            </h1>
            <p className="text-sm text-slate-500">{policy ? 'Settlement Summary' : 'Self-pay (no insurance)'}</p>
            <p className="mt-1 text-xs text-slate-500">Generated {formatDateTime(new Date().toISOString())}</p>
          </div>
        </header>

        <section className="mt-5 grid grid-cols-2 gap-x-8 gap-y-1.5 text-sm">
          <Field label="Patient" value={patientLine} />
          <Field label="Case Code" value={detail.caseCode} />
          <Field label="Insurer" value={policy ? policy.providerName : 'None (self-pay)'} />
          <Field label={policy ? 'Claim Number' : 'Bill Number'} value={claim.claimNumber} />
          {policy ? (
            <>
              <Field label="Plan / Policy" value={`${policy.planName} (${policy.policyNumber})`} />
              <Field label="Claim Status" value={STATUS_LABEL[detail.status]} />
              <Field label="Co-pay" value={`${policy.copayPercentage}%`} />
              <Field label="Submitted" value={formatDate(claim.submittedAt)} />
            </>
          ) : (
            <Field label="Issued" value={formatDate(claim.submittedAt)} />
          )}
          <Field label="Diagnosis" value={clinicalRecord ? `${clinicalRecord.diagnosisCode} - ${clinicalRecord.diagnosisTitle}` : '-'} />
          {policy && <Field label="Settled" value={formatDate(claim.settledAt)} />}
          <Field label="Care Mode" value={detail.careMode} />
          {policy && <Field label="Adjudicated By" value={claim.insurerOfficerName ?? '-'} />}
        </section>

        <table className="mt-6 w-full border-collapse text-sm">
          <thead>
            <tr className="border-y border-slate-300 bg-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <th className="px-2 py-2">Service</th>
              <th className="px-2 py-2 text-right">Billed</th>
              <th className="px-2 py-2 text-right">Plan Paid</th>
              <th className="px-2 py-2 text-right">You Owe</th>
              <th className="px-2 py-2">Decision / Reason</th>
            </tr>
          </thead>
          <tbody>
            {detail.billItems.map((item) => (
              <tr key={item.id} className="border-b border-slate-200 align-top">
                <td className="px-2 py-2">
                  <p className="font-medium">{item.description}</p>
                  <p className="text-xs text-slate-500">{titleCase(item.category)}</p>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{formatCurrencyExact(item.billedAmount)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatCurrencyExact(item.approvedAmount)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{formatCurrencyExact(item.billedAmount - item.approvedAmount)}</td>
                <td className="px-2 py-2 text-xs">
                  {policy ? (
                    <>
                      <span className="font-semibold">{titleCase(item.itemStatus)}</span>
                      {item.decisionReason ? `: ${item.decisionReason}` : ''}
                    </>
                  ) : (
                    'Self-pay'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-400 font-semibold">
              <td className="px-2 py-2">Totals</td>
              <td className="px-2 py-2 text-right tabular-nums">{formatCurrencyExact(claim.totalBilled)}</td>
              <td className="px-2 py-2 text-right tabular-nums text-emerald-700">{formatCurrencyExact(claim.totalApproved)}</td>
              <td className="px-2 py-2 text-right tabular-nums text-amber-700">{formatCurrencyExact(claim.patientPayable)}</td>
              <td />
            </tr>
          </tfoot>
        </table>

        <section className="mt-6 grid grid-cols-3 gap-3 text-center">
          <Summary label="Total Billed" value={formatCurrencyExact(claim.totalBilled)} tone="text-slate-900" />
          <Summary label="Insurance Paid" value={formatCurrencyExact(claim.totalApproved)} tone="text-emerald-700" />
          <Summary label="Patient Responsibility" value={formatCurrencyExact(claim.patientPayable)} tone="text-amber-700" />
        </section>

        <section className="mt-5 rounded-lg border border-slate-200 p-3 text-sm">
          <p>
            <span className="font-semibold">Payment status: </span>
            {PAYMENT_LABEL[claim.paymentStatus]}
            {claim.patientPaidAt ? ` (paid ${formatDateTime(claim.patientPaidAt)})` : ''}
          </p>
          {policy && (
            <p className="mt-1">
              <span className="font-semibold">Policy coverage remaining after this claim: </span>
              {formatCurrencyExact(policy.remainingCoverage)} ({formatLakh(policy.remainingCoverage)}) of{' '}
              {formatCurrencyExact(policy.coverageLimit)} ({formatLakh(policy.coverageLimit)})
            </p>
          )}
          {claim.insurerRemarks && (
            <p className="mt-1">
              <span className="font-semibold">Insurer remarks: </span>
              {claim.insurerRemarks}
            </p>
          )}
        </section>

        <footer className="mt-6 border-t border-slate-200 pt-3 text-xs text-slate-500">
          {policy
            ? `This is not a bill. It explains how ${policy.providerName} processed claim ${claim.claimNumber} for services at ${detail.hospitalName}.`
            : `Itemised bill ${claim.claimNumber} for services at ${detail.hospitalName}. No insurance was used, so the full amount is payable by the patient.`}{' '}
          Every step of this visit is recorded on the CareTrail immutable audit timeline.
        </footer>
      </article>
    </div>,
    document.body,
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex gap-2">
      <span className="w-32 shrink-0 text-slate-500">{label}</span>
      <span className="font-medium text-slate-900">{value}</span>
    </p>
  );
}

function Summary({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${tone}`}>{value}</p>
    </div>
  );
}
