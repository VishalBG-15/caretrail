import type { CaseStatus } from '../types';

const INSURED_STEPS = ['Visit Initiated', 'Consultation Logged', 'Bill & Claim Submitted', 'Insurer Review', 'Claim Settled'];

/** No insurer on a self-pay visit: the bill goes straight to the patient. */
const SELF_PAY_STEPS = ['Visit Initiated', 'Consultation Logged', 'Bill Issued', 'Payment Due', 'Paid'];

/** Index of the step currently in progress (0-based); 5 means everything is complete. */
function currentStep(status: CaseStatus, selfPay: boolean, paid: boolean): number {
  if (selfPay && status === 'SETTLED') {
    return paid ? 5 : 4;
  }
  switch (status) {
    case 'CONSULTATION_PENDING':
      return 1;
    case 'BILLING_PENDING':
      return 2;
    case 'CLAIM_SUBMITTED':
    case 'UNDER_REVIEW':
    case 'ACTION_REQUIRED':
      return 3;
    case 'SETTLED':
    case 'REJECTED':
      return 5;
    case 'CANCELLED':
      return 1;
  }
}

interface Props {
  status: CaseStatus;
  selfPay?: boolean;
  /** Patient has paid any remaining balance (used to complete the self-pay track). */
  paid?: boolean;
}

/** Simple progress list: [Done] / [Current] / [Pending] next to each step. */
export default function TimelineStepper({ status, selfPay = false, paid = false }: Props) {
  const steps = selfPay ? SELF_PAY_STEPS : INSURED_STEPS;
  const active = currentStep(status, selfPay, paid);

  return (
    <div className="card p-3">
      <h3 className="mb-2">Progress</h3>
      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {steps.map((title, index) => {
          let state = 'Pending';
          let color = 'text-gray-500';
          if (status === 'CANCELLED' && index >= active) {
            state = 'Cancelled';
            color = 'text-gray-400 line-through';
          } else if (status === 'REJECTED' && index === steps.length - 1) {
            state = 'Rejected';
            color = 'text-red-700 font-bold';
          } else if (index < active) {
            state = 'Done';
            color = 'text-green-700';
          } else if (index === active) {
            state = status === 'ACTION_REQUIRED' ? 'Action Required' : 'Current';
            color = status === 'ACTION_REQUIRED' ? 'text-orange-600 font-bold' : 'text-blue-700 font-bold';
          }
          return (
            <li key={title} className={color}>
              {index + 1}. {status === 'REJECTED' && index === steps.length - 1 ? 'Claim Rejected' : title} [{state}]
            </li>
          );
        })}
      </ol>
    </div>
  );
}
