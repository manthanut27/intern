import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import {
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  MoneyText,
  ScreenContainer,
  SearchInput,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { listPreAuths } from '@/services/preauth.service';
import { useAuthStore } from '@/store/auth.store';
import type { PreAuthStatus, PreAuthSummary } from '@/types/api';
import { formatDateTimeIST, getSlaStatus } from '@/utils/format';

const STATUS_FILTERS: { label: string; value: 'ALL' | PreAuthStatus }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Submitted', value: 'SUBMITTED' },
  { label: 'Under Review', value: 'UNDER_REVIEW' },
  { label: 'Query', value: 'QUERY' },
  { label: 'Approved', value: 'APPROVED' },
  { label: 'Admitted', value: 'ADMITTED' },
  { label: 'Discharged', value: 'DISCHARGED' },
  { label: 'Settled', value: 'SETTLED' },
  { label: 'Paid', value: 'PAID' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Draft', value: 'DRAFT' },
];

function mapPreAuthBadgeStatus(status: PreAuthStatus): string {
  return status === 'QUERY' ? 'QUERY_RAISED' : status;
}

export default function HospitalRequestsListScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const hospitalId = user?.hospitalId ?? undefined;

  const [isOnline, setIsOnline] = useState(true);
  const [requests, setRequests] = useState<PreAuthSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PreAuthStatus>('ALL');

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const loadRequests = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await listPreAuths();
        const scoped = hospitalId
          ? list.filter((p) => p.hospitalId === hospitalId)
          : list;
        setRequests(scoped);
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [hospitalId],
  );

  useFocusEffect(
    useCallback(() => {
      void loadRequests(false);
    }, [loadRequests]),
  );

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.referenceNo.toLowerCase().includes(q) ||
        item.memberName.toLowerCase().includes(q) ||
        item.memberNo.toLowerCase().includes(q) ||
        item.diagnosisCode.toLowerCase().includes(q)
      );
    });
  }, [requests, searchQuery, statusFilter]);

  const header = (
    <AppHeader
      title="Pre-Auth Requests"
      subtitle={user?.hospitalName || undefined}
      isOffline={!isOnline}
      onNotificationPress={() => router.push('/notifications' as never)}
    />
  );

  return (
    <ScreenContainer
      header={header}
      refreshing={refreshing}
      onRefresh={() => void loadRequests(true)}
    >
      <SearchInput
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Search by Ref No, Member, or Diagnosis"
        style={styles.searchBox}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={styles.filterScroll}
      >
        {STATUS_FILTERS.map((f) => {
          const active = statusFilter === f.value;
          return (
            <Pressable
              key={f.value}
              onPress={() => setStatusFilter(f.value)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && !refreshing ? (
        <LoadingState message="Loading pre-authorization requests..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadRequests(false)} />
      ) : filteredRequests.length === 0 ? (
        <EmptyState
          title="No pre-auth requests found"
          description={
            statusFilter !== 'ALL' || searchQuery.trim()
              ? 'Try clearing search or changing the status filter.'
              : 'Submitted pre-auths will appear here.'
          }
          icon="document-text-outline"
          actionLabel="New Emergency Pre-Auth"
          onActionPress={() => router.push('/(hospital)/preauth/emergency')}
        />
      ) : (
        <View style={styles.list}>
          {filteredRequests.map((item) => {
            const showSla =
              Boolean(item.slaDeadline) &&
              (item.status === 'SUBMITTED' ||
                item.status === 'UNDER_REVIEW' ||
                item.status === 'QUERY');
            const sla = showSla ? getSlaStatus(item.slaDeadline) : null;

            return (
              <AppCard
                key={item.id}
                onPress={() => router.push(`/(hospital)/requests/${item.id}`)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.refNo}>{item.referenceNo}</Text>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {item.memberName} ({item.memberNo})
                    </Text>
                  </View>
                  <StatusBadge status={mapPreAuthBadgeStatus(item.status)} size="sm" />
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    {item.kind} • {item.diagnosisCode} • {item.roomType}
                  </Text>
                  <MoneyText amount={item.requestedAmount} variant="label" />
                </View>

                <View style={styles.footerRow}>
                  <Text style={styles.dateText}>{formatDateTimeIST(item.createdAt)}</Text>
                  {sla && sla.level !== 'none' ? (
                    <StatusBadge
                      status={sla.breached ? 'SLA_BREACHED' : sla.level.toUpperCase()}
                      label={sla.label}
                      tone={
                        sla.level === 'red'
                          ? 'error'
                          : sla.level === 'amber'
                            ? 'warning'
                            : 'success'
                      }
                      size="sm"
                    />
                  ) : item.approvedAmount ? (
                    <View style={styles.approvedWrap}>
                      <Text style={styles.approvedLabel}>Approved: </Text>
                      <MoneyText
                        amount={item.approvedAmount}
                        variant="caption"
                        color={colors.success}
                      />
                    </View>
                  ) : null}
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    marginBottom: spacing.sm,
  },
  filterScroll: {
    flexGrow: 0,
    marginBottom: spacing.md,
  },
  filterRow: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  filterChip: {
    height: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  filterText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: colors.primary,
  },
  list: {
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
  },
  refNo: {
    ...typography.label,
    color: colors.primary,
  },
  memberName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  metaText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    marginTop: spacing.xs,
  },
  dateText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  approvedWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  approvedLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
