import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { forgotPassword } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../hooks/useCatalog';
import type { Role } from '../types';
import { formatCurrency, formatLakh } from '../utils/format';
import ProfileFields, { EMPTY_PROFILE_FORM, formToProfileRequest, type ProfileForm } from '../components/ProfileFields';

const SIGNUP_ROLES: { role: Role; label: string }[] = [
  { role: 'PATIENT', label: 'Patient' },
  { role: 'DOCTOR', label: 'Doctor' },
  { role: 'BILLING', label: 'Billing' },
  { role: 'INSURER', label: 'Insurance Agent' },
];

function oneYearFromToday(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export default function LoginPage() {
  const { login, register } = useAuth();
  const { catalog } = useCatalog();
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [busy, setBusy] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');

  const [profile, setProfile] = useState<ProfileForm>(EMPTY_PROFILE_FORM);
  const [reg, setReg] = useState({
    role: 'PATIENT' as Role,
    fullName: '',
    email: '',
    password: '',
    phone: '',
    specialty: '',
    organisation: 'ABC Health Insurance',
    addPolicy: true,
    providerName: 'ABC Health Insurance',
    planName: 'ABC Silver Care',
    policyNumber: '',
    coverageLimit: '300000',
    copayPercentage: '10',
    deductibleRemaining: '0',
    validUntil: oneYearFromToday(),
  });

  const onLogin = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('login');
    await login(email.trim(), password);
    setBusy(null);
  };

  const onForgot = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('forgot');
    try {
      const res = await forgotPassword(forgotEmail.trim());
      toast.success(res.message, { duration: 8000 });
      setTab('login');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const onRegister = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('register');
    const isPatient = reg.role === 'PATIENT';
    const ok = await register({
      role: reg.role,
      fullName: reg.fullName.trim(),
      email: reg.email.trim(),
      password: reg.password,
      phone: reg.phone.trim() || undefined,
      specialty: reg.role === 'DOCTOR' ? reg.specialty : undefined,
      departmentOrOrg: reg.role === 'INSURER' ? reg.organisation.trim() : undefined,
      profile: isPatient ? formToProfileRequest(profile) : null,
      initialPolicy: isPatient && reg.addPolicy
        ? {
            providerName: reg.providerName.trim(),
            planName: reg.planName.trim(),
            policyNumber: reg.policyNumber.trim(),
            coverageLimit: Number(reg.coverageLimit),
            copayPercentage: Number(reg.copayPercentage),
            deductibleRemaining: Number(reg.deductibleRemaining) || 0,
            validUntil: reg.validUntil,
          }
        : null,
    });
    setBusy(null);
    // Staff are not logged in after sign-up (they wait for approval), so show the login form again.
    if (ok && !isPatient) {
      setEmail(reg.email.trim());
      setTab('login');
    }
  };

  const set = (patch: Partial<typeof reg>) => setReg((prev) => ({ ...prev, ...patch }));

  return (
    <div className="min-h-screen bg-gray-100">
      <div className="bg-blue-800 px-4 py-3 text-white">
        <span className="text-lg font-bold">CareTrail</span> <span className="text-sm text-blue-200">- ABC General Hospital</span>
      </div>
      <div className="mx-auto max-w-xl px-4 py-8">
        <h1>Patient Care &amp; Insurance Claim Tracker</h1>
        <p className="mt-1 text-sm text-gray-700">
          Sign in with your own account. Doctor, Billing and Insurance Agent sign-ups must be approved by the hospital admin.
        </p>

        <div className="card mt-4">
            <div className="flex gap-2 border-b border-gray-300 p-2">
              {(['login', 'register'] as const).map((t) => (
                <button key={t} type="button" onClick={() => setTab(t)} className={tab === t ? 'btn-primary' : 'btn-secondary'}>
                  {t === 'login' ? 'Login' : 'Register'}
                </button>
              ))}
            </div>

            {tab === 'login' ? (
              <form onSubmit={onLogin} className="space-y-4 p-6">
                <div>
                  <label className="label" htmlFor="email">Email</label>
                  <input id="email" type="email" required className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                </div>
                <div>
                  <label className="label" htmlFor="password">Password</label>
                  <input id="password" type="password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                </div>
                <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
                  {busy === 'login' && <Loader2 className="h-4 w-4 animate-spin" />} Sign In
                </button>
                <p className="text-sm">
                  <button type="button" className="text-blue-700 underline" onClick={() => setTab('forgot')}>
                    Forgot password?
                  </button>
                </p>
              </form>
            ) : tab === 'forgot' ? (
              <form onSubmit={onForgot} className="space-y-4 p-6">
                <p className="text-sm text-gray-700">
                  Enter your account email. The hospital admin will be asked to reset your password and will give you a
                  temporary password. After logging in with it you choose a new password.
                </p>
                <div>
                  <label className="label" htmlFor="femail">Email</label>
                  <input id="femail" type="email" required className="input" placeholder="you@example.com" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} autoComplete="email" />
                </div>
                <div className="flex gap-2">
                  <button type="submit" className="btn-primary" disabled={busy !== null}>
                    {busy === 'forgot' ? 'Sending...' : 'Ask Admin to Reset'}
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setTab('login')}>
                    Back to Login
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={onRegister} className="space-y-3 p-6">
                <div>
                  <p className="label">I am a</p>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-300 bg-slate-50 p-1 sm:grid-cols-4">
                    {SIGNUP_ROLES.map((r) => (
                      <button
                        key={r.role}
                        type="button"
                        onClick={() => set({ role: r.role })}
                        className={`rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                          reg.role === r.role ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="rname">Full name</label>
                    <input id="rname" required className="input" value={reg.fullName} onChange={(e) => set({ fullName: e.target.value })} />
                  </div>
                  <div>
                    <label className="label" htmlFor="remail">Email</label>
                    <input id="remail" type="email" required className="input" value={reg.email} onChange={(e) => set({ email: e.target.value })} autoComplete="email" />
                  </div>
                  <div>
                    <label className="label" htmlFor="rphone">Phone</label>
                    <input id="rphone" className="input" placeholder="+91 ..." value={reg.phone} onChange={(e) => set({ phone: e.target.value })} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="rpass">Password (min 8 chars)</label>
                    <input id="rpass" type="password" required minLength={8} className="input" value={reg.password} onChange={(e) => set({ password: e.target.value })} autoComplete="new-password" />
                  </div>
                </div>

                {reg.role !== 'PATIENT' && (
                  <div className="grid grid-cols-1 gap-3 border border-gray-300 bg-gray-50 p-3">
                    {reg.role === 'DOCTOR' && (
                      <div>
                        <label className="label" htmlFor="rspec">Specialty</label>
                        <select id="rspec" required className="input" value={reg.specialty} onChange={(e) => set({ specialty: e.target.value })}>
                          <option value="">Select specialty...</option>
                          {catalog?.specialties.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    )}
                    {reg.role === 'INSURER' && (
                      <div>
                        <label className="label" htmlFor="rorg">Insurance company</label>
                        <input id="rorg" required className="input" value={reg.organisation} onChange={(e) => set({ organisation: e.target.value })} />
                      </div>
                    )}
                    <p className="text-sm text-gray-700">
                      Staff accounts must be approved by the hospital admin. You can log in after the admin approves your sign-up.
                    </p>
                  </div>
                )}

                {reg.role === 'PATIENT' && (
                  <>
                    <p className="pt-2 text-sm font-semibold text-slate-700">About you</p>
                    <ProfileFields value={profile} onChange={setProfile} idPrefix="reg" />
                  </>
                )}

                {reg.role === 'PATIENT' && (
                  <div className="pt-2">
                    <p className="label">Health insurance</p>
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-300 bg-slate-50 p-1">
                      {[
                        { on: true, label: 'I have insurance' },
                        { on: false, label: "I don't have insurance" },
                      ].map((o) => (
                        <button
                          key={o.label}
                          type="button"
                          onClick={() => set({ addPolicy: o.on })}
                          className={`rounded-md px-2 py-1.5 text-xs font-semibold transition ${
                            reg.addPolicy === o.on ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    {!reg.addPolicy && (
                      <p className="mt-2 text-xs text-slate-500">
                        No problem. Your visits will be self-pay, and you can add a policy later from your dashboard.
                      </p>
                    )}
                  </div>
                )}

                {reg.role === 'PATIENT' && reg.addPolicy && (
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="col-span-2">
                      <label className="label" htmlFor="pprov">Provider</label>
                      <input id="pprov" required className="input" value={reg.providerName} onChange={(e) => set({ providerName: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="pplan">Plan name</label>
                      <input id="pplan" required className="input" value={reg.planName} onChange={(e) => set({ planName: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="pnum">Policy number</label>
                      <input id="pnum" required className="input" placeholder="POL-..." value={reg.policyNumber} onChange={(e) => set({ policyNumber: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="plimit">Coverage limit / sum insured (₹)</label>
                      <input id="plimit" type="number" min="1000" required className="input" value={reg.coverageLimit} onChange={(e) => set({ coverageLimit: e.target.value })} />
                      {Number(reg.coverageLimit) > 0 && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          {formatCurrency(Number(reg.coverageLimit))} = {formatLakh(Number(reg.coverageLimit))}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="label" htmlFor="pcopay">Co-pay %</label>
                      <input id="pcopay" type="number" min="0" max="100" required className="input" value={reg.copayPercentage} onChange={(e) => set({ copayPercentage: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="pded">Deductible (₹)</label>
                      <input id="pded" type="number" min="0" className="input" value={reg.deductibleRemaining} onChange={(e) => set({ deductibleRemaining: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor="pvalid">Valid until</label>
                      <input id="pvalid" type="date" required className="input" value={reg.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
                    </div>
                  </div>
                )}

                <button type="submit" className="btn-primary w-full" disabled={busy !== null}>
                  {busy === 'register' && <Loader2 className="h-4 w-4 animate-spin" />} Create{' '}
                  {SIGNUP_ROLES.find((r) => r.role === reg.role)?.label} Account
                </button>
              </form>
            )}
        </div>
      </div>
    </div>
  );
}
