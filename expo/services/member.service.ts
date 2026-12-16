import { apiClient } from '@/services/api-client';
import {
  mapCoverSummary,
  mapHospital,
  mapMemberContext,
  mapPreAuthSummary,
  unwrapArray,
  unwrapResponse,
} from '@/services/mappers';
import type { CoverSummary, Hospital, Member, PreAuthSummary } from '@/types/api';

export async function searchMembers(query: string): Promise<Member[]> {
  const response = await apiClient.get('/members', {
    params: { q: query },
  });
  return unwrapArray(response.data, 'members').map(mapMemberContext);
}

export async function getMemberById(memberId: string): Promise<Member> {
  const response = await apiClient.get(`/members/${memberId}`);
  return mapMemberContext(unwrapResponse(response.data, 'member'));
}

export async function getMyCover(): Promise<{ member: Member; cover: CoverSummary }> {
  const response = await apiClient.get('/me/cover');
  const raw = unwrapResponse<Record<string, unknown>>(response.data);
  const member = mapMemberContext(raw);
  const cover = raw.cover
    ? mapCoverSummary(raw.cover as Record<string, unknown>, raw.policy as Record<string, unknown> | undefined)
    : member.cover;
  return { member, cover };
}

export async function getMyPreauths(): Promise<PreAuthSummary[]> {
  const response = await apiClient.get('/me/preauths');
  return unwrapArray(response.data, 'preauths').map(mapPreAuthSummary);
}

export async function getHospitals(city?: string): Promise<Hospital[]> {
  const response = await apiClient.get('/hospitals', {
    params: city ? { city } : undefined,
  });
  return unwrapArray(response.data, 'hospitals').map(mapHospital);
}
