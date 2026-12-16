import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import {
  clearStoredSessionCookie,
  normalizeApiError,
  registerActivityCallback,
  registerUnauthorizedCallback,
} from '@/services/api-client';
import * as authService from '@/services/auth.service';
import type { LoginRequest, MobileUserRole, User } from '@/types/api';

export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes (NFR-1)
export const ADMIN_REJECTION_MESSAGE = 'Admin portal is web-only';

const AUTH_STORAGE_KEY = 'health_preauth_auth_session';

interface PersistedSession {
  user: User;
  lastActivityAt: number;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isRestoring: boolean;
  lastActivityAt: number | null;
  error: string | null;
  login: (credentials: LoginRequest) => Promise<boolean>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  touchActivity: () => void;
  checkIdleTimeout: () => Promise<boolean>;
  clearError: () => void;
}

async function persistSession(session: PersistedSession): Promise<void> {
  try {
    await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // SecureStore may be unavailable on web
  }
}

async function readPersistedSession(): Promise<PersistedSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed?.user?.id || typeof parsed.lastActivityAt !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function clearPersistedSession(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY);
  } catch {
    // Ignore cleanup errors
  }
}

export function isMobileRole(role: User['role']): role is MobileUserRole {
  return role !== 'ADMIN';
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  isRestoring: true,
  lastActivityAt: null,
  error: null,

  login: async (credentials: LoginRequest): Promise<boolean> => {
    set({ isLoading: true, error: null });
    try {
      const response = await authService.login(credentials);
      const user = response.user;

      if (user.role === 'ADMIN') {
        await authService.logout();
        await clearPersistedSession();
        await clearStoredSessionCookie();
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          lastActivityAt: null,
          error: ADMIN_REJECTION_MESSAGE,
        });
        return false;
      }

      const now = Date.now();
      await persistSession({ user, lastActivityAt: now });
      set({
        user,
        isAuthenticated: true,
        isLoading: false,
        lastActivityAt: now,
        error: null,
      });
      return true;
    } catch (err) {
      const normalized = normalizeApiError(err);
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: normalized.message,
      });
      return false;
    }
  },

  logout: async (): Promise<void> => {
    set({ isLoading: true });
    await authService.logout();
    await clearPersistedSession();
    await clearStoredSessionCookie();
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      lastActivityAt: null,
      error: null,
    });
  },

  restoreSession: async (): Promise<void> => {
    set({ isRestoring: true });
    const stored = await readPersistedSession();
    if (!stored) {
      set({
        user: null,
        isAuthenticated: false,
        isRestoring: false,
        lastActivityAt: null,
      });
      return;
    }

    if (stored.user.role === 'ADMIN') {
      await clearPersistedSession();
      await clearStoredSessionCookie();
      set({
        user: null,
        isAuthenticated: false,
        isRestoring: false,
        lastActivityAt: null,
        error: ADMIN_REJECTION_MESSAGE,
      });
      return;
    }

    const elapsed = Date.now() - stored.lastActivityAt;
    if (elapsed >= IDLE_TIMEOUT_MS) {
      await authService.logout();
      await clearPersistedSession();
      await clearStoredSessionCookie();
      set({
        user: null,
        isAuthenticated: false,
        isRestoring: false,
        lastActivityAt: null,
        error: 'Session expired after 30 minutes of inactivity.',
      });
      return;
    }

    const refreshedNow = Date.now();
    await persistSession({ user: stored.user, lastActivityAt: refreshedNow });
    set({
      user: stored.user,
      isAuthenticated: true,
      isRestoring: false,
      lastActivityAt: refreshedNow,
      error: null,
    });
  },

  touchActivity: (): void => {
    const { user, isAuthenticated } = get();
    if (!isAuthenticated || !user) return;
    const now = Date.now();
    set({ lastActivityAt: now });
    void persistSession({ user, lastActivityAt: now });
  },

  checkIdleTimeout: async (): Promise<boolean> => {
    const { isAuthenticated, lastActivityAt } = get();
    if (!isAuthenticated || !lastActivityAt) return false;

    if (Date.now() - lastActivityAt >= IDLE_TIMEOUT_MS) {
      await get().logout();
      set({ error: 'Session expired after 30 minutes of inactivity.' });
      return true;
    }
    return false;
  },

  clearError: (): void => set({ error: null }),
}));

registerActivityCallback(() => {
  useAuthStore.getState().touchActivity();
});

registerUnauthorizedCallback(() => {
  const state = useAuthStore.getState();
  if (state.isAuthenticated) {
    void state.logout();
  }
});
