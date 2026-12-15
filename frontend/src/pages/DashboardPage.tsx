import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  BedDouble,
  ClipboardList,
  Clock,
  FileCheck2,
  HeartPulse,
  Inbox,
  IndianRupee,
  Loader2,
  Receipt,
  ShieldCheck,
  Stethoscope,
  Wallet,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { addPolicy, createCase, getDoctors, getDoctorSlots, getMyPolicies, listCases } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCatalog } from '../hooks/useCatalog';
import type { CareCaseSummary, Doctor, Policy, Role, Slot } from '../types';
import { formatCurrency, formatDate, formatDateTime, formatLakh, patientSnapshot, timeAgo } from '../utils/format';
import { isClosed, nextActionLabel, ROLE_LABEL } from '../utils/status';
import { notifyCasesChanged } from '../utils/events';
import { PaymentPill, StatusPill } from '../components/StatusPill';
import Modal from '../components/Modal';
import MyProfileCard from '../components/MyProfileCard';
import CareTeamCard from '../components/CareTeamCard';

const SELF_PAY = 'self-pay';

type Filter = 'ALL' | 'ACTION' | 'PROGRESS' | 'SETTLED';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTION', label: 'Action Required' },
  { key: 'PROGRESS', label: 'In Progress' },
  { key: 'SETTLED', label: 'Settled' },
];

interface Kpi {
  label: string;
  value: string;
  hint: string;
  icon: typeof Inbox;
  tone: string;
}

function sum(values: (number | null)[]): number {
  return values.reduce<number>((s, v) => s + (v ?? 0), 0);
}

function buildKpis(role: Role, cases: CareCaseSummary[]): Kpi[] {
  const open = cases.filter((c) => !isClosed(c.status));
  const mine = cases.filter((c) => c.awaitingMyAction);
  switch (role) {
    case 'PATIENT':
      return [
        { label: 'Active Visits', value: String(open.length), hint: 'Visits still in progress', icon: HeartPulse, tone: 'bg-teal-50 text-teal-600' },
        { label: 'Action Required', value: String(mine.length), hint: 'Verifications or balances', icon: AlertTriangle, tone: 'bg-amber-50 text-amber-600' },
        { label: 'Insurance Paid', value: formatCurrency(sum(cases.map((c) => c.totalApproved))), hint: 'Across settled claims', icon: ShieldCheck, tone: 'bg-emerald-50 text-emerald-600' },
        {
          label: 'Balance Due',
          value: formatCurrency(sum(cases.filter((c) => c.paymentStatus === 'BALANCE_DUE').map((c) => c.patientPayable))),
          hint: 'Your out-of-pocket share',
          icon: Wallet,
          tone: 'bg-rose-50 text-rose-600',
        },
      ];
    case 'DOCTOR':
      return [
        { label: 'Consultation Queue', value: String(cases.filter((c) => c.status === 'CONSULTATION_PENDING').length), hint: 'Patients waiting', icon: Stethoscope, tone: 'bg-teal-50 text-teal-600' },
        { label: 'Consultations Logged', value: String(cases.filter((c) => c.status !== 'CONSULTATION_PENDING').length), hint: 'Clinical records locked', icon: FileCheck2, tone: 'bg-emerald-50 text-emerald-600' },
        { label: 'Inpatient / Daycare', value: String(cases.filter((c) => c.careMode === 'INPATIENT').length), hint: 'Admitted cases', icon: BedDouble, tone: 'bg-indigo-50 text-indigo-600' },
        { label: 'Total Cases', value: String(cases.length), hint: 'ABC General Hospital', icon: ClipboardList, tone: 'bg-slate-100 text-slate-600' },
      ];
    case 'BILLING':
      return [
        { label: 'Bills to Prepare', value: String(cases.filter((c) => c.status === 'BILLING_PENDING').length), hint: 'Consultations awaiting a bill', icon: Receipt, tone: 'bg-indigo-50 text-indigo-600' },
        { label: 'Verification Queries', value: String(cases.filter((c) => c.status === 'ACTION_REQUIRED').length), hint: 'Insurer asked for details', icon: AlertTriangle, tone: 'bg-amber-50 text-amber-600' },
        { label: 'Claims Submitted', value: String(cases.filter((c) => c.claimNumber).length), hint: 'Sent to insurers', icon: FileCheck2, tone: 'bg-teal-50 text-teal-600' },
        { label: 'Total Billed', value: formatCurrency(sum(cases.map((c) => c.totalBilled))), hint: 'All submitted bills', icon: IndianRupee, tone: 'bg-slate-100 text-slate-600' },
      ];
    case 'INSURER':
      return [
        { label: 'Claims to Review', value: String(mine.length), hint: 'Submitted or under review', icon: ShieldCheck, tone: 'bg-violet-50 text-violet-600' },
        { label: 'Awaiting Verification', value: String(cases.filter((c) => c.status === 'ACTION_REQUIRED').length), hint: 'Pending patient / billing reply', icon: Clock, tone: 'bg-amber-50 text-amber-600' },
        { label: 'Settled Claims', value: String(cases.filter((c) => c.status === 'SETTLED').length), hint: 'Adjudication complete', icon: BadgeCheck, tone: 'bg-emerald-50 text-emerald-600' },
        { label: 'Total Paid Out', value: formatCurrency(sum(cases.map((c) => c.totalApproved))), hint: 'Approved across claims', icon: IndianRupee, tone: 'bg-slate-100 text-slate-600' },
      ];
    case 'ADMIN':
      return [];
  }
}

