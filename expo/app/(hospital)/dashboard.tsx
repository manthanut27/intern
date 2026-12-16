import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  MoneyText,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import {
  listOfflineDrafts,
  syncPendingDrafts,
} from '@/features/offline/offline-draft.service';
import { normalizeApiError } from '@/services/api-client';
import { listNotifications } from '@/services/notification.service';
import { listPreAuths } from '@/services/preauth.service';
import { useAuthStore } from '@/store/auth.store';
import type { OfflineEmergencyDraft, PreAuthSummary } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

function mapPreAuthBadgeStatus(status: PreAuthSummary['status']): string {
  if (status === 'QUERY') return 'QUERY_RAISED';
  return status;
}

function mapOfflineBadgeStatus(status: OfflineEmergencyDraft['syncStatus']): string {
  switch (status) {
    case 'PENDING':
      return 'OFFLINE_PENDING';
    case 'FAILED':
      return 'SYNC_FAILED';
    case 'SYNCING':
      return 'SYNCING';
    case 'SYNCED':
      return 'SYNCED';
  }
}

export default function HospitalDashboardScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const hospitalId = user?.hospitalId ?? undefined;

  const [isOnline, setIsOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [recentPreauths, setRecentPreauths] = useState<PreAuthSummary[]>([]);
  const [kpis, setKpis] = useState({ active: 0, query: 0, approved: 0 });
  const [offlineDrafts, setOfflineDrafts] = useState<OfflineEmergencyDraft[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [preauthsResult, draftsResult, notificationsResult] = await Promise.all([
          listPreAuths(),
          listOfflineDrafts(hospitalId),
          listNotifications().catch(() => []),
        ]);

        const scoped = hospitalId
          ? preauthsResult.filter((p) => p.hospitalId === hospitalId)
          : preauthsResult;

        setRecentPreauths(scoped.slice(0, 5));
        setKpis({
          active: scoped.filter(
            (p) => p.status === 'SUBMITTED' || p.status === 'UNDER_REVIEW',
          ).length,
          query: scoped.filter((p) => p.status === 'QUERY').length,
          approved: scoped.filter(
            (p) => p.status === 'APPROVED' || p.status === 'ADMITTED',
          ).length,
        });
        setOfflineDrafts(
          draftsResult.filter(
            (d) =>
              d.syncStatus === 'PENDING' ||
              d.syncStatus === 'FAILED' ||
              d.syncStatus === 'SYNCING',
          ),
        );
        setUnreadCount(notificationsResult.filter((n) => !n.read).length);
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
      void loadDashboard(false);
    }, [loadDashboard]),
  );

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const result = await syncPendingDrafts(hospitalId);
      if (result.skippedOffline) {
        setSyncMessage('Device is offline. Drafts will sync automatically when online.');
      } else if (result.synced === 0 && result.failed === 0) {
        setSyncMessage('No pending offline drafts to sync.');
      } else {
        setSyncMessage(
          `Sync complete: ${result.synced} synced${result.failed > 0 ? `, ${result.failed} failed` : ''}.`,
        );
      }
      await loadDashboard(true);
    } catch (err) {
      setSyncMessage(normalizeApiError(err).message);
    } finally {
      setSyncing(false);
    }
  };

  const header = (
    <AppHeader
      title={user?.hospitalName ?? 'Hospital Desk'}
      subtitle={user?.fullName || undefined}
      isOffline={!isOnline}
      unreadCount={unreadCount}
      onNotificationPress={() => router.push('/notifications' as never)}
    />
  );

  if (loading && !refreshing) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <LoadingState fullScreen message="Loading hospital dashboard..." />
      </ScreenContainer>
    );
  }

  if (error && recentPreauths.length === 0 && offlineDrafts.length === 0) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <ErrorState message={error} onRetry={() => void loadDashboard(false)} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      header={header}
      refreshing={refreshing}
      onRefresh={() => void loadDashboard(true)}
    >
      {/* Emerald Hero Summary Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroBadge}>
            <Ionicons name="shield-checkmark" size={14} color="#6ee7b7" />
            <Text style={styles.heroBadgeText}>HOSPITAL DESK</Text>
          </View>
          <View style={styles.heroStatusPill}>
            <View
              style={[
                styles.heroStatusDot,
                { backgroundColor: isOnline ? '#6ee7b7' : '#fbbf24' },
              ]}
            />
            <Text style={styles.heroStatusText}>{isOnline ? 'Online' : 'Offline'}</Text>
          </View>
        </View>
        <Text style={styles.heroTitle} numberOfLines={1}>
          {user?.hospitalName ?? 'Hospital Desk'}
        </Text>
        <View style={styles.heroFooterRow}>
          <Text style={styles.heroMeta}>
            {kpis.active} active · {kpis.query} queries · {kpis.approved} approved
          </Text>
          {offlineDrafts.length > 0 ? (
            <Text style={styles.heroDraftAccent}>
              {offlineDrafts.length} offline
            </Text>
          ) : null}
        </View>
      </View>

      {/* Compact KPIs */}
      <View style={styles.kpiRow}>
        <AppCard style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: colors.primary }]}>{kpis.active}</Text>
          <Text style={styles.kpiLabel}>Active</Text>
        </AppCard>
        <AppCard style={styles.kpiCard}>
          <Text
            style={[
              styles.kpiValue,
              { color: kpis.query > 0 ? colors.warning : colors.textPrimary },
            ]}
          >
            {kpis.query}
          </Text>
          <Text style={styles.kpiLabel}>Queries</Text>
        </AppCard>
        <AppCard style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: colors.success }]}>{kpis.approved}</Text>
          <Text style={styles.kpiLabel}>Approved</Text>
        </AppCard>
      </View>

      {/* Primary CTAs */}
      <View style={styles.quickActions}>
        <PrimaryButton
          title="New Emergency Pre-Auth"
          onPress={() => router.push('/(hospital)/preauth/emergency')}
          fullWidth
          icon={<Ionicons name="medkit-outline" size={20} color={colors.white} />}
        />
        <SecondaryButton
          title="Find Member"
          onPress={() => router.push('/(hospital)/members')}
          fullWidth
          icon={<Ionicons name="search-outline" size={20} color={colors.primary} />}
        />
      </View>

      {/* X-14 Pending Offline Sync Drafts */}
      {offlineDrafts.length > 0 || syncMessage ? (
        <>
          <SectionHeader title="Offline Sync Queue (X-14)" />
          <AppCard style={styles.offlineCard}>
            <View style={styles.offlineHeaderRow}>
              <View style={styles.offlineCountWrap}>
                <Ionicons
                  name={offlineDrafts.length > 0 ? 'cloud-upload-outline' : 'checkmark-circle-outline'}
                  size={20}
                  color={offlineDrafts.length > 0 ? colors.warning : colors.success}
                />
                <Text style={styles.offlineTitle}>
                  {offlineDrafts.length > 0
                    ? `${offlineDrafts.length} Pending Sync`
                    : 'Synced'}
                </Text>
              </View>
              <SecondaryButton
                title="Sync Now"
                onPress={() => void handleSyncNow()}
                loading={syncing}
                disabled={offlineDrafts.length === 0 || !isOnline}
                style={styles.syncButton}
              />
            </View>

            {syncMessage ? (
              <View style={styles.syncBanner}>
                <Text style={styles.syncBannerText}>{syncMessage}</Text>
              </View>
            ) : null}

            {offlineDrafts.length > 0 ? (
              <View style={styles.draftList}>
                {offlineDrafts.map((draft) => (
                  <View key={draft.localId} style={styles.draftItem}>
                    <View style={styles.draftRowTop}>
                      <View style={styles.draftMeta}>
                        <Text style={styles.draftMember} numberOfLines={1}>
                          {draft.memberName} ({draft.memberNo})
                        </Text>
                        <Text style={styles.draftSub}>
                          {draft.diagnosisCode} • {draft.procedureCode} • {draft.roomType}
                        </Text>
                      </View>
                      <StatusBadge status={mapOfflineBadgeStatus(draft.syncStatus)} size="sm" />
                    </View>
                    {draft.lastError ? (
                      <Text style={styles.draftError}>Error: {draft.lastError}</Text>
                    ) : null}
                    <Text style={styles.draftTime}>
                      Saved: {formatDateTimeIST(draft.createdAt)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </AppCard>
        </>
      ) : null}

      {/* Recent Hospital-Scoped Pre-Auths */}
      <SectionHeader
        title="Recent Requests"
        actionLabel="View All"
        onActionPress={() => router.push('/(hospital)/requests')}
      />

      {error ? (
        <ErrorState message={error} onRetry={() => void loadDashboard(false)} />
      ) : recentPreauths.length === 0 ? (
        <EmptyState
          title="No requests yet"
          description="Submitted pre-auths will appear here."
          icon="document-text-outline"
          actionLabel="New Emergency Pre-Auth"
          onActionPress={() => router.push('/(hospital)/preauth/emergency')}
        />
      ) : (
        <View style={styles.listGap}>
          {recentPreauths.map((item) => (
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

              <View style={styles.cardMetaRow}>
                <Text style={styles.metaText}>
                  {item.kind} • {item.diagnosisCode}
                </Text>
                <MoneyText amount={item.requestedAmount} variant="label" />
              </View>

              <View style={styles.cardFooterRow}>
                <Text style={styles.dateText}>{formatDateTimeIST(item.createdAt)}</Text>
                {item.approvedAmount ? (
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
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: '#065f46',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#059669',
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.xs + 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  heroBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#ffffff',
  },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroStatusDot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
  },
  heroStatusText: {
    ...typography.caption,
    color: '#6ee7b7',
    fontWeight: '600',
  },
  heroTitle: {
    ...typography.h2,
    color: '#ffffff',
    marginTop: 2,
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroMeta: {
    ...typography.bodySmall,
    color: 'rgba(255, 255, 255, 0.88)',
  },
  heroDraftAccent: {
    ...typography.caption,
    color: '#6ee7b7',
    fontWeight: '700',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  kpiCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    gap: 2,
  },
  kpiValue: {
    ...typography.h2,
  },
  kpiLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  quickActions: {
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  offlineCard: {
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  offlineHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  offlineCountWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
  },
  offlineTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  syncButton: {
    minHeight: 40,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  syncBanner: {
    backgroundColor: colors.infoBg,
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  syncBannerText: {
    ...typography.bodySmall,
    color: colors.info,
  },
  draftList: {
    gap: spacing.sm,
  },
  draftItem: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  draftRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  draftMeta: {
    flex: 1,
    gap: 2,
  },
  draftMember: {
    ...typography.label,
    color: colors.textPrimary,
  },
  draftSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  draftError: {
    ...typography.caption,
    color: colors.error,
  },
  draftTime: {
    ...typography.caption,
    color: colors.textMuted,
  },
  listGap: {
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
  cardMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  metaText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
