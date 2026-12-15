import type { AccountStatus, CaseStatus, PaymentStatus, Role } from '../types';

export const STATUS_LABEL: Record<CaseStatus, string> = {
  CONSULTATION_PENDING: 'Consultation Pending',
  BILLING_PENDING: 'Billing Pending',
  CLAIM_SUBMITTED: 'Claim Submitted',
  UNDER_REVIEW: 'Under Review',
  ACTION_REQUIRED: 'Action Required',
  SETTLED: 'Settled',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  AWAITING_SETTLEMENT: 'Awaiting Settlement',
  BALANCE_DUE: 'Balance Due',
  PAID_IN_FULL: 'Paid in Full',
};

export const ROLE_LABEL: Record<Role, string> = {
  PATIENT: 'Patient',
  DOCTOR: 'Doctor',
  BILLING: 'Billing',
  INSURER: 'Insurer',
  ADMIN: 'Admin',
};

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  PENDING_APPROVAL: 'Waiting for approval',
  ACTIVE: 'Active',
  DISABLED: 'Deactivated',
};

/** Visits that are finished one way or another (nothing more will happen on them). */
export const CLOSED_STATUSES: CaseStatus[] = ['SETTLED', 'REJECTED', 'CANCELLED'];

export function isClosed(status: CaseStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

/** Has the insurer (or the self-pay bill) fixed the final amounts? */
export function isDecided(status: CaseStatus): boolean {
  return status === 'SETTLED' || status === 'REJECTED';
}

/**
 * What the logged-in role should do next, used for the action buttons and the notifications list.
 * `awaiting` is the server's "this is waiting for you" flag (e.g. a consultation waits only on its assigned doctor).
 */
export function nextActionLabel(role: Role, status: CaseStatus, paymentStatus: PaymentStatus | null, awaiting = true): string {
  if (status === 'CANCELLED') return 'View Visit';
  switch (role) {
    case 'PATIENT':
      if (status === 'ACTION_REQUIRED') return 'Respond to Insurer';
      if (paymentStatus === 'BALANCE_DUE') return 'Pay Remaining Balance';
      return isClosed(status) ? 'View Settlement' : 'Track Visit';
    case 'DOCTOR':
      return status === 'CONSULTATION_PENDING' && awaiting ? 'Start Consultation' : 'View Case';
    case 'BILLING':
      if (status === 'BILLING_PENDING') return 'Prepare Bill';
      if (status === 'ACTION_REQUIRED') return 'Answer Verification';
      return 'View Claim';
    case 'INSURER':
      return status === 'CLAIM_SUBMITTED' || status === 'UNDER_REVIEW' ? 'Review Claim' : 'View Claim';
    case 'ADMIN':
      return 'View Case';
  }
}
