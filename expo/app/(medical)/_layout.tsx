import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, LoadingState, getTabBarScreenOptions } from '@/components';
import { useAuthStore } from '@/store/auth.store';

export default function MedicalLayout() {
  const insets = useSafeAreaInsets();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isRestoring = useAuthStore((s) => s.isRestoring);
  const user = useAuthStore((s) => s.user);

  if (isRestoring) {
    return <LoadingState fullScreen message="Verifying session..." />;
  }

  if (!isAuthenticated || user?.role !== 'MEDICAL_OFFICER') {
    return <Redirect href="/" />;
  }

  return (
    <Tabs screenOptions={getTabBarScreenOptions(insets.bottom, '#0d9488')}>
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
        name="pending"
        options={{
          title: 'Pending',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="time-outline"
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
        name="review/[id]"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
