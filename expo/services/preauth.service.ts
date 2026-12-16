import { apiClient } from '@/services/api-client';
import {
  mapCatalogLists,
  mapCostPreview,
  mapDashboardSummary,
  mapEligibility,
  mapEnhancement,
  mapHospitalReportRow,
  mapPreAuthDetail,
  mapPreAuthSummary,
  mapRemark,
  mapTimelineEvent,
  toBackendEstimateLines,
  unwrapArray,
  unwrapResponse,
} from '@/services/mappers';
import type {
  AddRemarkRequest,
  AdmitPreAuthRequest,
  CatalogListsResponse,
  CostPreviewResponse,
  CreatePreAuthRequest,
  DashboardSummary,
  DischargePreAuthRequest,
  DischargeType,
  EligibilityRequest,
  EligibilityResponse,
  Enhancement,
  EnhancementRequest,
  HospitalReportRow,
  PreAuth,
  PreAuthPreviewRequest,
  PreAuthRemark,
  PreAuthStatus,
  PreAuthSummary,
  ReplyPreAuthRequest,
  TimelineEvent,
  UpdatePreAuthDraftRequest,
  User,
} from '@/types/api';

function toBackendDischargeType(type: DischargeType): string {
  switch (type) {
    case 'EXPIRED':
      return 'death';
    case 'TRANSFERRED':
      return 'transfer';
    case 'DAMA':
      return 'dama';
    case 'NORMAL':
    default:
      return 'normal';
  }
}

export async function checkEligibility(payload: EligibilityRequest): Promise<EligibilityResponse> {
  const body = {
    member_id: payload.memberId,
    ...(payload.hospitalId ? { hospital_id: payload.hospitalId } : {}),
    diagnosis_code: payload.diagnosisCode,
    procedure_code: payload.procedureCode,
    kind: payload.kind.toLowerCase(),
    accident: payload.accident,
    admission_at: payload.admissionAt,
    expected_days: payload.expectedDays,
  };
  const response = await apiClient.post('/eligibility', body);
  return mapEligibility(unwrapResponse(response.data));
}

export async function previewPreAuthCost(
  payload: PreAuthPreviewRequest,
): Promise<CostPreviewResponse> {
  const body = {
    member_id: payload.memberId,
    ...(payload.hospitalId ? { hospital_id: payload.hospitalId } : {}),
    diagnosis_code: payload.diagnosisCode,
    procedure_code: payload.procedureCode,
    kind: payload.kind.toLowerCase(),
    accident: payload.accident,
    admission_at: payload.admissionAt,
    expected_days: payload.expectedDays,
    room_type: payload.roomType.toLowerCase(),
    lines: toBackendEstimateLines(payload.estimateLines),
  };
  const response = await apiClient.post('/preauths/preview', body);
  return mapCostPreview(unwrapResponse(response.data));
}

export async function createPreAuthDraft(payload: CreatePreAuthRequest): Promise<PreAuth> {
  const headers = payload.idempotencyKey
    ? { 'Idempotency-Key': payload.idempotencyKey }
    : undefined;

  const body = {
    member_id: payload.memberId,
    diagnosis_code: payload.diagnosisCode,
    procedure_code: payload.procedureCode,
    kind: payload.kind.toLowerCase(),
    accident: payload.accident,
    admission_at: payload.admissionAt,
    expected_days: payload.expectedDays,
    room_type: payload.roomType.toLowerCase(),
    lines: toBackendEstimateLines(payload.estimateLines),
    ...(payload.clinicalNotes ? { remark: payload.clinicalNotes } : {}),
  };

  const response = await apiClient.post('/preauths', body, { headers });
  return mapPreAuthDetail(unwrapResponse(response.data, 'preauth'));
}

export async function updatePreAuthDraft(
  preauthId: string,
  payload: UpdatePreAuthDraftRequest,
): Promise<PreAuth> {
  const body = {
    ...(payload.diagnosisCode !== undefined ? { diagnosis_code: payload.diagnosisCode } : {}),
    ...(payload.procedureCode !== undefined ? { procedure_code: payload.procedureCode } : {}),
    ...(payload.kind !== undefined ? { kind: payload.kind.toLowerCase() } : {}),
    ...(payload.accident !== undefined ? { accident: payload.accident } : {}),
    ...(payload.admissionAt !== undefined ? { admission_at: payload.admissionAt } : {}),
    ...(payload.expectedDays !== undefined ? { expected_days: payload.expectedDays } : {}),
    ...(payload.roomType !== undefined ? { room_type: payload.roomType.toLowerCase() } : {}),
    ...(payload.estimateLines !== undefined ? { lines: toBackendEstimateLines(payload.estimateLines) } : {}),
    ...(payload.clinicalNotes !== undefined ? { remark: payload.clinicalNotes } : {}),
  };
  const response = await apiClient.patch(`/preauths/${preauthId}`, body);
  return mapPreAuthDetail(unwrapResponse(response.data));
}

