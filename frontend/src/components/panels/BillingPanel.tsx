import { useMemo, useState } from 'react';
import { Calculator, Loader2, Plus, Receipt, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { submitBilling } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import { useCatalog } from '../../hooks/useCatalog';
import { BILL_CATEGORIES, type BillCategory, type CareCaseDetail } from '../../types';
import { estimateCoverage } from '../../utils/estimate';
import { formatCurrency, formatLakh, titleCase } from '../../utils/format';
import { notifyCasesChanged } from '../../utils/events';
import ClinicalSummary from '../ClinicalSummary';
import PatientSnapshot from '../PatientSnapshot';

interface Props {
  detail: CareCaseDetail;
  onUpdated: (detail: CareCaseDetail) => void;
}

interface Row {
  key: number;
  category: BillCategory;
  description: string;
  amount: string;
  custom: boolean;
}

let rowSeq = 0;

export default function BillingPanel({ detail, onUpdated }: Props) {
  const { catalog } = useCatalog();
  const [rows, setRows] = useState<Row[]>([]);
  const [tariffPick, setTariffPick] = useState('');
  const [saving, setSaving] = useState(false);
  const policy = detail.policy;

  const addTariff = (description: string) => {
    const item = catalog?.tariffItems.find((t) => t.description === description);
    if (!item) return;
    setRows((prev) => [...prev, { key: ++rowSeq, category: item.category, description: item.description, amount: String(item.defaultPrice), custom: false }]);
    setTariffPick('');
    toast.success(`Added ${item.description}`);
  };

  const addCustom = () => {
    setRows((prev) => [...prev, { key: ++rowSeq, category: 'PROCEDURE', description: '', amount: '', custom: true }]);
  };

  const update = (key: number, patch: Partial<Row>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: number) => setRows((prev) => prev.filter((r) => r.key !== key));

  const estimate = useMemo(
    () =>
      estimateCoverage(
        rows.map((r) => ({ description: r.description || 'Custom item', category: r.category, billedAmount: Number(r.amount) || 0 })),
        policy,
        detail.clinicalRecord?.medicallyNecessary ?? true,
      ),
    [rows, policy, detail.clinicalRecord?.medicallyNecessary],
  );

  const submit = async () => {
    if (rows.length === 0) {
      toast.error('Add at least one bill item.');
      return;
    }
    const invalid = rows.find((r) => !r.description.trim() || !(Number(r.amount) > 0));
    if (invalid) {
      toast.error('Every line needs a description and an amount greater than ₹0.');
      return;
    }
    setSaving(true);
    try {
      const updated = await submitBilling(detail.id, {
        items: rows.map((r) => ({ category: r.category, description: r.description.trim(), billedAmount: Number(Number(r.amount).toFixed(2)) })),
      });
      toast.success(
        policy
          ? `Claim ${updated.claim?.claimNumber ?? ''} submitted to ${policy.providerName}.`
          : `Self-pay bill ${updated.claim?.claimNumber ?? ''} issued to the patient.`,
      );
      notifyCasesChanged();
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-200 bg-indigo-50/60 px-5 py-4">
        <Receipt className="h-5 w-5 text-indigo-600" />
        <h3 className="font-semibold text-slate-900">Billing Desk · Build Itemised Bill</h3>
      </div>

      <div className="grid grid-cols-1 gap-5 p-5 xl:grid-cols-5">
        <div className="space-y-4 xl:col-span-3">
          <PatientSnapshot patient={detail.patient} profile={detail.patientProfile} />
          {detail.clinicalRecord &&<ClinicalSummary record={detail.clinicalRecord} doctorName={detail.doctor?.fullName} compact />}

          <div className="flex flex-col gap-2 sm:flex-row">
            <select className="input flex-1" value={tariffPick} onChange={(e) => addTariff(e.target.value)} aria-label="Tariff quick-add">
              <option value="">+ Quick-add from hospital tariff...</option>
              {catalog?.tariffItems.map((t) => (
                <option key={t.description} value={t.description}>
                  {t.description} · {titleCase(t.category)} · {formatCurrency(t.defaultPrice)}
                </option>
              ))}
            </select>
            <button type="button" className="btn-secondary" onClick={addCustom}>
              <Plus className="h-4 w-4" /> Add Custom Line Item
            </button>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              No line items yet. Ordered by the doctor: <span className="font-medium text-slate-700">{detail.clinicalRecord?.prescribedProcedures.join(', ') || 'none'}</span>
            </div>
          ) : (
            <ul className="space-y-2">
              {rows.map((row) => (
                <li key={row.key} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
                  <select
                    className="input w-40"
                    value={row.category}
                    onChange={(e) => update(row.key, { category: e.target.value as BillCategory })}
                    disabled={!row.custom}
                    aria-label="Category"
                  >
                    {BILL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{titleCase(c)}</option>
                    ))}
                  </select>
                  <input
                    className="input min-w-[10rem] flex-1"
                    placeholder="Description"
                    value={row.description}
                    onChange={(e) => update(row.key, { description: e.target.value })}
                    readOnly={!row.custom}
                  />
                  <div className="relative w-32">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">₹</span>
                    <input
                      className="input pl-7 text-right"
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.amount}
                      onChange={(e) => update(row.key, { amount: e.target.value })}
                      aria-label="Amount"
                    />
                  </div>
                  <button type="button" onClick={() => remove(row.key)} className="btn-secondary text-red-700" aria-label="Remove line">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Real-time out-of-pocket estimator */}
        <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4 xl:col-span-2">
          <div className="mb-3 flex items-center gap-2">
            <Calculator className="h-4 w-4 text-teal-600" />
            <h4 className="text-sm font-semibold text-slate-900">Estimated Insurance vs. Patient Co-pay</h4>
          </div>
          {policy ? (
            <p className="text-xs text-slate-500">
              {policy.planName} · {policy.copayPercentage}% co-pay · deductible left {formatCurrency(policy.deductibleRemaining)} · cover left{' '}
              {formatCurrency(policy.remainingCoverage)} ({formatLakh(policy.remainingCoverage)})
            </p>
          ) : (
            <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-800">
              No insurance on this visit: the full bill goes straight to the patient.
            </p>
          )}
          <ul className="mt-3 space-y-1.5 text-xs">
            {estimate.lines.map((l, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span className="truncate text-slate-600" title={l.note}>{l.description}</span>
                <span className="shrink-0 tabular-nums">
                  <span className="text-emerald-700">{formatCurrency(l.insurance)}</span>
                  <span className="text-slate-300"> / </span>
                  <span className="text-amber-700">{formatCurrency(l.patient)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-1 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between"><span className="text-slate-600">Total billed</span><span className="font-semibold tabular-nums">{formatCurrency(estimate.totalBilled)}</span></div>
            <div className="flex justify-between"><span className="text-emerald-700">Est. insurance</span><span className="font-semibold tabular-nums text-emerald-700">{formatCurrency(estimate.totalInsurance)}</span></div>
            <div className="flex justify-between"><span className="text-amber-700">Est. patient out-of-pocket</span><span className="font-semibold tabular-nums text-amber-700">{formatCurrency(estimate.totalPatient)}</span></div>
            {estimate.deductibleApplied > 0 && <p className="text-xs text-slate-500">Includes {formatCurrency(estimate.deductibleApplied)} towards the deductible.</p>}
          </div>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-slate-200">
            <div className="bg-emerald-500" style={{ width: `${estimate.totalBilled ? (estimate.totalInsurance / estimate.totalBilled) * 100 : 0}%` }} />
            <div className="bg-amber-400" style={{ width: `${estimate.totalBilled ? (estimate.totalPatient / estimate.totalBilled) * 100 : 0}%` }} />
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {policy ? 'Estimate only. Final amounts are set by the insurer at settlement.' : 'Self-pay: the patient pays the total shown.'}
          </p>
        </aside>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-4">
        <span className="text-sm text-slate-600">{rows.length} line item(s) · {formatCurrency(estimate.totalBilled)}</span>
        <button type="button" className="btn-primary" onClick={submit} disabled={saving || rows.length === 0}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {policy ? 'Submit Claim to Insurance' : 'Issue Self-pay Bill'}
        </button>
      </div>
    </section>
  );
}
