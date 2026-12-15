import { useEffect, useState } from 'react';
import { Droplet, Loader2, MapPin, Pencil, Phone, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { getMyProfile, updateMyProfile } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import type { PatientProfile, UserSummary } from '../types';
import { formatDate, genderLabel } from '../utils/format';
import Modal from './Modal';
import ProfileFields, { formToProfileRequest, profileToForm, type ProfileForm } from './ProfileFields';

/** Patient dashboard card showing personal details, with an edit modal. */
export default function MyProfileCard({ user }: { user: UserSummary }) {
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyProfile()
      .then(setProfile)
      .catch((err) => toast.error(getErrorMessage(err, 'Could not load your profile')));
  }, []);

  const openEditor = () => {
    if (!profile) return;
    setForm(profileToForm(profile));
    setEditing(true);
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const updated = await updateMyProfile(formToProfileRequest(form));
      setProfile(updated);
      setEditing(false);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return <div className="card h-28 animate-pulse bg-slate-100" />;
  }

  const location = [profile.city, profile.state].filter(Boolean).join(', ');
  const empty = !location && !profile.dateOfBirth && !profile.gender && !profile.bloodGroup;

  return (
    <section className="card p-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-700">
          <UserRound className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">My Profile</p>
          <p className="font-semibold text-slate-900">{user.fullName}</p>
          {empty ? (
            <p className="text-sm text-slate-500">Add your location, date of birth, blood group and an emergency contact.</p>
          ) : (
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-slate-400" />{location}</span>}
              {(profile.age != null || profile.gender) && (
                <span>
                  {profile.age != null ? `${profile.age} yrs` : ''}
                  {profile.age != null && profile.gender ? ' · ' : ''}
                  {genderLabel(profile.gender)}
                  {profile.dateOfBirth ? ` (born ${formatDate(profile.dateOfBirth)})` : ''}
                </span>
              )}
              {profile.bloodGroup && <span className="inline-flex items-center gap-1"><Droplet className="h-3.5 w-3.5 text-rose-500" />{profile.bloodGroup}</span>}
              {profile.allergies && <span>Allergies: {profile.allergies}</span>}
              {profile.emergencyContactName && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {profile.emergencyContactName}
                  {profile.emergencyContactRelation ? ` (${profile.emergencyContactRelation})` : ''}
                  {profile.emergencyContactPhone ? ` ${profile.emergencyContactPhone}` : ''}
                </span>
              )}
            </div>
          )}
        </div>
        <button type="button" className="btn-secondary py-1.5" onClick={openEditor}>
          <Pencil className="h-4 w-4" /> Edit
        </button>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit My Profile"
        subtitle="Doctors see your blood group and allergies; the emergency contact is used if you cannot be reached."
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
            <button type="button" className="btn-primary" onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Profile
            </button>
          </>
        }
      >
        {form && <ProfileFields value={form} onChange={setForm} idPrefix="edit" />}
      </Modal>
    </section>
  );
}
