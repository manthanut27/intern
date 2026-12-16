import {
  apiClient,
  clearStoredSessionCookie,
  setStoredSessionCookie,
} from '@/services/api-client';
import type { ApiSuccessResponse, LoginRequest, LoginResponse, User, UserRole } from '@/types/api';

const ROLE_MAP: Record<string, UserRole> = {
  hospital_desk: 'HOSPITAL_DESK',
  medical_officer: 'MEDICAL_OFFICER',
  claims_manager: 'CLAIMS_MANAGER',
  member: 'MEMBER',
  admin: 'ADMIN',
};

interface BackendUser {
  id: string | number;
  username: string;
  email?: string;
  fullName?: string;
  name?: string;
  role: string;
  hospitalId?: string | null;
  hospital_id?: number | string | null;
  hospitalName?: string | null;
  hospital_name?: string | null;
  memberId?: string | null;
  member_id?: number | string | null;
}

interface BackendLoginPayload {
  user: BackendUser;
  token?: string;
  sessionToken?: string;
  expiresAt?: string;
}

function normalizeRole(role: string): UserRole {
  const key = role.trim().toLowerCase();
  if (key in ROLE_MAP) {
    return ROLE_MAP[key];
  }
  return role.trim().toUpperCase() as UserRole;
}

function normalizeUser(raw: BackendUser): User {
  const hospitalIdRaw = raw.hospitalId ?? raw.hospital_id;
  const memberIdRaw = raw.memberId ?? raw.member_id;
  return {
    id: String(raw.id),
    username: raw.username,
    email: raw.email,
    fullName: raw.fullName ?? raw.name ?? raw.username,
    role: normalizeRole(raw.role),
    hospitalId: hospitalIdRaw !== undefined && hospitalIdRaw !== null ? String(hospitalIdRaw) : null,
    hospitalName: raw.hospitalName ?? raw.hospital_name ?? null,
    memberId: memberIdRaw !== undefined && memberIdRaw !== null ? String(memberIdRaw) : null,
  };
}

function unwrapData<T>(payload: ApiSuccessResponse<T> | T): T {
  if (
    payload !== null &&
    typeof payload === 'object' &&
    'data' in payload &&
    (payload as ApiSuccessResponse<T>).data !== undefined
  ) {
    return (payload as ApiSuccessResponse<T>).data;
  }
  return payload as T;
}

export async function login(payload: LoginRequest): Promise<LoginResponse> {
  const response = await apiClient.post<ApiSuccessResponse<BackendLoginPayload> | BackendLoginPayload>(
    '/auth/login',
    payload,
  );
  const raw = unwrapData<BackendLoginPayload>(response.data);
  const sessionToken = raw.sessionToken ?? raw.token;
  if (sessionToken) {
    await setStoredSessionCookie(sessionToken);
  }
  return {
    user: normalizeUser(raw.user),
    sessionToken,
    expiresAt: raw.expiresAt,
  };
}

export async function logout(): Promise<void> {
  try {
    await apiClient.post('/auth/logout');
  } catch {
    // Clear local session even if server is unreachable
  }
  await clearStoredSessionCookie();
}

export async function getMe(): Promise<User | null> {
  const response = await apiClient.get<
    ApiSuccessResponse<{ user: BackendUser }> | { user: BackendUser }
  >('/auth/me');
  const data = unwrapData<{ user: BackendUser }>(response.data);
  return normalizeUser(data.user);
}
