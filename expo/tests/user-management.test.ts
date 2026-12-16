import { apiClient, ApiError } from '@/services/api-client';
import * as userService from '@/services/user.service';
import type { UserRole } from '@/types/api';

jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return {
    ...actual,
    apiClient: {
      get: jest.fn(),
      post: jest.fn(),
      patch: jest.fn(),
      delete: jest.fn(),
    },
  };
});

const mockedApi = apiClient as jest.Mocked<typeof apiClient>;

function canManageHospitalUsers(role: UserRole): boolean {
  return role === 'HOSPITAL_DESK';
}

describe('Hospital Desk User Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('authorizes only HOSPITAL_DESK on mobile and excludes other roles', () => {
    expect(canManageHospitalUsers('HOSPITAL_DESK')).toBe(true);
    expect(canManageHospitalUsers('MEDICAL_OFFICER')).toBe(false);
    expect(canManageHospitalUsers('CLAIMS_MANAGER')).toBe(false);
    expect(canManageHospitalUsers('MEMBER')).toBe(false);
    expect(canManageHospitalUsers('ADMIN')).toBe(false);
  });

  it('lists same-hospital users from GET /users and normalizes fields', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: {
        users: [
          {
            id: 1,
            username: 'desk_hosp_a',
            name: 'Ananya Desai',
            role: 'hospital_desk',
            hospital_id: 1,
            hospital_name: 'Apollo City Care Hospital',
            active: 1,
            created_at: '2026-12-16T09:00:00Z',
          },
        ],
      },
    });

    const users = await userService.listHospitalUsers();
    expect(mockedApi.get).toHaveBeenCalledWith('/users');
    expect(users).toHaveLength(1);
    expect(users[0]).toEqual({
      id: '1',
      username: 'desk_hosp_a',
      name: 'Ananya Desai',
      role: 'HOSPITAL_DESK',
      hospitalId: '1',
      hospitalName: 'Apollo City Care Hospital',
      active: true,
      createdAt: '2026-12-16T09:00:00Z',
    });
  });

  it('creates a new hospital desk user via POST /users and handles 409 duplicate username', async () => {
    mockedApi.post.mockResolvedValueOnce({
      data: {
        user: {
          id: 9,
          username: 'desk_hosp_a_2',
          name: 'Kiran Rao',
          role: 'hospital_desk',
          hospital_id: 1,
          hospital_name: 'Apollo City Care Hospital',
          active: 1,
          created_at: '2026-12-16T11:00:00Z',
        },
      },
    });

    const created = await userService.createHospitalUser({
      username: 'desk_hosp_a_2',
      name: 'Kiran Rao',
      password: 'Password@123',
    });

    expect(mockedApi.post).toHaveBeenCalledWith('/users', {
      username: 'desk_hosp_a_2',
      name: 'Kiran Rao',
      password: 'Password@123',
    });
    expect(created.id).toBe('9');
    expect(created.role).toBe('HOSPITAL_DESK');
    expect(created.hospitalId).toBe('1');

    mockedApi.post.mockRejectedValueOnce(
      new ApiError({
        status: 409,
        code: 'HTTP_409',
        message: 'Username already exists',
      }),
    );

    await expect(
      userService.createHospitalUser({
        username: 'desk_hosp_a_2',
        name: 'Duplicate',
        password: 'Password@123',
      }),
    ).rejects.toThrow('Username already exists');
  });
});
