import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  ConfirmationDialog,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { useAuthStore } from '@/store/auth.store';

export default function ClaimsProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const isLoading = useAuthStore((s) => s.isLoading);

  const [confirmVisible, setConfirmVisible] = useState(false);

  const handleConfirmLogout = async () => {
    setConfirmVisible(false);
    await logout();
    router.replace('/');
  };

  return (
    <ScreenContainer
      header={<AppHeader title="Profile" />}
    >
      <View style={styles.content}>
        <AppCard elevated style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="briefcase-outline" size={28} color={colors.primary} />
          </View>
          <Text style={styles.name}>{user?.fullName ?? 'Claims Manager'}</Text>
          <Text style={styles.username}>{user?.email ?? user?.username ?? '—'}</Text>
          <StatusBadge
            status="APPROVED"
            label="CLAIMS MANAGER"
            tone="info"
            style={styles.roleBadge}
          />
        </AppCard>

        <AppCard style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>User ID</Text>
            <Text style={styles.infoValue}>{user?.id ?? '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Username</Text>
            <Text style={styles.infoValue}>{user?.username ?? '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Dual-Approver Threshold</Text>
            <Text style={styles.infoValue}>&gt; ₹1,00,000</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Session Timeout</Text>
            <Text style={styles.infoValue}>30 minutes idle</Text>
          </View>
        </AppCard>

        <PrimaryButton
          title="Sign Out"
          variant="danger"
          onPress={() => setConfirmVisible(true)}
          loading={isLoading}
          icon={<Ionicons name="log-out-outline" size={18} color={colors.white} />}
          fullWidth
        />
      </View>

      <ConfirmationDialog
        visible={confirmVisible}
        title="Sign Out"
        message="Sign out of your Claims Manager session?"
        confirmLabel="Sign Out"
        destructive
        loading={isLoading}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setConfirmVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  profileCard: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.xs,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radii.full,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  name: {
    ...typography.h2,
    textAlign: 'center',
  },
  username: {
    ...typography.bodySmall,
    textAlign: 'center',
  },
  roleBadge: {
    marginTop: spacing.xs,
  },
  infoCard: {
    gap: spacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoLabel: {
    ...typography.bodySmall,
  },
  infoValue: {
    ...typography.label,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
});
