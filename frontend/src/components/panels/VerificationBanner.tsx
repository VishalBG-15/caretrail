import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { submitVerification } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import type { CareCaseDetail, Role } from '../../types';

interface Props {
  detail: CareCaseDetail;
  role: Role;
  onUpdated: (detail: CareCaseDetail) => void;
}

export default function VerificationBanner({ detail, role, onUpdated }: Props) {
  const [response, setResponse] = useState('');
  const [saving, setSaving] = useState(false);
  const canRespond = role === 'PATIENT' || role === 'BILLING';

  const submit = async () => {
    if (!response.trim()) {
      toast.error('Enter a reference ID or confirmation first.');
      return;
    }
    setSaving(true);
    try {
      const updated = await submitVerification(detail.id, { verificationResponse: response.trim() });
      toast.success('Verification submitted. Claim is back under insurer review.');
      setResponse('');
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 animate-soft-pulse items-center justify-center rounded-full bg-amber-500 text-white">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Action Required · Insurer Verification</p>
          <h3 className="mt-0.5 text-base font-semibold text-slate-900">{detail.verificationCategory}</h3>
          {detail.actionRequiredNote && <p className="mt-1 text-sm text-slate-700">“{detail.actionRequiredNote}”</p>}

          {canRespond ? (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                className="input flex-1"
                placeholder="e.g. Lab Ref #ABC-LAB-90412 verified and confirmed."
                value={response}
                onChange={(e) => setResponse(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
                maxLength={1000}
              />
              <button type="button" className="btn-warning" onClick={submit} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Submit Verification &amp; Resume Review
              </button>
            </div>
          ) : (
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-amber-800">
              <CheckCircle2 className="h-4 w-4" /> Waiting for the patient or hospital billing desk to respond.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
