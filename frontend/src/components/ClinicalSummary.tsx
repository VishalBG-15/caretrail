import { Lock, Stethoscope } from 'lucide-react';
import type { ClinicalRecord } from '../types';
import { formatDateTime } from '../utils/format';

export default function ClinicalSummary({ record, doctorName, compact = false }: { record: ClinicalRecord; doctorName?: string | null; compact?: boolean }) {
  return (
    <div className={compact ? 'rounded-lg border border-slate-200 bg-slate-50 p-4' : 'card p-5'}>
      <div className="mb-3 flex items-center gap-2">
        <Stethoscope className="h-5 w-5 text-teal-600" />
        <h3 className="font-semibold text-slate-900">Clinical Record</h3>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
          <Lock className="h-3 w-3" /> Locked
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="label">Diagnosis (ICD-10)</dt>
          <dd className="font-medium text-slate-900">
            <span className="mr-2 rounded bg-teal-50 px-1.5 py-0.5 font-mono text-xs text-teal-700">{record.diagnosisCode}</span>
            {record.diagnosisTitle}
          </dd>
        </div>
        <div>
          <dt className="label">Care Mode</dt>
          <dd className="font-medium text-slate-900">{record.careMode === 'OPD' ? 'OPD (Outpatient)' : 'Inpatient / Daycare'}</dd>
        </div>
        <div>
          <dt className="label">Medically Necessary</dt>
          <dd className={`font-medium ${record.medicallyNecessary ? 'text-emerald-700' : 'text-rose-600'}`}>{record.medicallyNecessary ? 'Yes' : 'No'}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="label">Ordered Procedures &amp; Tests</dt>
          <dd className="flex flex-wrap gap-1.5">
            {record.prescribedProcedures.length === 0 && <span className="text-slate-400">None</span>}
            {record.prescribedProcedures.map((p) => (
              <span key={p} className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">{p}</span>
            ))}
          </dd>
        </div>
        {!compact && record.medications && (
          <div className="sm:col-span-2">
            <dt className="label">Medications</dt>
            <dd className="text-slate-700">{record.medications}</dd>
          </div>
        )}
        {record.doctorNotes && (
          <div className="sm:col-span-2">
            <dt className="label">Doctor Notes</dt>
            <dd className="text-slate-700">{record.doctorNotes}</dd>
          </div>
        )}
      </dl>
      <p className="mt-3 text-xs text-slate-400">
        Logged {doctorName ? `by ${doctorName} ` : ''}on {formatDateTime(record.completedAt)}
      </p>
    </div>
  );
}
