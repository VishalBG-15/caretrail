import { useCatalog } from '../hooks/useCatalog';
import { GENDERS, type Gender, type PatientProfile, type PatientProfileRequest } from '../types';
import { genderLabel } from '../utils/format';

/** Editable form state for the patient profile (empty strings instead of nulls). */
export interface ProfileForm {
  dateOfBirth: string;
  gender: Gender | '';
  city: string;
  state: string;
  bloodGroup: string;
  allergies: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
}

export const EMPTY_PROFILE_FORM: ProfileForm = {
  dateOfBirth: '',
  gender: '',
  city: '',
  state: '',
  bloodGroup: '',
  allergies: '',
  emergencyContactName: '',
  emergencyContactRelation: '',
  emergencyContactPhone: '',
};

export function profileToForm(p: PatientProfile): ProfileForm {
  return {
    dateOfBirth: p.dateOfBirth ?? '',
    gender: p.gender ?? '',
    city: p.city ?? '',
    state: p.state ?? '',
    bloodGroup: p.bloodGroup ?? '',
    allergies: p.allergies ?? '',
    emergencyContactName: p.emergencyContactName ?? '',
    emergencyContactRelation: p.emergencyContactRelation ?? '',
    emergencyContactPhone: p.emergencyContactPhone ?? '',
  };
}

export function formToProfileRequest(f: ProfileForm): PatientProfileRequest {
  return {
    dateOfBirth: f.dateOfBirth || null,
    gender: f.gender || null,
    city: f.city.trim(),
    state: f.state.trim(),
    bloodGroup: f.bloodGroup || null,
    allergies: f.allergies.trim(),
    emergencyContactName: f.emergencyContactName.trim(),
    emergencyContactRelation: f.emergencyContactRelation.trim(),
    emergencyContactPhone: f.emergencyContactPhone.trim(),
  };
}

const today = () => new Date().toISOString().slice(0, 10);

/** Location, date of birth & gender, blood group & allergies, and emergency contact inputs. */
export default function ProfileFields({ value, onChange, idPrefix = 'pf' }: { value: ProfileForm; onChange: (next: ProfileForm) => void; idPrefix?: string }) {
  const { catalog } = useCatalog();
  const set = (patch: Partial<ProfileForm>) => onChange({ ...value, ...patch });
  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label className="label" htmlFor={id('city')}>City</label>
        <input id={id('city')} className="input" placeholder="e.g. Bengaluru" value={value.city} onChange={(e) => set({ city: e.target.value })} maxLength={80} />
      </div>
      <div>
        <label className="label" htmlFor={id('state')}>State</label>
        <input id={id('state')} className="input" placeholder="e.g. Karnataka" value={value.state} onChange={(e) => set({ state: e.target.value })} maxLength={80} />
      </div>
      <div>
        <label className="label" htmlFor={id('dob')}>Date of birth</label>
        <input id={id('dob')} type="date" max={today()} className="input" value={value.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} />
      </div>
      <div>
        <label className="label" htmlFor={id('gender')}>Gender</label>
        <select id={id('gender')} className="input" value={value.gender} onChange={(e) => set({ gender: e.target.value as Gender | '' })}>
          <option value="">Select...</option>
          {GENDERS.map((g) => (
            <option key={g} value={g}>{genderLabel(g)}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={id('blood')}>Blood group</label>
        <select id={id('blood')} className="input" value={value.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })}>
          <option value="">Not known</option>
          {catalog?.bloodGroups.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={id('allergies')}>Allergies</label>
        <input id={id('allergies')} className="input" placeholder="e.g. Penicillin, or None" value={value.allergies} onChange={(e) => set({ allergies: e.target.value })} maxLength={500} />
      </div>
      <div className="col-span-2 mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Emergency contact</div>
      <div>
        <label className="label" htmlFor={id('ec-name')}>Name</label>
        <input id={id('ec-name')} className="input" value={value.emergencyContactName} onChange={(e) => set({ emergencyContactName: e.target.value })} maxLength={120} />
      </div>
      <div>
        <label className="label" htmlFor={id('ec-rel')}>Relation</label>
        <input id={id('ec-rel')} className="input" placeholder="e.g. Spouse, Parent" value={value.emergencyContactRelation} onChange={(e) => set({ emergencyContactRelation: e.target.value })} maxLength={40} />
      </div>
      <div className="col-span-2">
        <label className="label" htmlFor={id('ec-phone')}>Phone</label>
        <input id={id('ec-phone')} className="input" placeholder="+91 ..." value={value.emergencyContactPhone} onChange={(e) => set({ emergencyContactPhone: e.target.value })} maxLength={20} />
      </div>
    </div>
  );
}
