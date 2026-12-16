import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon, LoadingState, getTabBarScreenOptions } from '@/components';
import { colors } from '@/constants/theme';
import { useAuthStore } from '@/store/auth.store';

export default function MemberLayout(): React.ReactElement {
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, isRestoring } = useAuthStore();

  if (isRestoring) {
    return <LoadingState fullScreen message="Checking session..." />;
  }

  if (!isAuthenticated || user?.role !== 'MEMBER') {
    return <Redirect href="/" />;
  }

  return (
    <Tabs screenOptions={getTabBarScreenOptions(insets.bottom, '#10b981')}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="home-outline"
              size={size}
              color={typeof color === 'string' ? color : colors.textMuted}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cover"
        options={{
          title: 'Cover',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="shield-checkmark-outline"
              size={size}
              color={typeof color === 'string' ? color : colors.textMuted}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="preauths"
        options={{
          title: 'Pre-Auths',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="document-text-outline"
              size={size}
              color={typeof color === 'string' ? color : colors.textMuted}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="card"
        options={{
          title: 'E-Card',
          tabBarIcon: ({ color, size, focused }) => (
            <AppIcon
              name="qr-code-outline"
              size={size}
              color={typeof color === 'string' ? color : colors.textMuted}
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
              color={typeof color === 'string' ? color : colors.textMuted}
              animation={focused ? 'pop' : 'none'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
