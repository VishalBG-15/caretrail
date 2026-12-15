import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, CalendarClock, Hourglass, ShieldCheck, ShieldOff, Stethoscope, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { cancelCase, getCase, payBalance } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { CareCaseDetail } from '../types';
import { formatCurrency, formatDateTime, patientSnapshot } from '../utils/format';
import InsuranceChoiceCard from '../components/InsuranceChoiceCard';
import { notifyCasesChanged } from '../utils/events';
import { StatusPill } from '../components/StatusPill';
import TimelineStepper from '../components/TimelineStepper';
import CostBreakdownCard from '../components/CostBreakdownCard';
import SettlementPrintModal from '../components/SettlementPrintModal';
import AuditTimeline from '../components/AuditTimeline';
import ClinicalSummary from '../components/ClinicalSummary';
import VerificationBanner from '../components/panels/VerificationBanner';
import DoctorPanel from '../components/panels/DoctorPanel';
import BillingPanel from '../components/panels/BillingPanel';
import InsurerPanel from '../components/panels/InsurerPanel';

/** Friendly "what happens next" line shown when the current user has nothing to do. */
function waitingMessage(detail: CareCaseDetail): string {
  switch (detail.status) {
    case 'CONSULTATION_PENDING':
      return detail.appointmentAt
        ? `Appointment with ${detail.doctor?.fullName ?? 'the doctor'} on ${formatDateTime(detail.appointmentAt)}.`
        : `Waiting for ${detail.doctor?.fullName ?? 'the doctor'} to complete the consultation.`;
    case 'BILLING_PENDING':
      return 'The hospital billing desk is preparing the itemised bill.';
    case 'CLAIM_SUBMITTED':
      return `Claim submitted to ${detail.policy?.providerName ?? 'the insurer'}. Waiting for an insurance officer to pick it up.`;
    case 'UNDER_REVIEW':
      return `${detail.policy?.providerName ?? 'The insurer'} is reviewing the claim.`;
    case 'ACTION_REQUIRED':
      return 'The insurer needs more information before continuing.';
    case 'SETTLED':
      if (detail.selfPay) {
        return detail.claim?.paymentStatus === 'PAID_IN_FULL' ? 'Self-pay bill paid in full.' : 'Self-pay bill issued. The full amount is payable by the patient.';
      }
      return 'The claim has been settled.';
    case 'REJECTED':
      return 'The insurer did not approve any amount on this claim.';
    case 'CANCELLED':
      return 'This appointment was cancelled by the patient.';
  }
}

