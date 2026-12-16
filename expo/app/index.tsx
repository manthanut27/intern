import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect, type Href } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { getHomeRouteForRole } from '@/features/auth/role-routing';
import { useAuthStore } from '@/store/auth.store';

export default function IndexScreen(): React.ReactElement {
  const isRestoring = useAuthStore((s) => s.isRestoring);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  if (!isRestoring) {
    if (isAuthenticated && user && user.role !== 'ADMIN') {
      return <Redirect href={getHomeRouteForRole(user.role) as Href} />;
    }
    return <Redirect href={'/(auth)/login' as Href} />;
  }

  return (
    <View style={styles.container}>
      <View style={styles.logoBadge}>
        <AppIcon name="shield-pulse" size={32} color={colors.primary} animation="pulse" />
      </View>
      <Text style={styles.title}>Health Cashless Pre-Auth</Text>
      <Text style={styles.subtitle}>Restoring secure session...</Text>
      <ActivityIndicator
        size="large"
        color={colors.primary}
        style={styles.spinner}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
  },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: radii.xl,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h2,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  subtitle: {
    ...typography.bodySmall,
    textAlign: 'center',
  },
  spinner: {
    marginTop: spacing.xl,
  },
});
