/**
 * Strict TypeScript interfaces for Health Cashless Pre-Authorization API contracts.
 * Aligned with documents/06-api-contracts.md and docs/implementation-analysis.md.
 *
 * Conventions:
 * - Monetary amounts are serialized as decimal strings (e.g. "121500.00").
 * - Timestamps are ISO 8601 UTC strings; UI formats to IST for display.
 * - Server is authoritative for all eligibility, calculation, and state transitions.
 */

export type UserRole =
  | 'HOSPITAL_DESK'
  | 'MEDICAL_OFFICER'
  | 'CLAIMS_MANAGER'
  | 'MEMBER'
  | 'ADMIN';

export type MobileUserRole = Exclude<UserRole, 'ADMIN'>;

export interface User {
  id: string;
  username: string;
  email?: string;
  fullName: string;
  role: UserRole;
  hospitalId?: string | null;
  hospitalName?: string | null;
  memberId?: string | null;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: User;
  sessionToken?: string;
  expiresAt?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface ApiPaginatedResponse<T> {
  success: true;
  data: T[];
  meta: PaginationMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
}

export type HospitalTier = 'TIER_1' | 'TIER_2' | 'TIER_3' | 'PRIMARY' | 'SECONDARY' | 'TERTIARY';

export interface Hospital {
  id: string;
  code: string;
  name: string;
  city: string;
  tier: HospitalTier | string;
  discountPercent: string;
  taxPercent: string;
  contractStart: string;
  contractEnd: string;
  suspended: boolean;
}

export type PolicyType = 'INDIVIDUAL' | 'FLOATER';
export type PolicyStatus = 'ACTIVE' | 'LAPSED' | 'SUSPENDED' | 'EXPIRED';

export interface Policy {
  id: string;
  policyNumber: string;
  policyType: PolicyType;
  status: PolicyStatus;
  sumInsured: string;
  roomRentCapPercent: string;
  icuCapPercent: string;
  coPayPercent: string;
  policyStartDate: string;
  policyEndDate: string;
  continuityDate: string;
  premiumPaid: boolean;
}

export interface CoverSummary {
  sumInsured: string;
  amountUsed: string;
  amountHeld: string;
  availableBalance: string;
  coPayPercent?: string;
  roomRentLimitPerDay?: string;
  icuLimitPerDay?: string;
}

export interface WaitingPeriodItem {
  code: string;
  label: string;
  satisfied: boolean;
  eligibleFrom: string;
  description?: string;
}

export interface Member {
  id: string;
  memberNo: string;
  name: string;
  dateOfBirth?: string;
  gender?: 'M' | 'F' | 'O' | string;
  mobile?: string;
  relation?: string;
  policyNumber: string;
  policyStatus: PolicyStatus;
  policy?: Policy;
  cover: CoverSummary;
  declaredPed?: string[];
  waitingPeriods?: WaitingPeriodItem[];
  lastPreauths?: PreAuthSummary[];
}

export type PreAuthKind = 'PLANNED' | 'EMERGENCY';
export type RoomType = 'WARD' | 'ICU';

export type PreAuthStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'QUERY'
  | 'APPROVED'
  | 'REJECTED'
  | 'ADMITTED'
  | 'DISCHARGED'
  | 'SETTLED'
  | 'PAID';

export type CostHead =
  | 'ROOM_RENT'
  | 'DOCTOR'
  | 'SURGERY'
  | 'MEDICINES'
  | 'CONSUMABLES'
  | 'DIAGNOSTICS'
  | 'OTHER';

export interface EstimateLine {
  head: CostHead;
  amount: string;
  description?: string;
}

export interface PreAuthEstimate {
  id?: string;
  version: number;
  roomType: RoomType;
  expectedDays: number;
  estimateLines: EstimateLine[];
  totalAmount: string;
  createdAt?: string;
}

export interface CalculationBreakdown {
  estimateTotal: string;
  nonPayablesDeducted?: string;
  afterNonPayables: string;
  roomCapApplied?: string;
  afterRoomCap: string;
  procedureSubLimit?: string;
  afterProcedureLimit: string;
  coPayDeducted?: string;
  afterCoPay: string;
  availableCoverCap?: string;
  approvedAmount: string;
}

export interface CostPreviewResponse {
  indicative: boolean;
  balanceChanged: boolean;
  heldAmount: string;
  calculation: CalculationBreakdown;
}

export interface EligibilityRequest {
  memberId: string;
  hospitalId?: string;
  diagnosisCode: string;
  procedureCode: string;
  kind: PreAuthKind;
  accident: boolean;
  admissionAt: string;
  expectedDays: number;
  isDayCare?: boolean;
}

export interface EligibilityCheckItem {
  rule: string;
  passed: boolean;
  eligibleFrom?: string;
  reason?: string;
}

export interface EligibilityResponse {
  eligible: boolean;
  checks: EligibilityCheckItem[];
}

export type RemarkVisibility = 'INTERNAL' | 'VISIBLE_TO_HOSPITAL';

export interface PreAuthRemark {
  id: string;
  preauthId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  visibility: RemarkVisibility;
  body: string;
  createdAt: string;
}

export type AttachmentCategory = 'CLINICAL_NOTE' | 'DIAGNOSTIC_REPORT' | 'ID_CARD' | 'DISCHARGE_SUMMARY' | 'FINAL_BILL' | 'OTHER';

export interface AttachmentItem {
  id: string;
  preauthId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: AttachmentCategory;
  uploadedBy: string;
  uploadedAt: string;
  url?: string;
}

export type EnhancementStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface Enhancement {
  id: string;
  preauthId: string;
  version: number;
  reason: string;
  estimateLines: EstimateLine[];
  previousTotal: string;
  requestedTotal: string;
  approvedAmount?: string;
  flaggedForManualReview: boolean;
  status: EnhancementStatus;
  decisionRemark?: string;
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
}

export type DischargeType = 'NORMAL' | 'DAMA' | 'EXPIRED' | 'TRANSFERRED';

export interface PreAuthSummary {
  id: string;
  referenceNo: string;
  memberId: string;
  memberName: string;
  memberNo: string;
  hospitalId: string;
  hospitalName: string;
  diagnosisCode: string;
  diagnosisName?: string;
  procedureCode: string;
  procedureName?: string;
  kind: PreAuthKind;
  accident: boolean;
  status: PreAuthStatus;
  roomType: RoomType;
  requestedAmount: string;
  approvedAmount?: string;
  submittedAt?: string;
  slaDeadline?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PreAuth extends PreAuthSummary {
  admissionAt: string;
  expectedDays: number;
  actualDays?: number;
  dischargedAt?: string;
  dischargeType?: DischargeType;
  stayOverrunWarning?: boolean;
  overlappingAlert?: boolean;
  overlappingPreauthIds?: string[];
  estimateLines: EstimateLine[];
  calculation?: CalculationBreakdown;
  eligibility?: EligibilityResponse;
  enhancements?: Enhancement[];
  remarks?: PreAuthRemark[];
  attachments?: AttachmentItem[];
  timeline?: TimelineEvent[];
  settlementId?: string;
  idempotencyKey?: string;
}

export interface CreatePreAuthRequest {
  memberId: string;
  diagnosisCode: string;
  procedureCode: string;
  kind: PreAuthKind;
  accident: boolean;
  admissionAt: string;
  expectedDays: number;
  roomType: RoomType;
  estimateLines: EstimateLine[];
  clinicalNotes?: string;
  idempotencyKey?: string;
}

export interface UpdatePreAuthDraftRequest {
  diagnosisCode?: string;
  procedureCode?: string;
  kind?: PreAuthKind;
  accident?: boolean;
  admissionAt?: string;
  expectedDays?: number;
  roomType?: RoomType;
  estimateLines?: EstimateLine[];
  clinicalNotes?: string;
}

export interface PreAuthPreviewRequest {
  memberId: string;
  hospitalId?: string;
  diagnosisCode: string;
  procedureCode: string;
  kind: PreAuthKind;
  accident: boolean;
  admissionAt: string;
  expectedDays: number;
  roomType: RoomType;
  estimateLines: EstimateLine[];
}

export interface QueryPreAuthRequest {
  remark: string;
}

export interface ReplyPreAuthRequest {
  message: string;
}

export interface RejectPreAuthRequest {
  remark: string;
}

export interface AdmitPreAuthRequest {
  admittedAt?: string;
}

export interface EnhancementRequest {
  reason: string;
  estimateLines: EstimateLine[];
}

export interface EnhancementDecisionRequest {
  decision: 'APPROVE' | 'REJECT';
  remark?: string;
}

export interface DischargePreAuthRequest {
  dischargedAt: string;
  type: DischargeType;
}

export interface AddRemarkRequest {
  visibility: RemarkVisibility;
  body: string;
}

export type SettlementStatus = 'PENDING_APPROVAL' | 'AWAITING_SECOND_APPROVAL' | 'APPROVED' | 'PAID';

export type PaymentMode = 'BANK_TRANSFER' | 'NEFT' | 'RTGS' | 'CHEQUE' | 'UPI';

export interface Payment {
  id: string;
  settlementId: string;
  mode: PaymentMode;
  referenceNo: string;
  amount: string;
  paidOn: string;
  isReversal: boolean;
  reversalReason?: string;
  reversedPaymentId?: string;
  createdAt: string;
}

export interface Settlement {
  id: string;
  preauthId: string;
  preauthReferenceNo: string;
  memberId: string;
  memberName: string;
  memberNo: string;
  hospitalId: string;
  hospitalName: string;
  status: SettlementStatus;
  billedAmount: string;
  hospitalDiscountAmount: string;
  admissibleAmount: string;
  lastApprovedAmount: string;
  insurerPaysBeforeTax: string;
  taxDeducted: string;
  netPayableToHospital: string;
  patientPays: string;
  unusedHoldReleased: string;
  requiresSecondApprover: boolean;
  preparedById: string;
  preparedByName: string;
  preparedAt: string;
  firstApprovedById?: string;
  firstApprovedByName?: string;
  firstApprovedAt?: string;
  secondApprovedById?: string;
  secondApprovedByName?: string;
  secondApprovedAt?: string;
  calculation?: CalculationBreakdown;
  billLines?: EstimateLine[];
  payments?: Payment[];
}

export type NotificationType =
  | 'PREAUTH_SUBMITTED'
  | 'PREAUTH_QUERY'
  | 'PREAUTH_APPROVED'
  | 'PREAUTH_REJECTED'
  | 'ENHANCEMENT_DECISION'
  | 'SETTLEMENT_PENDING'
  | 'SETTLEMENT_APPROVED'
  | 'PAYMENT_RECORDED'
  | 'SLA_WARNING';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType: 'PREAUTH' | 'SETTLEMENT' | 'PAYMENT';
  entityId: string;
  read: boolean;
  createdAt: string;
}

export type TimelineEventType =
  | 'CREATED'
  | 'SUBMITTED'
  | 'OPENED'
  | 'QUERIED'
  | 'REPLIED'
  | 'APPROVED'
  | 'REJECTED'
  | 'ADMITTED'
  | 'ENHANCEMENT_REQUESTED'
  | 'ENHANCEMENT_DECIDED'
  | 'DISCHARGED'
  | 'SETTLEMENT_PREPARED'
  | 'SETTLEMENT_APPROVED'
  | 'PAYMENT_RECORDED'
  | 'PAYMENT_REVERSED'
  | 'REMARK_ADDED';

export interface TimelineEvent {
  id: string;
  preauthId: string;
  type: TimelineEventType;
  title: string;
  description?: string;
  actorName: string;
  actorRole: UserRole;
  visibility: RemarkVisibility | 'ALL';
  createdAt: string;
}

export type OfflineDraftSyncStatus = 'PENDING' | 'SYNCING' | 'SYNCED' | 'FAILED';

export interface OfflineEmergencyDraft {
  localId: string;
  idempotencyKey: string;
  hospitalId: string;
  createdByUserId: string;
  memberId: string;
  memberNo: string;
  memberName: string;
  diagnosisCode: string;
  procedureCode: string;
  accident: boolean;
  admissionAt: string;
  expectedDays: number;
  roomType: RoomType;
  estimateLines: EstimateLine[];
  clinicalNotes?: string;
  syncStatus: OfflineDraftSyncStatus;
  lastError?: string | null;
  retryCount: number;
  serverPreauthId?: string | null;
  serverReferenceNo?: string | null;
  serverReceivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  role: MobileUserRole;
  totalPreauths: number;
  pendingCount: number;
  emergencyCount: number;
  slaBreachCount: number;
  approvedAmountTotal: string;
  settledAmountTotal: string;
  approvalRatePercent: string;
  averageDecisionMinutes: number;
}

export interface HospitalReportRow {
  hospitalId: string;
  hospitalCode: string;
  hospitalName: string;
  city: string;
  preauthCount: number;
  approvedCount: number;
  approvedAmount: string;
  settledAmount: string;
}

export interface HospitalUserItem {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  hospitalId: string | null;
  hospitalName: string | null;
  active: boolean;
  createdAt: string;
}

export interface CreateHospitalUserRequest {
  username: string;
  name: string;
  password: string;
}

export interface DiagnosisOption {
  code: string;
  name: string;
  isSpecificDisease: boolean;
}

export interface ProcedureOption {
  code: string;
  name: string;
  subLimit?: string | null;
  isDayCare: boolean;
}

export interface CatalogListsResponse {
  diagnoses: DiagnosisOption[];
  procedures: ProcedureOption[];
}