export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [detail, setDetail] = useState<CareCaseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const role = user!.role;

  const load = useCallback(async () => {
    const caseId = Number(id);
    if (!Number.isFinite(caseId)) {
      setError('Invalid case id');
      return;
    }
    try {
      setDetail(await getCase(caseId));
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load case'));
    }
  }, [id]);

  useEffect(() => {
    setDetail(null);
    load();
  }, [load, user?.id]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
    toast.success('Case refreshed');
  };

  const onUpdated = (next: CareCaseDetail) => {
    setDetail(next);
    notifyCasesChanged();
  };

  const handleCancel = async () => {
    if (!detail) return;
    if (!window.confirm('Cancel this appointment? The time slot will be freed for other patients.')) return;
    setCancelling(true);
    try {
      const updated = await cancelCase(detail.id);
      toast.success('Appointment cancelled.');
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const handlePay = async () => {
    if (!detail) return;
    try {
      const updated = await payBalance(detail.id);
      toast.success(`Paid ${formatCurrency(updated.claim?.patientPayable)}. Your balance is cleared.`);
      onUpdated(updated);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (error) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <p className="font-semibold text-slate-900">Unable to open this case</p>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
        <Link to="/dashboard" className="btn-primary mt-4">Back to dashboard</Link>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="card h-32 animate-pulse bg-slate-100" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="card h-80 animate-pulse bg-slate-100 lg:col-span-2" />
          <div className="card h-80 animate-pulse bg-slate-100" />
        </div>
      </div>
    );
  }

  // Only the doctor the visit is assigned to gets the consultation form.
  const showDoctor = role === 'DOCTOR' && detail.status === 'CONSULTATION_PENDING' && detail.doctor?.id === user!.id;
  const canCancel = role === 'PATIENT' && detail.status === 'CONSULTATION_PENDING';
  const showBilling = role === 'BILLING' && detail.status === 'BILLING_PENDING';
  const insuredPolicy = detail.policy;
  const showInsurer =
    role === 'INSURER' && insuredPolicy !== null && (detail.status === 'CLAIM_SUBMITTED' || detail.status === 'UNDER_REVIEW');
  const showInsuranceChoice = role === 'PATIENT' && (detail.status === 'CONSULTATION_PENDING' || detail.status === 'BILLING_PENDING');
  const hasPanel = showDoctor || showBilling || showInsurer;
  const snapshot = patientSnapshot(detail.patientProfile.age, detail.patientProfile.gender, detail.patientProfile.city);
  const showClinical = detail.clinicalRecord && !showBilling && !showInsurer;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to="/dashboard" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-teal-700">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-bold text-slate-900">{detail.caseCode}</h1>
            <StatusPill status={detail.status} />
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">{detail.careMode}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4 text-slate-400" />{detail.hospitalName}</span>
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="h-4 w-4 text-slate-400" />
              {detail.patient.fullName}
              {snapshot && <span className="text-slate-400">({snapshot})</span>}
            </span>
            <span className="inline-flex items-center gap-1.5"><Stethoscope className="h-4 w-4 text-slate-400" />Doctor: {detail.doctor?.fullName ?? 'Unassigned'}{detail.doctor?.specialty ? ` (${detail.doctor.specialty})` : ''}</span>
            <span className="inline-flex items-center gap-1.5 font-bold">
              Appointment: {detail.appointmentAt ? formatDateTime(detail.appointmentAt) : 'Walk-in visit'}
            </span>
            {detail.policy ? (
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-slate-400" />
                {detail.policy.planName} ({detail.policy.copayPercentage}% co-pay)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-700">
                <ShieldOff className="h-4 w-4" /> Self-pay (no insurance)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-slate-400" />{formatDateTime(detail.createdAt)}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {detail.chiefComplaintTags.map((t) => (
              <span key={t} className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">{t}</span>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          {canCancel && (
            <button type="button" className="btn-secondary text-red-700" onClick={handleCancel} disabled={cancelling}>
              {cancelling ? 'Cancelling...' : 'Cancel Appointment'}
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={refresh} disabled={refreshing}>
            Refresh
          </button>
        </div>
      </div>

      <TimelineStepper status={detail.status} selfPay={detail.selfPay} paid={detail.claim?.paymentStatus === 'PAID_IN_FULL'} />

      {detail.status === 'ACTION_REQUIRED' && <VerificationBanner detail={detail} role={role} onUpdated={onUpdated} />}

      <div className="space-y-5">
        <div className="space-y-5">
          {showDoctor && <DoctorPanel detail={detail} onUpdated={onUpdated} />}
          {showBilling && <BillingPanel detail={detail} onUpdated={onUpdated} />}
          {showInsurer && insuredPolicy && <InsurerPanel detail={detail} policy={insuredPolicy} onUpdated={onUpdated} />}
          {showInsuranceChoice && <InsuranceChoiceCard detail={detail} onUpdated={onUpdated} />}

          {!hasPanel && detail.status !== 'ACTION_REQUIRED' && (
            <div className="card flex items-center gap-3 p-4 text-sm text-slate-600">
              <Hourglass className="h-5 w-5 text-teal-600" />
              {waitingMessage(detail)}
              {detail.verificationResponse && detail.status === 'UNDER_REVIEW' && (
                <span className="ml-auto text-xs text-slate-500">Last verification reply: “{detail.verificationResponse}”</span>
              )}
            </div>
          )}

          {!showInsurer && <CostBreakdownCard detail={detail} role={role} onPay={handlePay} onPrint={() => setPrintOpen(true)} />}

          {showClinical && detail.clinicalRecord && <ClinicalSummary record={detail.clinicalRecord} doctorName={detail.doctor?.fullName} />}
        </div>

        <div>
          <AuditTimeline events={detail.timelineEvents} />
        </div>
      </div>

      <SettlementPrintModal open={printOpen} detail={detail} onClose={() => setPrintOpen(false)} />
    </div>
  );
}
