import { useState } from 'react';
import { Check, Loader2, Send, Stethoscope } from 'lucide-react';
import toast from 'react-hot-toast';
import { submitConsultation } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import { useCatalog } from '../../hooks/useCatalog';
import type { CareCaseDetail, CareMode } from '../../types';
import { notifyCasesChanged } from '../../utils/events';
import PatientSnapshot from '../PatientSnapshot';

interface Props {
  detail: CareCaseDetail;
  onUpdated: (detail: CareCaseDetail) => void;
}

export default function DoctorPanel({ detail, onUpdated }: Props) {
  const { catalog } = useCatalog();
  const [diagnosisCode, setDiagnosisCode] = useState('');
  const [procedures, setProcedures] = useState<string[]>([]);
  const [careMode, setCareMode] = useState<CareMode>('OPD');
  const [necessary, setNecessary] = useState(true);
  const [medications, setMedications] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleProcedure = (p: string) =>
    setProcedures((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));

  const submit = async () => {
    const diagnosis = catalog?.diagnoses.find((d) => d.code === diagnosisCode);
    if (!diagnosis) {
      toast.error('Select an ICD-10 diagnosis.');
      return;
    }
    if (!notes.trim()) {
      toast.error('Add clinical notes before forwarding.');
      return;
    }
    setSaving(true);
    try {
      const updated = await submitConsultation(detail.id, {
        diagnosisCode: diagnosis.code,
        diagnosisTitle: diagnosis.title,
        prescribedProcedures: procedures,
        careMode,
        medications: medications.trim(),
        doctorNotes: notes.trim(),
        medicallyNecessary: necessary,
      });
      toast.success(`Consultation locked. ${detail.caseCode} forwarded to billing.`);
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
      <div className="flex items-center gap-2 border-b border-slate-200 bg-teal-50/60 px-5 py-4">
        <Stethoscope className="h-5 w-5 text-teal-600" />
        <h3 className="font-semibold text-slate-900">Doctor Consultation</h3>
        <span className="ml-auto text-xs text-slate-500">Presenting: {detail.chiefComplaintTags.join(', ')}</span>
      </div>
      <div className="space-y-5 p-5">
        <PatientSnapshot patient={detail.patient} profile={detail.patientProfile} />
        <div>
          <label className="label" htmlFor="diagnosis">ICD-10 Diagnosis</label>
          <select id="diagnosis" className="input" value={diagnosisCode} onChange={(e) => setDiagnosisCode(e.target.value)}>
            <option value="">Select diagnosis...</option>
            {catalog?.diagnoses.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code} · {d.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="label">Ordered Procedures &amp; Tests</p>
          <div className="flex flex-wrap gap-2">
            {catalog?.procedures.map((p) => {
              const on = procedures.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggleProcedure(p)}
                  className={`chip ${on ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'}`}
                >
                  {on && <Check className="h-3.5 w-3.5" />}
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <p className="label">Care Mode</p>
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-1">
              {(['OPD', 'INPATIENT'] as CareMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCareMode(mode)}
                  className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${careMode === mode ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500'}`}
                >
                  {mode === 'OPD' ? 'OPD' : 'Inpatient'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="label">Medically Necessary</p>
            <button
              type="button"
              role="switch"
              aria-checked={necessary}
              onClick={() => setNecessary((v) => !v)}
              className="inline-flex items-center gap-3"
            >
              <span className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${necessary ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${necessary ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </span>
              <span className={`text-sm font-medium ${necessary ? 'text-emerald-700' : 'text-slate-500'}`}>{necessary ? 'Yes' : 'No'}</span>
            </button>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="meds">Medications</label>
          <input id="meds" className="input" placeholder="e.g. Paracetamol 650mg SOS" value={medications} onChange={(e) => setMedications(e.target.value)} maxLength={2000} />
        </div>
        <div>
          <label className="label" htmlFor="notes">Clinical Notes</label>
          <textarea id="notes" rows={3} className="input" placeholder="Findings, rationale for tests, plan..." value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} />
        </div>
      </div>
      <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-5 py-4">
        <button type="button" className="btn-primary" onClick={submit} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Complete &amp; Forward to Billing
        </button>
      </div>
    </section>
  );
}
