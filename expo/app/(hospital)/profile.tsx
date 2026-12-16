import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  AppIcon,
  ConfirmationDialog,
  LoadingState,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, spacing, typography } from '@/constants/theme';
import { IDLE_TIMEOUT_MS, useAuthStore } from '@/store/auth.store';
import { formatDateTimeIST } from '@/utils/format';

export default function HospitalProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const lastActivityAt = useAuthStore((s) => s.lastActivityAt);
  const isLoading = useAuthStore((s) => s.isLoading);
  const logout = useAuthStore((s) => s.logout);

  const [isOnline, setIsOnline] = useState(true);
  const [logoutConfirmVisible, setLogoutConfirmVisible] = useState(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const handleConfirmLogout = async () => {
    setLogoutConfirmVisible(false);
    await logout();
    router.replace('/(auth)/login');
  };

  const header = (
    <AppHeader
      title="Profile & Session"
      subtitle={user?.hospitalName || undefined}
      isOffline={!isOnline}
      onNotificationPress={() => router.push('/notifications' as never)}
    />
  );

  if (!user) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <LoadingState fullScreen message="Loading profile..." />
      </ScreenContainer>
    );
  }

  const idleMinutes = Math.round(IDLE_TIMEOUT_MS / 60_000);
  const lastActivityIso = lastActivityAt
    ? new Date(lastActivityAt).toISOString()
    : null;
  const expiresAtIso = lastActivityAt
    ? new Date(lastActivityAt + IDLE_TIMEOUT_MS).toISOString()
    : null;

  return (
    <ScreenContainer header={header}>
      {/* Staff Info */}
      <SectionHeader title="Staff Information" />
      <AppCard style={styles.card}>
        <View style={styles.profileTop}>
          <View style={styles.avatar}>
            <Ionicons name="person-outline" size={26} color={colors.primary} />
          </View>
          <View style={styles.flexOne}>
            <Text style={styles.fullName}>{user.fullName}</Text>
            <Text style={styles.username}>{user.username}</Text>
          </View>
          <StatusBadge status="HOSPITAL_DESK" label="Hospital Desk" tone="info" size="sm" />
        </View>

        <View style={styles.divider} />

        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Staff ID</Text>
            <Text style={styles.infoValue}>{user.id}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Email</Text>
            <Text style={styles.infoValue}>{user.email ?? user.username}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Role</Text>
            <Text style={styles.infoValue}>{user.role}</Text>
          </View>
        </View>
      </AppCard>

      {/* Assigned Hospital */}
      <SectionHeader title="Assigned Hospital" />
      <AppCard style={styles.card}>
        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Hospital Name</Text>
            <Text style={styles.infoValue}>
              {user.hospitalName ?? 'Not Assigned'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Hospital ID</Text>
            <Text style={styles.infoValue}>{user.hospitalId ?? '—'}</Text>
          </View>
        </View>
      </AppCard>

      {/* Session Timeout Info */}
      <SectionHeader title="Session & Security" />
      <AppCard style={styles.card}>
        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Idle Timeout Policy</Text>
            <Text style={styles.infoValue}>{idleMinutes} minutes</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Last Activity</Text>
            <Text style={styles.infoValue}>{formatDateTimeIST(lastActivityIso)}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Session Expires At</Text>
            <Text style={styles.infoValue}>{formatDateTimeIST(expiresAtIso)}</Text>
          </View>
        </View>
      </AppCard>

      {/* User Management (Hospital Desk only) */}
      <SectionHeader title="User Management" />
      <AppCard style={styles.card}>
        <Text style={styles.userMgmtText}>
          Manage Hospital Desk accounts for {user.hospitalName ?? 'your hospital'}.
        </Text>
        <View style={styles.userMgmtActions}>
          <SecondaryButton
            title="Manage Users"
            onPress={() => router.push('/(hospital)/users' as never)}
            style={styles.flexOne}
            icon={<AppIcon name="people-outline" size={18} color={colors.primary} />}
          />
          <PrimaryButton
            title="Add User"
            onPress={() => router.push('/(hospital)/users/new' as never)}
            style={styles.flexOne}
            icon={<AppIcon name="add-circle-outline" size={18} color={colors.white} />}
          />
        </View>
      </AppCard>

      {/* Logout */}
      <View style={styles.logoutWrap}>
        <PrimaryButton
          title="Log Out"
          variant="danger"
          onPress={() => setLogoutConfirmVisible(true)}
          loading={isLoading}
          fullWidth
          icon={<Ionicons name="log-out-outline" size={20} color={colors.white} />}
        />
      </View>

      <ConfirmationDialog
        visible={logoutConfirmVisible}
        title="Log Out"
        message="Log out of Hospital Desk?"
        confirmLabel="Log Out"
        destructive
        loading={isLoading}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setLogoutConfirmVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
    gap: 2,
  },
  fullName: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  username: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  infoGrid: {
    gap: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoLabel: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  infoValue: {
    ...typography.label,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  logoutWrap: {
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  userMgmtText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  userMgmtActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
