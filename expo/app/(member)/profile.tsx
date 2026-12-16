import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { getMyCover } from '@/services/member.service';
import { useAuthStore } from '@/store/auth.store';
import type { Member } from '@/types/api';
import { formatDateIST } from '@/utils/format';

export default function MemberProfileScreen(): React.ReactElement {
  const router = useRouter();
  const { user, logout, isLoading: isAuthLoading } = useAuthStore();

  const [member, setMember] = useState<Member | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoutVisible, setLogoutVisible] = useState(false);

  const loadProfile = useCallback(async (refreshing = false) => {
    if (refreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const result = await getMyCover();
      setMember(result.member);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile(false);
  }, [loadProfile]);

  const handleConfirmLogout = async () => {
    await logout();
    setLogoutVisible(false);
    router.replace('/');
  };

  const displayName = member?.name ?? user?.fullName ?? 'Member';
  const displayEmail = user?.email ?? user?.username ?? '—';

  return (
    <ScreenContainer
      refreshing={isRefreshing}
      onRefresh={() => void loadProfile(true)}
      header={<AppHeader title="Profile" />}
    >
      {isLoading ? (
        <LoadingState message="Loading your profile..." />
      ) : error && !user ? (
        <ErrorState
          title="Unable to load profile"
          message={error}
          onRetry={() => void loadProfile(false)}
        />
      ) : !user && !member ? (
        <EmptyState
          icon="person-outline"
          title="Profile Unavailable"
          description="No active member session was found."
        />
      ) : (
        <View style={styles.stack}>
          {error ? (
            <ErrorState
              title="Could not refresh policy details"
              message={error}
              onRetry={() => void loadProfile(false)}
            />
          ) : null}

          {/* Identity Header Card */}
          <AppCard elevated>
            <View style={styles.identityRow}>
              <View style={styles.avatar}>
                <Ionicons name="person" size={28} color={colors.primary} />
              </View>
              <View style={styles.identityText}>
                <Text style={styles.name}>{displayName}</Text>
                <Text style={styles.email}>{displayEmail}</Text>
              </View>
              <StatusBadge status="MEMBER" label="Member" tone="info" />
            </View>
          </AppCard>

          {/* Member Details */}
          <AppCard>
            <SectionHeader title="Member Information" />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Member ID</Text>
              <Text style={styles.detailValue}>
                {member?.id ?? user?.memberId ?? '—'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Member Number</Text>
              <Text style={styles.detailValue}>{member?.memberNo ?? '—'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Policy Number</Text>
              <Text style={styles.detailValue}>{member?.policyNumber ?? '—'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Relation</Text>
              <Text style={styles.detailValue}>{member?.relation ?? '—'}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Date of Birth</Text>
              <Text style={styles.detailValue}>
                {member?.dateOfBirth ? formatDateIST(member.dateOfBirth) : '—'}
              </Text>
            </View>
            <View style={[styles.detailRow, styles.detailRowLast]}>
              <Text style={styles.detailLabel}>Mobile</Text>
              <Text style={styles.detailValue}>{member?.mobile ?? '—'}</Text>
            </View>
          </AppCard>

          {/* Logout Action */}
          <PrimaryButton
            title="Log Out"
            variant="danger"
            onPress={() => setLogoutVisible(true)}
            icon={<Ionicons name="log-out-outline" size={18} color={colors.white} />}
            fullWidth
          />
        </View>
      )}

      <ConfirmationDialog
        visible={logoutVisible}
        title="Log Out"
        message="Are you sure you want to log out of your member account?"
        confirmLabel="Log Out"
        cancelLabel="Cancel"
        destructive
        loading={isAuthLoading}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setLogoutVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.h3,
  },
  email: {
    ...typography.bodySmall,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  detailRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  detailLabel: {
    ...typography.bodySmall,
  },
  detailValue: {
    ...typography.label,
    textAlign: 'right',
  },
});
