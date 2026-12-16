import * as SecureStore from 'expo-secure-store';
import { loginSchema } from '@/features/auth/auth.schema';
import { getHomeRouteForRole, getRoleDisplayName } from '@/features/auth/role-routing';
import { apiClient } from '@/services/api-client';
import {
  ADMIN_REJECTION_MESSAGE,
  IDLE_TIMEOUT_MS,
  useAuthStore,
} from '@/store/auth.store';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return {
    ...actual,
    apiClient: {
      get: jest.fn(),
      post: jest.fn(),
      patch: jest.fn(),
    },
  };
});

const mockedPost = apiClient.post as jest.Mock;

describe('role routing', () => {
  it('maps each mobile role to its dashboard route and blocks ADMIN to login', () => {
    expect(getHomeRouteForRole('HOSPITAL_DESK')).toBe('/(hospital)/dashboard');
    expect(getHomeRouteForRole('MEDICAL_OFFICER')).toBe('/(medical)/dashboard');
    expect(getHomeRouteForRole('CLAIMS_MANAGER')).toBe('/(claims)/dashboard');
    expect(getHomeRouteForRole('MEMBER')).toBe('/(member)/dashboard');
    expect(getHomeRouteForRole('ADMIN')).toBe('/(auth)/login');
  });

  it('returns human-readable role display names', () => {
    expect(getRoleDisplayName('HOSPITAL_DESK')).toBe('Hospital Desk');
    expect(getRoleDisplayName('MEDICAL_OFFICER')).toBe('Medical Officer');
    expect(getRoleDisplayName('CLAIMS_MANAGER')).toBe('Claims Manager');
    expect(getRoleDisplayName('MEMBER')).toBe('Member');
    expect(getRoleDisplayName('ADMIN')).toBe('Admin (Web Only)');
  });
});

describe('loginSchema validation', () => {
  it('accepts valid credentials and trims username', () => {
    const parsed = loginSchema.safeParse({
      username: '  desk@hospital.in  ',
      password: 'Password@123',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.username).toBe('desk@hospital.in');
    }
  });

  it('rejects empty username or password', () => {
    const missingUser = loginSchema.safeParse({ username: '   ', password: 'Password@123' });
    expect(missingUser.success).toBe(false);
    if (!missingUser.success) {
      expect(missingUser.error.issues[0]?.message).toBe('Username or email is required');
    }

    const missingPass = loginSchema.safeParse({ username: 'desk@hospital.in', password: '' });
    expect(missingPass.success).toBe(false);
    if (!missingPass.success) {
      expect(missingPass.error.issues[0]?.message).toBe('Password is required');
    }
  });
});

describe('useAuthStore mobile auth & 30-min idle timeout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
    (SecureStore.deleteItemAsync as jest.Mock).mockResolvedValue(undefined);
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      isRestoring: false,
      lastActivityAt: null,
      error: null,
    });
  });

  it('blocks ADMIN login on mobile with web-only rejection message', async () => {
    mockedPost.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          user: {
            id: 'usr_admin_01',
            username: 'admin@insurer.in',
            fullName: 'Admin User',
            role: 'ADMIN',
          },
          sessionToken: 'tok_admin',
        },
      },
    });

    const ok = await useAuthStore.getState().login({
      username: 'admin@insurer.in',
      password: 'Password@123',
    });

    expect(ok).toBe(false);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.user).toBeNull();
    expect(state.error).toBe(ADMIN_REJECTION_MESSAGE);
  });

  it('logs in valid mobile role and persists session', async () => {
    mockedPost.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          user: {
            id: 'usr_desk_01',
            username: 'desk@hospital.in',
            fullName: 'Hospital Desk User',
            role: 'HOSPITAL_DESK',
            hospitalId: 'hos_001',
            hospitalName: 'Network Hospital',
          },
          sessionToken: 'tok_desk',
        },
      },
    });

    const ok = await useAuthStore.getState().login({
      username: 'desk@hospital.in',
      password: 'Password@123',
    });

    expect(ok).toBe(true);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.user?.role).toBe('HOSPITAL_DESK');
    expect(state.lastActivityAt).not.toBeNull();
    expect(SecureStore.setItemAsync).toHaveBeenCalled();
  });

  it('enforces 30-minute idle timeout on checkIdleTimeout and restoreSession', async () => {
    expect(IDLE_TIMEOUT_MS).toBe(30 * 60 * 1000);

    mockedPost.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          user: {
            id: 'usr_mo_01',
            username: 'mo@insurer.in',
            fullName: 'Medical Officer',
            role: 'MEDICAL_OFFICER',
          },
          sessionToken: 'tok_mo',
        },
      },
    });

    await useAuthStore.getState().login({
      username: 'mo@insurer.in',
      password: 'Password@123',
    });

    // Within 30 minutes -> stays active
    useAuthStore.setState({ lastActivityAt: Date.now() - 10 * 60 * 1000 });
    expect(await useAuthStore.getState().checkIdleTimeout()).toBe(false);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);

    // Past 30 minutes -> logs out with expiry message
    useAuthStore.setState({ lastActivityAt: Date.now() - IDLE_TIMEOUT_MS - 1000 });
    expect(await useAuthStore.getState().checkIdleTimeout()).toBe(true);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().error).toBe('Session expired after 30 minutes of inactivity.');

    // Persisted session older than 30 minutes is rejected on restoreSession
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({
        user: {
          id: 'usr_mem_01',
          username: 'member@insurer.in',
          email: 'member@insurer.in',
          fullName: 'Rohan Sharma',
          role: 'MEMBER',
          memberId: 'mem_001',
        },
        lastActivityAt: Date.now() - IDLE_TIMEOUT_MS - 5000,
      }),
    );

    await useAuthStore.getState().restoreSession();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().error).toBe('Session expired after 30 minutes of inactivity.');
  });
});