export async function submitPreAuth(
  preauthId: string,
  idempotencyKey?: string,
): Promise<PreAuth> {
  const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
  const response = await apiClient.post(`/preauths/${preauthId}/submit`, {}, { headers });
  return mapPreAuthDetail(unwrapResponse(response.data, 'preauth'));
}

export async function listPreAuths(filters?: {
  status?: PreAuthStatus;
  kind?: 'PLANNED' | 'EMERGENCY';
}): Promise<PreAuthSummary[]> {
  const params = filters
    ? {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.kind ? { kind: filters.kind.toLowerCase() } : {}),
      }
    : undefined;
  const response = await apiClient.get('/preauths', { params });
  return unwrapArray(response.data, 'preauths').map(mapPreAuthSummary);
}

export async function getPreAuthById(preauthId: string): Promise<PreAuth> {
  const response = await apiClient.get(`/preauths/${preauthId}`);
  return mapPreAuthDetail(unwrapResponse(response.data));
}

export async function replyToQuery(
  preauthId: string,
  payload: ReplyPreAuthRequest,
): Promise<PreAuth> {
  const response = await apiClient.post(`/preauths/${preauthId}/reply`, {
    remark: payload.message,
  });
  return mapPreAuthDetail(unwrapResponse(response.data, 'preauth'));
}

export async function admitPreAuth(
  preauthId: string,
  payload: AdmitPreAuthRequest,
): Promise<PreAuth> {
  const response = await apiClient.post(`/preauths/${preauthId}/admit`, {
    ...(payload.admittedAt ? { admitted_at: payload.admittedAt } : {}),
  });
  return mapPreAuthDetail(unwrapResponse(response.data, 'preauth'));
}

export async function requestEnhancement(
  preauthId: string,
  payload: EnhancementRequest,
): Promise<Enhancement> {
  const response = await apiClient.post(`/preauths/${preauthId}/enhancements`, {
    reason: payload.reason,
    lines: toBackendEstimateLines(payload.estimateLines),
  });
  return mapEnhancement(unwrapResponse(response.data), preauthId);
}

export async function dischargePreAuth(
  preauthId: string,
  payload: DischargePreAuthRequest,
): Promise<PreAuth> {
  const response = await apiClient.post(`/preauths/${preauthId}/discharge`, {
    discharged_at: payload.dischargedAt,
    discharge_type: toBackendDischargeType(payload.type),
  });
  return mapPreAuthDetail(unwrapResponse(response.data, 'preauth'));
}

export async function addRemark(
  preauthId: string,
  payload: AddRemarkRequest,
): Promise<PreAuthRemark> {
  const response = await apiClient.post(`/preauths/${preauthId}/remarks`, {
    body: payload.body,
    visibility: payload.visibility === 'INTERNAL' ? 'internal' : 'visible_to_hospital',
  });
  return mapRemark(unwrapResponse(response.data), preauthId);
}

export async function getPreAuthTimeline(preauthId: string): Promise<TimelineEvent[]> {
  const response = await apiClient.get(`/preauths/${preauthId}`);
  return unwrapArray(response.data, 'timeline').map((item) => mapTimelineEvent(item, preauthId));
}

export async function getDashboardSummary(user: User): Promise<DashboardSummary> {
  const response = await apiClient.get('/dashboard');
  const mobileRole = user.role === 'ADMIN' ? 'HOSPITAL_DESK' : user.role;
  return mapDashboardSummary(unwrapResponse(response.data), mobileRole);
}

export async function getHospitalListReport(): Promise<HospitalReportRow[]> {
  const response = await apiClient.get('/reports/hospital-wise');
  return unwrapArray(response.data, 'rows').map(mapHospitalReportRow);
}

export async function getCatalogLists(): Promise<CatalogListsResponse> {
  const response = await apiClient.get('/lists');
  return mapCatalogLists(unwrapResponse(response.data));
}
