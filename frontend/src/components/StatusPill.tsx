import type { BillItemStatus, CaseStatus, PaymentStatus, Role } from '../types';
import { PAYMENT_LABEL, ROLE_LABEL, STATUS_LABEL } from '../utils/status';
import { titleCase } from '../utils/format';

// Plain coloured text labels.
const CASE_COLOR: Record<CaseStatus, string> = {
  CONSULTATION_PENDING: 'text-blue-700',
  BILLING_PENDING: 'text-blue-700',
  CLAIM_SUBMITTED: 'text-blue-700',
  UNDER_REVIEW: 'text-purple-700',
  ACTION_REQUIRED: 'text-orange-600',
  SETTLED: 'text-green-700',
  REJECTED: 'text-red-700',
  CANCELLED: 'text-gray-500',
};

const PAYMENT_COLOR: Record<PaymentStatus, string> = {
  AWAITING_SETTLEMENT: 'text-gray-700',
  BALANCE_DUE: 'text-orange-600',
  PAID_IN_FULL: 'text-green-700',
};

const ITEM_COLOR: Record<BillItemStatus, string> = {
  PENDING: 'text-gray-700',
  APPROVED: 'text-green-700',
  PARTIAL: 'text-orange-600',
  REJECTED: 'text-red-700',
};

const base = 'whitespace-nowrap text-xs font-bold';

export function StatusPill({ status }: { status: CaseStatus }) {
  return <span className={`${base} ${CASE_COLOR[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function PaymentPill({ status }: { status: PaymentStatus }) {
  return <span className={`${base} ${PAYMENT_COLOR[status]}`}>{PAYMENT_LABEL[status]}</span>;
}

export function ItemStatusPill({ status }: { status: BillItemStatus }) {
  return <span className={`${base} ${ITEM_COLOR[status]}`}>{titleCase(status)}</span>;
}

export function RolePill({ role }: { role: Role }) {
  return <span className="whitespace-nowrap text-xs text-gray-700">({ROLE_LABEL[role] ?? role})</span>;
}
