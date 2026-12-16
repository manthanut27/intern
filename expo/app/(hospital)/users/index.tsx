import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  AppCard,
  AppHeader,
  AppIcon,
  EmptyState,
  ErrorState,
  LoadingState,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { listHospitalUsers } from '@/services/user.service';
import { useAuthStore } from '@/store/auth.store';
import type { HospitalUserItem } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

export default function HospitalUsersListScreen(): React.ReactElement {
  const router = useRouter();
  const params = useLocalSearchParams<{ created?: string }>();
  const user = useAuthStore((s) => s.user);

  const [users, setUsers] = useState<HospitalUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await listHospitalUsers();
      setUsers(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadUsers(false);
    }, [loadUsers]),
  );

  const header = (
    <AppHeader
      title="User Management"
      subtitle={user?.hospitalName || undefined}
      showBack
      onBackPress={() => router.back()}
      rightAction={
        <PrimaryButton
          title="Add User"
          onPress={() => router.push('/(hospital)/users/new' as never)}
          style={styles.headerAddBtn}
        />
      }
    />
  );

  return (
    <ScreenContainer
      header={header}
      refreshing={refreshing}
      onRefresh={() => void loadUsers(true)}
    >
      {params.created ? (
        <View style={styles.successBanner}>
          <AppIcon name="checkmark-circle-outline" size={18} color={colors.success} />
          <Text style={styles.successText}>
            User {params.created} created successfully.
          </Text>
        </View>
      ) : null}

      {loading && !refreshing ? (
        <LoadingState message="Loading hospital users..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadUsers(false)} />
      ) : users.length === 0 ? (
        <EmptyState
          title="No hospital users found"
          description="Add a Hospital Desk user for this hospital."
          icon="people-outline"
          actionLabel="Add User"
          onActionPress={() => router.push('/(hospital)/users/new' as never)}
        />
      ) : (
        <View style={styles.list}>
          {users.map((item) => (
            <AppCard key={item.id} style={styles.userCard}>
              <View style={styles.cardTop}>
                <View style={styles.titleBlock}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.username}>@{item.username}</Text>
                </View>
                <StatusBadge
                  status={item.active ? 'APPROVED' : 'CANCELLED'}
                  label={item.active ? 'Active' : 'Inactive'}
                  tone={item.active ? 'success' : 'neutral'}
                  size="sm"
                />
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaText}>
                  Hospital Desk · {item.hospitalName ?? 'Assigned Hospital'}
                </Text>
                {item.createdAt ? (
                  <Text style={styles.dateText}>
                    {formatDateTimeIST(item.createdAt)}
                  </Text>
                ) : null}
              </View>
            </AppCard>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerAddBtn: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  successText: {
    flex: 1,
    ...typography.bodySmall,
    color: colors.success,
    fontWeight: '600',
  },
  list: {
    gap: spacing.md,
  },
  userCard: {
    gap: spacing.sm,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  username: {
    ...typography.bodySmall,
    color: colors.primary,
    fontWeight: '500',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  dateText: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
