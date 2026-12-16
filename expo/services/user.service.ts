import { apiClient } from '@/services/api-client';
import type {
  CreateHospitalUserRequest,
  HospitalUserItem,
  UserRole,
} from '@/types/api';

interface BackendHospitalUserRow {
  id: number | string;
  username: string;
  name: string;
  role: string;
  hospital_id?: number | string | null;
  hospital_name?: string | null;
  active?: number | boolean;
  created_at?: string;
}

function normalizeUserRow(row: BackendHospitalUserRow): HospitalUserItem {
  const roleKey = (row.role ?? 'hospital_desk').trim().toUpperCase() as UserRole;
  return {
    id: String(row.id),
    username: row.username,
    name: row.name,
    role: roleKey,
    hospitalId:
      row.hospital_id !== undefined && row.hospital_id !== null
        ? String(row.hospital_id)
        : null,
    hospitalName: row.hospital_name ?? null,
    active: row.active === undefined ? true : Boolean(row.active),
    createdAt: row.created_at ?? '',
  };
}

export async function listHospitalUsers(): Promise<HospitalUserItem[]> {
  const response = await apiClient.get<{ users?: BackendHospitalUserRow[] }>('/users');
  const rows = Array.isArray(response.data?.users) ? response.data.users : [];
  return rows.map(normalizeUserRow);
}

export async function createHospitalUser(
  payload: CreateHospitalUserRequest,
): Promise<HospitalUserItem> {
  const response = await apiClient.post<{ user: BackendHospitalUserRow }>('/users', {
    username: payload.username.trim(),
    name: payload.name.trim(),
    password: payload.password,
  });
  return normalizeUserRow(response.data.user);
}
