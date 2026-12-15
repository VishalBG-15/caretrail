import client from './client';
import type {
  AdminUser,
  AuthResponse,
  ChangePasswordRequest,
  Doctor,
  Message,
  Slot,
  TemporaryPassword,
  AutoCheckResult,
  BillingRequest,
  CareCaseDetail,
  CareCaseSummary,
  CatalogOptions,
  ChangePolicyRequest,
  ConsultationRequest,
  PatientProfile,
  PatientProfileRequest,
  CreateCaseRequest,
  LoginRequest,
  Policy,
  PolicyRequest,
  RegisterRequest,
  SettleRequest,
  UserSummary,
  VerificationRequest,
  VerificationResponseRequest,
} from '../types';

// ---------- auth ----------
export const login = (body: LoginRequest) => client.post<AuthResponse>('/api/auth/login', body).then((r) => r.data);
export const register = (body: RegisterRequest) => client.post<AuthResponse>('/api/auth/register', body).then((r) => r.data);
export const me = () => client.get<UserSummary>('/api/auth/me').then((r) => r.data);

export const forgotPassword = (email: string) => client.post<Message>('/api/auth/forgot-password', { email }).then((r) => r.data);
export const changePassword = (body: ChangePasswordRequest) =>
  client.post<Message>('/api/auth/change-password', body).then((r) => r.data);

// ---------- admin ----------
export const adminListUsers = () => client.get<AdminUser[]>('/api/admin/users').then((r) => r.data);
export const adminApprove = (id: number) => client.post<AdminUser>(`/api/admin/users/${id}/approve`).then((r) => r.data);
export const adminDeactivate = (id: number) => client.post<AdminUser>(`/api/admin/users/${id}/deactivate`).then((r) => r.data);
export const adminActivate = (id: number) => client.post<AdminUser>(`/api/admin/users/${id}/activate`).then((r) => r.data);
export const adminResetPassword = (id: number) =>
  client.post<TemporaryPassword>(`/api/admin/users/${id}/reset-password`).then((r) => r.data);

// ---------- doctors and appointment slots ----------
export const getDoctors = () => client.get<Doctor[]>('/api/doctors').then((r) => r.data);
export const getDoctorSlots = (doctorId: number, date: string) =>
  client.get<Slot[]>(`/api/doctors/${doctorId}/slots`, { params: { date } }).then((r) => r.data);

export const getStaff = () => client.get<UserSummary[]>('/api/staff').then((r) => r.data);

// ---------- patient profile ----------
export const getMyProfile = () => client.get<PatientProfile>('/api/patients/me/profile').then((r) => r.data);
export const updateMyProfile = (body: PatientProfileRequest) =>
  client.put<PatientProfile>('/api/patients/me/profile', body).then((r) => r.data);

// ---------- catalog ----------
export const getCatalog = () => client.get<CatalogOptions>('/api/catalog/options').then((r) => r.data);

// ---------- policies ----------
export const getMyPolicies = () => client.get<Policy[]>('/api/policies/my').then((r) => r.data);
export const addPolicy = (body: PolicyRequest) => client.post<Policy>('/api/policies', body).then((r) => r.data);

// ---------- cases ----------
export const listCases = () => client.get<CareCaseSummary[]>('/api/cases').then((r) => r.data);
export const getCase = (id: number) => client.get<CareCaseDetail>(`/api/cases/${id}`).then((r) => r.data);
export const createCase = (body: CreateCaseRequest) => client.post<CareCaseDetail>('/api/cases', body).then((r) => r.data);
export const cancelCase = (id: number) => client.post<CareCaseDetail>(`/api/cases/${id}/cancel`).then((r) => r.data);
export const changeCasePolicy = (id: number, body: ChangePolicyRequest) =>
  client.put<CareCaseDetail>(`/api/cases/${id}/policy`, body).then((r) => r.data);
export const submitConsultation =(id: number, body: ConsultationRequest) =>
  client.put<CareCaseDetail>(`/api/cases/${id}/consultation`, body).then((r) => r.data);
export const submitBilling = (id: number, body: BillingRequest) =>
  client.post<CareCaseDetail>(`/api/cases/${id}/billing`, body).then((r) => r.data);

// ---------- claims ----------
export const requestVerification = (caseId: number, body: VerificationRequest) =>
  client.post<CareCaseDetail>(`/api/claims/${caseId}/request-verification`, body).then((r) => r.data);
export const submitVerification = (caseId: number, body: VerificationResponseRequest) =>
  client.post<CareCaseDetail>(`/api/claims/${caseId}/submit-verification`, body).then((r) => r.data);
export const runAutoCheck = (caseId: number) =>
  client.post<AutoCheckResult>(`/api/claims/${caseId}/auto-check`).then((r) => r.data);
export const settleClaim = (caseId: number, body: SettleRequest) =>
  client.post<CareCaseDetail>(`/api/claims/${caseId}/settle`, body).then((r) => r.data);
export const payBalance = (caseId: number) =>
  client.post<CareCaseDetail>(`/api/claims/${caseId}/pay-balance`).then((r) => r.data);
