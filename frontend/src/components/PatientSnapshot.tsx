import { AlertTriangle, Droplet, Phone, UserRound } from 'lucide-react';
import type { PatientProfile, UserSummary } from '../types';
import { formatDate, patientSnapshot } from '../utils/format';

/** Compact patient card for staff screens: demographics, blood group, allergies, emergency contact. */
export default function PatientSnapshot({ patient, profile }: { patient: UserSummary; profile: PatientProfile }) {
  const summary = patientSnapshot(profile.age, profile.gender, profile.city);
  const hasAllergies = profile.allergies && !/^(none|nil|no|nka|nkda)$/i.test(profile.allergies.trim());
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700">
          <UserRound className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{patient.fullName}</p>
          <p className="text-xs text-slate-500">
            {summary || 'Profile not filled in yet'}
            {profile.state ? `, ${profile.state}` : ''}
            {profile.dateOfBirth ? ` · born ${formatDate(profile.dateOfBirth)}` : ''}
          </p>
        </div>
        {profile.bloodGroup && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200">
            <Droplet className="h-3 w-3" /> {profile.bloodGroup}
          </span>
        )}
      </div>
      {hasAllergies && (
        <p className="mt-3 flex items-start gap-1.5 rounded-md bg-rose-50 px-2.5 py-1.5 text-sm font-medium text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Allergies: {profile.allergies}
        </p>
      )}
      {profile.emergencyContactName && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
          <Phone className="h-3.5 w-3.5" /> Emergency: {profile.emergencyContactName}
          {profile.emergencyContactRelation ? ` (${profile.emergencyContactRelation})` : ''}
          {profile.emergencyContactPhone ? ` · ${profile.emergencyContactPhone}` : ''}
        </p>
      )}
    </div>
  );
}
