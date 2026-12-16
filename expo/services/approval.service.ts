import { ApiError, apiClient } from '@/services/api-client';
import {
  mapEnhancement,
  mapPreAuthDetail,
  mapPreAuthSummary,
  unwrapArray,
  unwrapResponse,
} from '@/services/mappers';
import { getPreAuthById } from '@/services/preauth.service';
import type {
  Enhancement,
  EnhancementDecisionRequest,
  PreAuth,
  PreAuthSummary,
  QueryPreAuthRequest,
  RejectPreAuthRequest,
} from '@/types/api';

function toPreAuthOrRefetch(rawData: unknown, preauthId: string): Promise<PreAuth> {
  const unwrapped = unwrapResponse(rawData, 'preauth');
  const candidate =
    unwrapped && typeof unwrapped.preauth === 'object' && unwrapped.preauth !== null
      ? (unwrapped.preauth as Record<string, unknown>)
      : unwrapped;
  if (candidate && (candidate.id !== undefined || candidate.preauth_id !== undefined)) {
    return Promise.resolve(mapPreAuthDetail(unwrapped));
  }
  return getPreAuthById(preauthId);
}

export async function listPendingQueue(emergencyOnly?: boolean): Promise<PreAuthSummary[]> {
  const response = await apiClient.get('/preauths', {
    params: {
      queue: 'pending',
      sort: 'oldest',
      ...(emergencyOnly ? { kind: 'emergency' } : {}),
    },
  });
  return unwrapArray(response.data, 'preauths').map(mapPreAuthSummary);
}

export async function openPreAuthForReview(preauthId: string): Promise<PreAuth> {
  const response = await apiClient.post(`/preauths/${preauthId}/open`);
  return toPreAuthOrRefetch(response.data, preauthId);
}

export async function queryPreAuth(
  preauthId: string,
  payload: QueryPreAuthRequest,
): Promise<PreAuth> {
  if (payload.remark.trim().length < 10) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Query remark must be at least 10 characters.',
    });
  }

  const response = await apiClient.post(`/preauths/${preauthId}/query`, payload);
  return toPreAuthOrRefetch(response.data, preauthId);
}

export async function approvePreAuth(preauthId: string): Promise<PreAuth> {
  const response = await apiClient.post(`/preauths/${preauthId}/approve`);
  return toPreAuthOrRefetch(response.data, preauthId);
}

export async function rejectPreAuth(
  preauthId: string,
  payload: RejectPreAuthRequest,
): Promise<PreAuth> {
  if (payload.remark.trim().length < 10) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Rejection remark must be at least 10 characters.',
    });
  }

  const response = await apiClient.post(`/preauths/${preauthId}/reject`, payload);
  return toPreAuthOrRefetch(response.data, preauthId);
}

export async function decideEnhancement(
  preauthId: string,
  version: number,
  payload: EnhancementDecisionRequest,
): Promise<Enhancement> {
  const response = await apiClient.post(`/preauths/${preauthId}/enhancements/${version}/decision`, {
    decision: payload.decision.toLowerCase(),
    ...(payload.remark ? { remark: payload.remark } : {}),
  });
  return mapEnhancement(unwrapResponse(response.data), preauthId);
}
