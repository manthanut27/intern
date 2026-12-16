import React, { useEffect } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, LoadingState, getTabBarScreenOptions } from '@/components';
import { subscribeToConnectivityAndAutoSync } from '@/features/offline/offline-draft.service';
import { useAuthStore } from '@/store/auth.store';

export default function HospitalLayout() {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isRestoring = useAuthStore((s) => s.isRestoring);

  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'HOSPITAL_DESK') {
      return;
    }
    const unsubscribe = subscribeToConnectivityAndAutoSync(
      user.hospitalId ?? undefined,
    );
    return unsubscribe;
  }, [isAuthenticated, user?.hospitalId, user?.role]);

  if (isRestoring) {
    return <LoadingState fullScreen message="Verifying hospital session..." />;
  }

  if (!isAuthenticated || !user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (user.role !== 'HOSPITAL_DESK') {
    return <Redirect href="/" />;
  }

  return (
    <Tabs screenOptions={getTabBarScreenOptions(insets.bottom, '#059669')}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="grid-outline"
              size={size}
              color={typeof color === 'string' ? color : undefined}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="members/index"
        options={{
          title: 'Members',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="people-outline"
              size={size}
              color={typeof color === 'string' ? color : undefined}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="preauth/emergency"
        options={{
          title: 'Pre-Auth',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="heart-pulse"
              size={size}
              color={typeof color === 'string' ? color : undefined}
              animation={focused ? 'pulse' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="requests/index"
        options={{
          title: 'Requests',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="document-text-outline"
              size={size}
              color={typeof color === 'string' ? color : undefined}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="person-outline"
              size={size}
              color={typeof color === 'string' ? color : undefined}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="members/[id]"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="requests/[id]"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="users/index"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="users/new"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
