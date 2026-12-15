// TypeScript mirrors of the Spring Boot DTOs (com.caretrail.dto.*). Keep in sync with the backend.

export type Role = 'PATIENT' | 'DOCTOR' | 'BILLING' | 'INSURER' | 'ADMIN';
export type AccountStatus = 'PENDING_APPROVAL' | 'ACTIVE' | 'DISABLED';
export type CareMode = 'OPD' | 'INPATIENT';
export type CaseStatus =
  | 'CONSULTATION_PENDING'
  | 'BILLING_PENDING'
  | 'CLAIM_SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ACTION_REQUIRED'
  | 'SETTLED'
  | 'REJECTED'
  | 'CANCELLED';
export type BillCategory = 'CONSULTATION' | 'LAB_TEST' | 'RADIOLOGY' | 'PHARMACY' | 'ROOM_CHARGE' | 'PROCEDURE';
export type BillItemStatus = 'PENDING' | 'APPROVED' | 'PARTIAL' | 'REJECTED';
export type PaymentStatus = 'AWAITING_SETTLEMENT' | 'BALANCE_DUE' | 'PAID_IN_FULL';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export const BILL_CATEGORIES: BillCategory[] = ['CONSULTATION', 'LAB_TEST', 'RADIOLOGY', 'PHARMACY', 'ROOM_CHARGE', 'PROCEDURE'];
export const GENDERS: Gender[] = ['MALE', 'FEMALE', 'OTHER'];

// ---------- responses ----------

export interface PatientProfile {
  dateOfBirth: string | null;
  age: number | null;
  gender: Gender | null;
  city: string | null;
  state: string | null;
  bloodGroup: string | null;
  allergies: string | null;
  emergencyContactName: string | null;
  emergencyContactRelation: string | null;
  emergencyContactPhone: string | null;
}

export interface UserSummary {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  departmentOrOrg: string | null;
  phone: string | null;
  /** Doctors only */
  specialty: string | null;
  /** Logged in with a temporary password: must choose a new one */
  mustChangePassword: boolean;
}

export interface AuthResponse {
  /** null for staff sign-ups, which wait for admin approval */
  token: string | null;
  user: UserSummary;
}

export interface Policy {
  id: number;
  providerName: string;
  policyNumber: string;
  planName: string;
  coverageLimit: number;
  utilizedAmount: number;
  remainingCoverage: number;
  copayPercentage: number;
  deductibleRemaining: number;
  validUntil: string;
  active: boolean;
}

export interface DiagnosisOption {
  code: string;
  title: string;
}

export interface TariffItem {
  description: string;
  category: BillCategory;
  defaultPrice: number;
}

export interface CatalogOptions {
  hospitalName: string;
  symptomTags: string[];
  diagnoses: DiagnosisOption[];
  procedures: string[];
  tariffItems: TariffItem[];
  adjudicationReasons: string[];
  verificationCategories: string[];
  bloodGroups: string[];
  specialties: string[];
  /** HH:mm */
  appointmentSlots: string[];
  maxBookingDaysAhead: number;
}

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  departmentOrOrg: string | null;
  phone: string | null;
  specialty: string | null;
  status: AccountStatus;
  passwordResetRequested: boolean;
}

export interface TemporaryPassword {
  userId: number;
  email: string;
  fullName: string;
  temporaryPassword: string;
}

export interface Doctor {
  id: number;
  fullName: string;
  specialty: string;
}

export interface Slot {
  time: string;
  available: boolean;
}

export interface Message {
  message: string;
}

export interface ClinicalRecord {
  id: number;
  diagnosisCode: string;
  diagnosisTitle: string;
  prescribedProcedures: string[];
  careMode: CareMode;
  medications: string | null;
  doctorNotes: string | null;
  medicallyNecessary: boolean;
  completedAt: string;
}

export interface BillItem {
  id: number;
  category: BillCategory;
  description: string;
  billedAmount: number;
  approvedAmount: number;
  patientShare: number | null;
  itemStatus: BillItemStatus;
  decisionReason: string | null;
}

export interface Claim {
  id: number;
  claimNumber: string;
  insurerOfficerName: string | null;
  totalBilled: number;
  totalApproved: number;
  patientPayable: number;
  paymentStatus: PaymentStatus;
  insurerRemarks: string | null;
  submittedAt: string;
  settledAt: string | null;
  patientPaidAt: string | null;
}

