import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck, ShieldOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { changeCasePolicy, getMyPolicies } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import type { CareCaseDetail, Policy } from '../types';
import { formatCurrency, formatLakh } from '../utils/format';

const SELF_PAY = 'self-pay';

/** Lets the patient attach a policy to a visit (or go self-pay) until the bill is issued. */
export default function InsuranceChoiceCard({ detail, onUpdated }: { detail: CareCaseDetail; onUpdated: (d: CareCaseDetail) => void }) {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [choice, setChoice] = useState<string>(detail.policy ? String(detail.policy.id) : SELF_PAY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyPolicies()
      .then((all) => setPolicies(all.filter((p) => p.active)))
      .catch((err) => toast.error(getErrorMessage(err, 'Could not load your policies')));
  }, []);

  useEffect(() => {
    setChoice(detail.policy ? String(detail.policy.id) : SELF_PAY);
  }, [detail.policy]);

  const current = detail.policy ? String(detail.policy.id) : SELF_PAY;

  const save = async () => {
    setSaving(true);
    try {
      const updated = await changeCasePolicy(detail.id, { policyId: choice === SELF_PAY ? null : Number(choice) });
      toast.success(updated.policy ? `${updated.policy.planName} attached to this visit.` : 'Visit switched to self-pay.');
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`card p-5 ${detail.selfPay ? 'border-amber-300' : ''}`}>
      <div className="flex items-center gap-2">
        {detail.selfPay ? <ShieldOff className="h-5 w-5 text-amber-500" /> : <ShieldCheck className="h-5 w-5 text-teal-600" />}
        <h3 className="font-semibold text-slate-900">Insurance for this visit</h3>
        <span
          className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            detail.selfPay ? 'bg-amber-50 text-amber-700' : 'bg-teal-50 text-teal-700'
          }`}
        >
          {detail.selfPay ? 'Self-pay' : detail.policy?.planName}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        {detail.selfPay
          ? 'No insurance is attached, so the full bill will come to you. You can still attach a policy before the bill is issued.'
          : 'You can switch to another policy, or to self-pay, until the billing desk issues the bill.'}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <select className="input flex-1" value={choice} onChange={(e) => setChoice(e.target.value)} aria-label="Insurance for this visit">
          <option value={SELF_PAY}>No insurance (self-pay)</option>
          {policies.map((p) => (
            <option key={p.id} value={p.id}>
              {p.planName} · {p.copayPercentage}% co-pay · {formatCurrency(p.remainingCoverage)} ({formatLakh(p.remainingCoverage)}) cover left
            </option>
          ))}
        </select>
        <button type="button" className="btn-primary" onClick={save} disabled={saving || choice === current}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
        </button>
      </div>
    </section>
  );
}
