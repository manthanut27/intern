import React, { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { Stack, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getHomeRouteForRole } from '@/features/auth/role-routing';
import { subscribeToConnectivityAndAutoSync } from '@/features/offline/offline-draft.service';
import { useAuthStore } from '@/store/auth.store';
import type { MobileUserRole } from '@/types/api';

const ROLE_SEGMENT_MAP: Record<MobileUserRole, string> = {
  HOSPITAL_DESK: '(hospital)',
  MEDICAL_OFFICER: '(medical)',
  CLAIMS_MANAGER: '(claims)',
  MEMBER: '(member)',
};

const ROLE_SEGMENTS = new Set<string>(Object.values(ROLE_SEGMENT_MAP));

function AuthAndLifecycleGuard(): React.ReactElement | null {
  const router = useRouter();
  const segments = useSegments();

  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isRestoring = useAuthStore((s) => s.isRestoring);
  const restoreSession = useAuthStore((s) => s.restoreSession);
  const checkIdleTimeout = useAuthStore((s) => s.checkIdleTimeout);
  const logout = useAuthStore((s) => s.logout);

  // Restore persisted SecureStore session on mount
  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  // Monitor AppState & periodic timer for 30-min idle timeout (NFR-1)
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        void checkIdleTimeout();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    const interval = setInterval(() => {
      void checkIdleTimeout();
    }, 30_000);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [checkIdleTimeout]);

  // Auto-sync X-14 offline emergency drafts when connectivity returns
  useEffect(() => {
    if (!isAuthenticated || !user) {
      return;
    }
    const hospitalScope =
      user.role === 'HOSPITAL_DESK' ? (user.hospitalId ?? undefined) : undefined;
    const unsubscribe = subscribeToConnectivityAndAutoSync(hospitalScope);
    return unsubscribe;
  }, [isAuthenticated, user]);

  // Enforce role-based route protection
  useEffect(() => {
    if (isRestoring) {
      return;
    }

    const firstSegment = segments[0] as string | undefined;
    const inAuthGroup = firstSegment === '(auth)';

    if (!isAuthenticated || !user) {
      if (!inAuthGroup) {
        router.replace('/(auth)/login' as Href);
      }
      return;
    }

    if (user.role === 'ADMIN') {
      void logout();
      if (!inAuthGroup) {
        router.replace('/(auth)/login' as Href);
      }
      return;
    }

    const expectedGroup = ROLE_SEGMENT_MAP[user.role];
    const targetHome = getHomeRouteForRole(user.role);

    if (inAuthGroup || !firstSegment) {
      router.replace(targetHome as Href);
      return;
    }

    if (ROLE_SEGMENTS.has(firstSegment) && firstSegment !== expectedGroup) {
      router.replace(targetHome as Href);
    }
  }, [isRestoring, isAuthenticated, user, segments, router, logout]);

  return null;
}

export default function RootLayout(): React.ReactElement {
  const queryClientRef = useRef<QueryClient | null>(null);
  if (!queryClientRef.current) {
    queryClientRef.current = new QueryClient({
      defaultOptions: {
        queries: {
          retry: 1,
          staleTime: 30_000,
        },
      },
    });
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClientRef.current}>
        <StatusBar style="dark" />
        <AuthAndLifecycleGuard />
        <Stack screenOptions={{ headerShown: false }} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