export interface TimelineEvent {
  id: number;
  actorName: string;
  actorRole: Role;
  stageTitle: string;
  description: string;
  statusSnapshot: CaseStatus;
  timestamp: string;
}

export interface CareCaseSummary {
  id: number;
  caseCode: string;
  hospitalName: string;
  patientName: string;
  patientAge: number | null;
  patientGender: Gender | null;
  patientCity: string | null;
  doctorId: number | null;
  doctorName: string | null;
  doctorSpecialty: string | null;
  appointmentAt: string | null;
  selfPay: boolean;
  providerName: string;
  policyPlanName: string;
  chiefComplaintTags: string[];
  careMode: CareMode;
  status: CaseStatus;
  diagnosisCode: string | null;
  diagnosisTitle: string | null;
  claimNumber: string | null;
  totalBilled: number | null;
  totalApproved: number | null;
  patientPayable: number | null;
  paymentStatus: PaymentStatus | null;
  awaitingMyAction: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CareCaseDetail {
  id: number;
  caseCode: string;
  hospitalName: string;
  chiefComplaintTags: string[];
  careMode: CareMode;
  status: CaseStatus;
  verificationCategory: string | null;
  actionRequiredNote: string | null;
  verificationResponse: string | null;
  awaitingMyAction: boolean;
  selfPay: boolean;
  /** Booked slot with the doctor; null for a walk-in visit */
  appointmentAt: string | null;
  createdAt: string;
  updatedAt: string;
  patient: UserSummary;
  patientProfile: PatientProfile;
  doctor: UserSummary | null;
  /** null when the visit is self-pay (no insurance) */
  policy: Policy | null;
  clinicalRecord: ClinicalRecord | null;
  billItems: BillItem[];
  claim: Claim | null;
  timelineEvents: TimelineEvent[];
}

export interface ItemDecisionSuggestion {
  billItemId: number;
  description: string;
  category: BillCategory;
  billedAmount: number;
  itemStatus: BillItemStatus;
  approvedAmount: number;
  decisionReason: string;
  explanation: string;
}

export interface AutoCheckResult {
  caseId: number;
  claimNumber: string;
  copayPercentage: number;
  deductibleApplied: number;
  estimatedTotalApproved: number;
  estimatedPatientPayable: number;
  suggestions: ItemDecisionSuggestion[];
  notes: string[];
}

export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

// ---------- requests ----------

export interface LoginRequest {
  email: string;
  password: string;
}

export interface PolicyRequest {
  providerName: string;
  policyNumber: string;
  planName: string;
  coverageLimit: number;
  copayPercentage: number;
  deductibleRemaining: number;
  validUntil: string;
}

export interface PatientProfileRequest {
  dateOfBirth: string | null;
  gender: Gender | null;
  city: string;
  state: string;
  bloodGroup: string | null;
  allergies: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  role: Role;
  departmentOrOrg?: string;
  /** Required for doctors */
  specialty?: string;
  initialPolicy?: PolicyRequest | null;
  profile?: PatientProfileRequest | null;
}

export interface CreateCaseRequest {
  /** null = self-pay (no insurance) */
  policyId: number | null;
  chiefComplaintTags: string[];
  doctorId?: number;
  /** yyyy-MM-dd */
  appointmentDate?: string;
  /** HH:mm */
  appointmentTime?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ChangePolicyRequest {
  policyId: number | null;
}

export interface ConsultationRequest {
  diagnosisCode: string;
  diagnosisTitle: string;
  prescribedProcedures: string[];
  careMode: CareMode;
  medications: string;
  doctorNotes: string;
  medicallyNecessary: boolean;
}

export interface BillItemRequest {
  category: BillCategory;
  description: string;
  billedAmount: number;
}

export interface BillingRequest {
  items: BillItemRequest[];
}

export interface VerificationRequest {
  verificationCategory: string;
  note: string;
}

export interface VerificationResponseRequest {
  verificationResponse: string;
}

export interface ItemDecisionRequest {
  billItemId: number;
  itemStatus: Exclude<BillItemStatus, 'PENDING'>;
  approvedAmount: number;
  decisionReason: string;
}

export interface SettleRequest {
  insurerRemarks: string;
  decisions: ItemDecisionRequest[];
}