const ROLE_SUBTITLE: Record<Role, string> = {
  PATIENT: 'Your visits, claims and balances at ABC General Hospital.',
  DOCTOR: 'Your consultation queue at ABC General Hospital.',
  BILLING: 'Itemised bills and insurance claims for ABC General Hospital.',
  INSURER: 'Claims from ABC General Hospital awaiting adjudication.',
  ADMIN: 'Manage the users of ABC General Hospital.',
};

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [cases, setCases] = useState<CareCaseSummary[] | null>(null);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [visitOpen, setVisitOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const role = user!.role;

  const load = useCallback(async () => {
    try {
      const [caseList, policyList] = await Promise.all([listCases(), role === 'PATIENT' ? getMyPolicies() : Promise.resolve([])]);
      setCases(caseList);
      setPolicies(policyList);
    } catch (err) {
      setCases([]);
      toast.error(getErrorMessage(err, 'Could not load cases'));
    }
  }, [role]);

  useEffect(() => {
    setCases(null);
    setFilter('ALL');
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!cases) return [];
    switch (filter) {
      case 'ACTION':
        return cases.filter((c) => c.awaitingMyAction);
      case 'PROGRESS':
        return cases.filter((c) => !isClosed(c.status));
      case 'SETTLED':
        return cases.filter((c) => isClosed(c.status));
      default:
        return cases;
    }
  }, [cases, filter]);

  const counts: Record<Filter, number> = useMemo(
    () => ({
      ALL: cases?.length ?? 0,
      ACTION: cases?.filter((c) => c.awaitingMyAction).length ?? 0,
      PROGRESS: cases?.filter((c) => !isClosed(c.status)).length ?? 0,
      SETTLED: cases?.filter((c) => isClosed(c.status)).length ?? 0,
    }),
    [cases],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1>{ROLE_LABEL[role]} Dashboard</h1>
        <p className="text-sm text-gray-700">
          Welcome, {user!.fullName}. {ROLE_SUBTITLE[role]}
        </p>
        {role === 'PATIENT' && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => setVisitOpen(true)}>
              + Book Appointment
            </button>
            <button type="button" className="btn-secondary" onClick={() => setPolicyOpen(true)}>
              + Add Insurance Policy
            </button>
          </div>
        )}
      </div>

      {/* Summary numbers */}
      {cases === null ? (
        <p>Loading...</p>
      ) : (
        <table>
          <thead>
            <tr>
              {buildKpis(role, cases).map((k) => (
                <th key={k.label}>{k.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {buildKpis(role, cases).map((k) => (
                <td key={k.label} className="text-lg font-bold">
                  {k.value}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      )}

      {role === 'PATIENT' ? <MyProfileCard user={user!} /> : <CareTeamCard currentUserId={user!.id} />}

      {/* Patient policies */}
      {role === 'PATIENT' && policies.length > 0 && (
        <section>
          <h2 className="mb-2">My Insurance Policies</h2>
          <p className="mb-2 text-sm text-gray-700">
            Sum insured = the most the policy pays in one policy year. 1 lakh = ₹1,00,000.
          </p>
          <table>
            <thead>
              <tr>
                <th>Insurance Company</th>
                <th>Plan</th>
                <th>Policy No.</th>
                <th>Sum Insured</th>
                <th>Used</th>
                <th>Remaining</th>
                <th>Co-pay</th>
                <th>Deductible</th>
                <th>Valid Until</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p) => (
                <tr key={p.id}>
                  <td>{p.providerName}</td>
                  <td>{p.planName}</td>
                  <td>{p.policyNumber}</td>
                  <td>
                    {formatCurrency(p.coverageLimit)} ({formatLakh(p.coverageLimit)})
                  </td>
                  <td>{formatCurrency(p.utilizedAmount)}</td>
                  <td>
                    {formatCurrency(p.remainingCoverage)} ({formatLakh(p.remainingCoverage)})
                  </td>
                  <td>{p.copayPercentage}%</td>
                  <td>{formatCurrency(p.deductibleRemaining)}</td>
                  <td className={p.active ? '' : 'text-red-700'}>
                    {formatDate(p.validUntil)}
                    {p.active ? '' : ' (expired)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Filter tabs */}
      <h2>Cases</h2>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={filter === f.key ? 'btn-primary' : 'btn-secondary'}
          >
            {f.label} ({counts[f.key]})
          </button>
        ))}
      </div>

      {/* Case cards */}
      {cases === null ? (
        <p>Loading cases...</p>
      ) : filtered.length === 0 ? (
        <div className="card p-4">
          <p>{filter === 'ACTION' ? 'Nothing needs your attention.' : 'No cases found.'}</p>
          {role === 'PATIENT' && filter === 'ALL' && (
            <button type="button" className="btn-primary mt-2" onClick={() => setVisitOpen(true)}>
              + Book Appointment
            </button>
          )}
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Case No.</th>
              {role !== 'PATIENT' && <th>Patient</th>}
              <th>Doctor / Appointment</th>
              <th>Insurance</th>
              <th>Symptoms</th>
              <th>Diagnosis</th>
              <th>Status</th>
              <th>Billed</th>
              <th>Insurance Paid</th>
              <th>Patient Pays</th>
              <th>Last Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c.id} className={c.awaitingMyAction ? 'bg-yellow-50' : ''}>
                <td className="font-bold">{c.caseCode}</td>
                {role !== 'PATIENT' && (
                  <td>
                    {c.patientName}
                    {patientSnapshot(c.patientAge, c.patientGender, c.patientCity) && (
                      <div className="text-xs text-gray-600">{patientSnapshot(c.patientAge, c.patientGender, c.patientCity)}</div>
                    )}
                  </td>
                )}
                <td>
                  {c.doctorName ?? 'Unassigned'}
                  {c.doctorSpecialty && <div className="text-xs text-gray-600">{c.doctorSpecialty}</div>}
                  <div className="text-xs text-gray-600">{c.appointmentAt ? formatDateTime(c.appointmentAt) : 'Walk-in'}</div>
                </td>
                <td>{c.selfPay ? 'Self-pay (no insurance)' : c.policyPlanName}</td>
                <td>{c.chiefComplaintTags.join(', ')}</td>
                <td>{c.diagnosisTitle ? `${c.diagnosisCode} - ${c.diagnosisTitle}` : 'Pending'}</td>
                <td>
                  <StatusPill status={c.status} />
                  {c.paymentStatus && c.paymentStatus !== 'AWAITING_SETTLEMENT' && (
                    <div className="mt-1">
                      <PaymentPill status={c.paymentStatus} />
                    </div>
                  )}
                </td>
                <td>{c.totalBilled !== null ? formatCurrency(c.totalBilled) : '-'}</td>
                <td>{isClosed(c.status) ? formatCurrency(c.totalApproved) : '-'}</td>
                <td>{isClosed(c.status) ? formatCurrency(c.patientPayable) : '-'}</td>
                <td>{timeAgo(c.updatedAt)}</td>
                <td>
                  <button
                    type="button"
                    onClick={() => navigate(`/cases/${c.id}`)}
                    className={c.awaitingMyAction ? 'btn-primary' : 'btn-secondary'}
                  >
                    {nextActionLabel(role, c.status, c.paymentStatus, c.awaitingMyAction)}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {role === 'PATIENT' && (
        <>
          <NewVisitModal
            open={visitOpen}
            policies={policies}
            onClose={() => setVisitOpen(false)}
            onCreated={(id) => {
              setVisitOpen(false);
              notifyCasesChanged();
              navigate(`/cases/${id}`);
            }}
            onAddPolicy={() => {
              setVisitOpen(false);
              setPolicyOpen(true);
            }}
          />
          <AddPolicyModal
            open={policyOpen}
            onClose={() => setPolicyOpen(false)}
            onAdded={(p) => {
              setPolicies((prev) => [...prev, p]);
              setPolicyOpen(false);
            }}
          />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- modals

/** yyyy-MM-dd in the browser's own time zone (toISOString would use UTC and can be a day off). */
function localDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** "14:30" becomes "2:30 PM". */
function slotLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Book an appointment: pick a doctor, a date and a free time slot, then insurance and symptoms. */
function NewVisitModal({
  open,
  policies,
  onClose,
  onCreated,
  onAddPolicy,
}: {
  open: boolean;
  policies: Policy[];
  onClose: () => void;
  onCreated: (caseId: number) => void;
  onAddPolicy: () => void;
}) {
  const { catalog } = useCatalog();
  const activePolicies = policies.filter((p) => p.active);
  /** 'self-pay' or a policy id */
  const [choice, setChoice] = useState<string>(SELF_PAY);
  const [tags, setTags] = useState<string[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [doctorId, setDoctorId] = useState<number | ''>('');
  const [date, setDate] = useState(localDate(0));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);

  // Reset the form and load the doctors each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setTags([]);
    setTime('');
    setDate(localDate(0));
    setChoice(activePolicies[0] ? String(activePolicies[0].id) : SELF_PAY);
    getDoctors()
      .then((list) => {
        setDoctors(list);
        setDoctorId(list[0]?.id ?? '');
      })
      .catch((err) => toast.error(getErrorMessage(err, 'Could not load doctors')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Load the free and taken slots whenever the doctor or the date changes.
  useEffect(() => {
    if (!open || !doctorId || !date) return;
    let active = true;
    setSlots(null);
    setTime('');
    getDoctorSlots(doctorId, date)
      .then((list) => {
        if (active) setSlots(list);
      })
      .catch((err) => {
        if (active) {
          setSlots([]);
          toast.error(getErrorMessage(err, 'Could not load time slots'));
        }
      });
    return () => {
      active = false;
    };
  }, [open, doctorId, date]);

  const toggle = (t: string) => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  const selected = activePolicies.find((p) => String(p.id) === choice);
  const freeSlots = slots?.filter((s) => s.available).length ?? 0;

  const submit = async () => {
    if (!doctorId) {
      toast.error('Choose a doctor.');
      return;
    }
    if (!time) {
      toast.error('Choose a time slot.');
      return;
    }
    if (tags.length === 0) {
      toast.error('Select at least one symptom.');
      return;
    }
    setSaving(true);
    try {
      const created = await createCase({
        policyId: choice === SELF_PAY ? null : Number(choice),
        chiefComplaintTags: tags,
        doctorId: Number(doctorId),
        appointmentDate: date,
        appointmentTime: time,
      });
      toast.success(
        `Appointment ${created.caseCode} booked with ${created.doctor?.fullName ?? 'the doctor'} on ${formatDateTime(created.appointmentAt)}${
          created.selfPay ? ' (self-pay)' : ''
        }.`,
      );
      onCreated(created.id);
    } catch (err) {
      toast.error(getErrorMessage(err));
      // The slot may have just been taken by someone else: show the latest slots.
      if (doctorId) getDoctorSlots(doctorId, date).then(setSlots).catch(() => undefined);
      setTime('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Book an Appointment"
      subtitle={`Hospital: ${catalog?.hospitalName ?? 'ABC General Hospital'}`}
      size="lg"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={saving || doctors.length === 0}>
            {saving ? 'Booking...' : 'Book Appointment'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="bk-doctor">Doctor</label>
            <select id="bk-doctor" className="input" value={doctorId} onChange={(e) => setDoctorId(Number(e.target.value))}>
              {doctors.length === 0 && <option value="">No doctors available</option>}
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.specialty})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="bk-date">Date</label>
            <input
              id="bk-date"
              type="date"
              className="input"
              min={localDate(0)}
              max={localDate(catalog?.maxBookingDaysAhead ?? 30)}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <p className="label">Time slot {slots ? `(${freeSlots} free)` : ''}</p>
          {slots === null ? (
            <p className="text-sm text-gray-600">Loading time slots...</p>
          ) : freeSlots === 0 ? (
            <p className="border border-orange-400 bg-orange-50 p-2 text-sm text-orange-800">
              No free slots for this doctor on this date. Choose another date or doctor.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {slots.map((s) => (
                <button
                  key={s.time}
                  type="button"
                  disabled={!s.available}
                  onClick={() => setTime(s.time)}
                  title={s.available ? 'Free' : 'Not available'}
                  className={
                    time === s.time
                      ? 'btn-primary'
                      : s.available
                        ? 'btn-secondary'
                        : 'btn border-gray-300 bg-gray-200 text-gray-400 line-through'
                  }
                >
                  {slotLabel(s.time)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="label" htmlFor="policy">Insurance</label>
          <select id="policy" className="input" value={choice} onChange={(e) => setChoice(e.target.value)}>
            {activePolicies.map((p) => (
              <option key={p.id} value={p.id}>
                {p.planName} · {p.copayPercentage}% co-pay · {formatCurrency(p.remainingCoverage)} ({formatLakh(p.remainingCoverage)}) cover left
              </option>
            ))}
            <option value={SELF_PAY}>No insurance (self-pay)</option>
          </select>
          {selected ? (
            <p className="mt-1 text-xs text-gray-600">
              {selected.providerName}: you pay {selected.copayPercentage}% of eligible charges
              {selected.deductibleRemaining > 0 ? ` after a ${formatCurrency(selected.deductibleRemaining)} deductible` : ''}.
            </p>
          ) : (
            <p className="mt-1 bg-orange-50 px-2 py-1.5 text-xs text-orange-800">
              Self-pay: the full bill comes to you. You can still attach a policy from the visit page before the bill is issued
              {activePolicies.length === 0 && (
                <>
                  , or{' '}
                  <button type="button" className="font-bold underline" onClick={onAddPolicy}>add a policy now</button>
                </>
              )}
              .
            </p>
          )}
        </div>

        <div>
          <p className="label">What brings you in?</p>
          <div className="flex flex-wrap gap-2">
            {catalog?.symptomTags.map((t) => {
              const on = tags.includes(t);
              return (
                <button key={t} type="button" onClick={() => toggle(t)} className={on ? 'btn-primary' : 'btn-secondary'}>
                  {on ? '✓ ' : ''}
                  {t}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function AddPolicyModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (p: Policy) => void }) {
  const blank = () => ({
    providerName: '',
    planName: '',
    policyNumber: '',
    coverageLimit: '300000',
    copayPercentage: '20',
    deductibleRemaining: '0',
    validUntil: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
  });
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm(blank());
  }, [open]);

  const set = (patch: Partial<ReturnType<typeof blank>>) => setForm((prev) => ({ ...prev, ...patch }));

  const submit = async () => {
    if (!form.providerName.trim() || !form.planName.trim() || !form.policyNumber.trim()) {
      toast.error('Provider, plan name and policy number are required.');
      return;
    }
    setSaving(true);
    try {
      const created = await addPolicy({
        providerName: form.providerName.trim(),
        planName: form.planName.trim(),
        policyNumber: form.policyNumber.trim(),
        coverageLimit: Number(form.coverageLimit),
        copayPercentage: Number(form.copayPercentage),
        deductibleRemaining: Number(form.deductibleRemaining) || 0,
        validUntil: form.validUntil,
      });
      toast.success(`${created.planName} added`);
      onAdded(created);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Insurance Policy"
      subtitle="Compare plans side by side, e.g. a 10% vs. 20% co-pay plan."
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Add Policy
          </button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor="ap-prov">Provider</label>
          <input id="ap-prov" className="input" placeholder="e.g. ABC Health Insurance" value={form.providerName} onChange={(e) => set({ providerName: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ap-plan">Plan name</label>
          <input id="ap-plan" className="input" value={form.planName} onChange={(e) => set({ planName: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ap-num">Policy number</label>
          <input id="ap-num" className="input" placeholder="POL-..." value={form.policyNumber} onChange={(e) => set({ policyNumber: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ap-limit">Coverage limit / sum insured (₹)</label>
          <input id="ap-limit" type="number" min="1000" className="input" value={form.coverageLimit} onChange={(e) => set({ coverageLimit: e.target.value })} />
          {Number(form.coverageLimit) > 0 && (
            <p className="mt-1 text-[11px] text-slate-500">
              {formatCurrency(Number(form.coverageLimit))} = {formatLakh(Number(form.coverageLimit))} (1 lakh = ₹1,00,000)
            </p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="ap-copay">Co-pay %</label>
          <input id="ap-copay" type="number" min="0" max="100" className="input" value={form.copayPercentage} onChange={(e) => set({ copayPercentage: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ap-ded">Deductible (₹)</label>
          <input id="ap-ded" type="number" min="0" className="input" value={form.deductibleRemaining} onChange={(e) => set({ deductibleRemaining: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="ap-valid">Valid until</label>
          <input id="ap-valid" type="date" className="input" value={form.validUntil} onChange={(e) => set({ validUntil: e.target.value })} />
        </div>
      </div>
    </Modal>
  );
}
