import { useMemo, useState } from 'react';
import { BadgeCheck, CheckCircle2, HelpCircle, Loader2, MessageSquareWarning, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { getCase, requestVerification, runAutoCheck, settleClaim } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import { useCatalog } from '../../hooks/useCatalog';
import type { AutoCheckResult, BillItem, BillItemStatus, CareCaseDetail, Policy, TimelineEvent } from '../../types';
import { afterCopay, copayReason } from '../../utils/estimate';
import { formatCurrency, formatDateTime, formatLakh, round2, titleCase } from '../../utils/format';
import { notifyCasesChanged } from '../../utils/events';
import ClinicalSummary from '../ClinicalSummary';
import PatientSnapshot from '../PatientSnapshot';
import Modal from '../Modal';

interface Props {
  detail: CareCaseDetail;
  /** The insured visit's policy (the panel is never shown for self-pay visits). */
  policy: Policy;
  onUpdated: (detail: CareCaseDetail) => void;
}

type Decision = Exclude<BillItemStatus, 'PENDING'>;

interface RowState {
  status: Decision | null;
  amount: string;
  reason: string;
}

const COVERED = 'Covered 100% — Medically necessary under active policy';
const NON_MEDICAL = 'Non-medical consumables / toiletries excluded';
const UNSUBSTANTIATED = 'Unsubstantiated charge — missing clinical note';

const PILL: Record<Decision, { label: string; on: string; icon: typeof CheckCircle2 }> = {
  APPROVED: { label: 'Approve', on: 'bg-emerald-600 text-white border-emerald-600', icon: CheckCircle2 },
  PARTIAL: { label: 'Partial', on: 'bg-amber-500 text-white border-amber-500', icon: HelpCircle },
  REJECTED: { label: 'Reject', on: 'bg-rose-600 text-white border-rose-600', icon: XCircle },
};

export default function InsurerPanel({ detail, policy, onUpdated }: Props) {
  const { catalog } = useCatalog();
  const [rows, setRows] = useState<Record<number, RowState>>(() =>
    Object.fromEntries(detail.billItems.map((i) => [i.id, { status: null, amount: '', reason: '' }])),
  );
  const [autoResult, setAutoResult] = useState<AutoCheckResult | null>(null);
  const [remarks, setRemarks] = useState(`Settled per ${policy.planName} terms.`);
  const [busy, setBusy] = useState<'auto' | 'settle' | 'verify' | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCategory, setVerifyCategory] = useState('');
  const [verifyNote, setVerifyNote] = useState('');

  const approvedFor = (item: BillItem): number => {
    const r = rows[item.id];
    if (!r?.status) return 0;
    if (r.status === 'APPROVED') return item.billedAmount;
    if (r.status === 'REJECTED') return 0;
    return round2(Math.min(Math.max(Number(r.amount) || 0, 0), item.billedAmount));
  };

  const totals = useMemo(() => {
    const billed = round2(detail.billItems.reduce((s, i) => s + i.billedAmount, 0));
    const approved = round2(detail.billItems.reduce((s, i) => s + approvedFor(i), 0));
    return { billed, approved, patient: round2(billed - approved) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, detail.billItems]);

  const undecided = detail.billItems.filter((i) => !rows[i.id]?.status).length;

  const decide = (item: BillItem, status: Decision) => {
    let amount = '';
    let reason = '';
    if (status === 'APPROVED') {
      amount = String(item.billedAmount);
      reason = COVERED;
    } else if (status === 'PARTIAL') {
      amount = String(afterCopay(item.billedAmount, policy.copayPercentage));
      reason = copayReason(policy.copayPercentage);
    } else {
      amount = '0';
      reason = item.category === 'PHARMACY' ? NON_MEDICAL : UNSUBSTANTIATED;
    }
    setRows((prev) => ({ ...prev, [item.id]: { status, amount, reason } }));
  };

  const patchRow = (id: number, patch: Partial<RowState>) => setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const handleAutoCheck = async () => {
    setBusy('auto');
    try {
      const result = await runAutoCheck(detail.id);
      setAutoResult(result);
      setRows(
        Object.fromEntries(
          result.suggestions.map((s) => [
            s.billItemId,
            { status: s.itemStatus === 'PENDING' ? null : (s.itemStatus as Decision), amount: String(s.approvedAmount), reason: s.decisionReason },
          ]),
        ),
      );
      toast.success(`Auto-check suggests ${formatCurrency(result.estimatedTotalApproved)} payout. Review before settling.`);
      if (detail.status === 'CLAIM_SUBMITTED') {
        // The first auto-check moves the claim to UNDER_REVIEW and logs a timeline event; pull the fresh case.
        onUpdated(await getCase(detail.id));
      }
      notifyCasesChanged();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSettle = async () => {
    if (undecided > 0) {
      toast.error(`Decide all items first (${undecided} remaining).`);
      return;
    }
    for (const item of detail.billItems) {
      const r = rows[item.id];
      if (r.status === 'PARTIAL') {
        const amt = Number(r.amount);
        if (!(amt >= 0) || amt >= item.billedAmount) {
          toast.error(`Partial amount for "${item.description}" must be below ${formatCurrency(item.billedAmount)}.`);
          return;
        }
      }
    }
    setBusy('settle');
    try {
      const updated = await settleClaim(detail.id, {
        insurerRemarks: remarks.trim(),
        decisions: detail.billItems.map((item) => {
          const r = rows[item.id];
          return {
            billItemId: item.id,
            itemStatus: r.status as Decision,
            approvedAmount: approvedFor(item),
            decisionReason: r.reason,
          };
        }),
      });
      toast.success(
        updated.status === 'REJECTED'
          ? `Claim ${updated.claim?.claimNumber} rejected.`
          : `Claim settled: ${formatCurrency(updated.claim?.totalApproved)} approved.`,
      );
      notifyCasesChanged();
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleVerify = async () => {
    if (!verifyCategory || !verifyNote.trim()) {
      toast.error('Choose a verification category and write a note.');
      return;
    }
    setBusy('verify');
    try {
      const updated = await requestVerification(detail.id, { verificationCategory: verifyCategory, note: verifyNote.trim() });
      toast.success('Verification requested. Case moved to Action Required.');
      setVerifyOpen(false);
      notifyCasesChanged();
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const verificationEvents: TimelineEvent[] = detail.timelineEvents.filter((e) => e.stageTitle.startsWith('Verification'));
  const coverageUsedPct = policy.coverageLimit > 0 ? (policy.utilizedAmount / policy.coverageLimit) * 100 : 0;

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-violet-50/60 px-5 py-4">
        <ShieldCheck className="h-5 w-5 text-violet-600" />
        <h3 className="font-semibold text-slate-900">Claim Adjudication Workspace</h3>
        <span className="text-xs text-slate-500">Claim {detail.claim?.claimNumber}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5">
        {/* Left pane: policy, clinical record, verification history */}
        <div className="space-y-4 border-b border-slate-200 bg-slate-50/60 p-5 lg:col-span-2 lg:border-b-0 lg:border-r">
          <PatientSnapshot patient={detail.patient} profile={detail.patientProfile} />
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{policy.providerName}</p>
                <p className="font-semibold text-slate-900">{policy.planName}</p>
                <p className="font-mono text-xs text-slate-500">{policy.policyNumber}</p>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${policy.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                {policy.active ? 'Active' : 'Expired'}
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div title="Sum insured: the most this policy pays in one policy year">
                <dt className="text-xs text-slate-500">Coverage limit (sum insured)</dt>
                <dd className="font-semibold">{formatCurrency(policy.coverageLimit)}</dd>
                <dd className="text-[11px] text-slate-400">{formatLakh(policy.coverageLimit)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Remaining</dt>
                <dd className="font-semibold text-emerald-700">{formatCurrency(policy.remainingCoverage)}</dd>
                <dd className="text-[11px] text-slate-400">{formatLakh(policy.remainingCoverage)}</dd>
              </div>
              <div><dt className="text-xs text-slate-500">Co-pay</dt><dd className="font-semibold">{policy.copayPercentage}%</dd></div>
              <div><dt className="text-xs text-slate-500">Deductible left</dt><dd className="font-semibold">{formatCurrency(policy.deductibleRemaining)}</dd></div>
            </dl>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full bg-teal-500" style={{ width: `${Math.min(coverageUsedPct, 100)}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{coverageUsedPct.toFixed(2)}% utilised · valid until {policy.validUntil}</p>
          </div>

          {detail.clinicalRecord && <ClinicalSummary record={detail.clinicalRecord} doctorName={detail.doctor?.fullName} compact />}

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <MessageSquareWarning className="h-4 w-4 text-amber-500" /> Verification History
            </p>
            {verificationEvents.length === 0 ? (
              <p className="text-sm text-slate-500">No verification requests on this claim.</p>
            ) : (
              <ul className="space-y-2">
                {verificationEvents.map((e) => (
                  <li key={e.id} className="text-sm">
                    <p className="font-medium text-slate-800">{e.stageTitle}</p>
                    <p className="text-slate-600">{e.description}</p>
                    <p className="text-xs text-slate-400">{e.actorName} · {formatDateTime(e.timestamp)}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Right pane: bill table */}
        <div className="p-5 lg:col-span-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary" onClick={handleAutoCheck} disabled={busy !== null}>
              {busy === 'auto' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Run Policy Auto-Check
            </button>
            <button type="button" className="btn-secondary" onClick={() => setVerifyOpen(true)} disabled={busy !== null}>
              <MessageSquareWarning className="h-4 w-4 text-amber-500" /> Request Verification
            </button>
          </div>

          {autoResult && (
            <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
              {autoResult.notes.map((n, i) => (
                <p key={i}>{n}</p>
              ))}
            </div>
          )}

          <ul className="mt-4 space-y-3">
            {detail.billItems.map((item) => {
              const r = rows[item.id];
              const suggestion = autoResult?.suggestions.find((s) => s.billItemId === item.id);
              return (
                <li key={item.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900">{item.description}</p>
                      <p className="text-xs text-slate-500">{titleCase(item.category)} · billed {formatCurrency(item.billedAmount)}</p>
                    </div>
                    <div className="flex gap-1">
                      {(Object.keys(PILL) as Decision[]).map((d) => {
                        const cfg = PILL[d];
                        const Icon = cfg.icon;
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => decide(item, d)}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                              r?.status === d ? cfg.on : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" /> {cfg.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {r?.status && (
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
                        <input
                          className="input pl-7 text-right"
                          type="number"
                          min="0"
                          step="0.01"
                          max={item.billedAmount}
                          value={r.status === 'PARTIAL' ? r.amount : String(approvedFor(item))}
                          disabled={r.status !== 'PARTIAL'}
                          onChange={(e) => patchRow(item.id, { amount: e.target.value })}
                          aria-label="Approved amount"
                        />
                      </div>
                      <select className="input sm:col-span-2" value={r.reason} onChange={(e) => patchRow(item.id, { reason: e.target.value })} aria-label="Reason code">
                        {catalog?.adjudicationReasons.map((reason) => (
                          <option key={reason} value={reason}>{reason}</option>
                        ))}
                        {r.reason && !catalog?.adjudicationReasons.includes(r.reason) && <option value={r.reason}>{r.reason}</option>}
                      </select>
                    </div>
                  )}
                  {suggestion && <p className="mt-2 text-xs text-slate-500">Auto-check: {suggestion.explanation}</p>}
                </li>
              );
            })}
          </ul>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div><p className="text-xs text-slate-500">Billed</p><p className="font-bold tabular-nums">{formatCurrency(totals.billed)}</p></div>
              <div><p className="text-xs text-emerald-700">Insurance payout</p><p className="font-bold tabular-nums text-emerald-700">{formatCurrency(totals.approved)}</p></div>
              <div><p className="text-xs text-amber-700">Patient balance</p><p className="font-bold tabular-nums text-amber-700">{formatCurrency(totals.patient)}</p></div>
            </div>
            <label className="label mt-4" htmlFor="remarks">Insurer Remarks</label>
            <textarea id="remarks" rows={2} className="input" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={2000} />
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{undecided > 0 ? `${undecided} item(s) still need a decision` : 'All items decided'}</span>
              <button type="button" className="btn-success" onClick={handleSettle} disabled={busy !== null || undecided > 0}>
                {busy === 'settle' ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                Approve &amp; Settle Claim
              </button>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        title="Request Verification"
        subtitle="The case moves to Action Required until the patient or billing desk responds."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setVerifyOpen(false)}>Cancel</button>
            <button type="button" className="btn-warning" onClick={handleVerify} disabled={busy === 'verify'}>
              {busy === 'verify' && <Loader2 className="h-4 w-4 animate-spin" />} Send Request
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="vcat">Verification Category</label>
            <select id="vcat" className="input" value={verifyCategory} onChange={(e) => setVerifyCategory(e.target.value)}>
              <option value="">Select category...</option>
              {catalog?.verificationCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="vnote">Note to patient / billing</label>
            <textarea
              id="vnote"
              rows={3}
              className="input"
              placeholder="e.g. Please provide the ABC Lab sample reference ID for the CBC panel."
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              maxLength={1000}
            />
          </div>
        </div>
      </Modal>
    </section>
  );
}
