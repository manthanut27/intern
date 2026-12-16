import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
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
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { listPendingQueue } from '@/services/approval.service';
import { normalizeApiError } from '@/services/api-client';
import { getDashboardSummary } from '@/services/preauth.service';
import { useAuthStore } from '@/store/auth.store';
import type { DashboardSummary, PreAuthSummary } from '@/types/api';
import { formatDateTimeIST, getSlaStatus } from '@/utils/format';

export default function MedicalDashboardScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [pendingItems, setPendingItems] = useState<PreAuthSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!user) return;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [dashboardRes, queueRes] = await Promise.all([
          getDashboardSummary(user),
          listPendingQueue(false),
        ]);
        setSummary(dashboardRes);
        setPendingItems(queueRes);
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user],
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const emergencyAlerts = pendingItems.filter((item) => {
    const sla = getSlaStatus(item.slaDeadline);
    return item.kind === 'EMERGENCY' || sla.breached || sla.level === 'red' || sla.level === 'amber';
  });

  const slaToneMap: Record<'red' | 'amber' | 'green' | 'none', 'RED' | 'AMBER' | 'GREEN'> = {
    red: 'RED',
    amber: 'AMBER',
    green: 'GREEN',
    none: 'GREEN',
  };

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadData(true)}
      header={<AppHeader title="Medical Review" />}
    >
      {loading ? (
        <LoadingState message="Loading dashboard..." />
      ) : error ? (
        <ErrorState
          title="Unable to load dashboard"
          message={error}
          onRetry={() => void loadData(false)}
        />
      ) : (
        <View style={styles.content}>
          {/* Key KPI Cards */}
          <View style={styles.kpiRow}>
            <AppCard style={styles.kpiCard} elevated>
              <View style={[styles.kpiIconWrap, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="hourglass-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.kpiValue}>{pendingItems.length}</Text>
              <Text style={styles.kpiLabel}>Pending Reviews</Text>
            </AppCard>

            <AppCard style={styles.kpiCard} elevated>
              <View style={[styles.kpiIconWrap, { backgroundColor: colors.errorBg }]}>
                <Ionicons name="alert-circle-outline" size={20} color={colors.error} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.error }]}>
                {emergencyAlerts.length}
              </Text>
              <Text style={styles.kpiLabel}>Emergency / SLA</Text>
            </AppCard>
          </View>

          {summary ? (
            <AppCard style={styles.metricsCard}>
              <View style={styles.metricRow}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Approval Rate</Text>
                  <Text style={styles.metricValue}>{summary.approvalRatePercent}%</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Avg Decision</Text>
                  <Text style={styles.metricValue}>{summary.averageDecisionMinutes} mins</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>SLA Breaches</Text>
                  <Text
                    style={[
                      styles.metricValue,
                      summary.slaBreachCount > 0 ? { color: colors.error } : undefined,
                    ]}
                  >
                    {summary.slaBreachCount}
                  </Text>
                </View>
              </View>
            </AppCard>
          ) : null}

          <PrimaryButton
            title={`Pending Queue (${pendingItems.length})`}
            onPress={() => router.push('/(medical)/pending')}
            icon={<Ionicons name="list-outline" size={18} color={colors.white} />}
            fullWidth
          />

          <View style={styles.section}>
            <SectionHeader
              title="Emergency & SLA Alerts"
              actionLabel="View All"
              onActionPress={() => router.push('/(medical)/pending')}
            />

            {emergencyAlerts.length === 0 ? (
              <AppCard>
                <EmptyState
                  icon="shield-checkmark-outline"
                  title="No urgent SLA alerts"
                />
              </AppCard>
            ) : (
              <View style={styles.alertList}>
                {emergencyAlerts.map((item) => {
                  const sla = getSlaStatus(item.slaDeadline);
                  return (
                    <AppCard
                      key={item.id}
                      onPress={() => router.push(`/(medical)/review/${item.id}`)}
                      elevated
                    >
                      <View style={styles.alertHeader}>
                        <View style={styles.refWrap}>
                          <Text style={styles.refNo}>{item.referenceNo}</Text>
                          {item.kind === 'EMERGENCY' ? (
                            <StatusBadge status="RED" label="Emergency" size="sm" />
                          ) : null}
                        </View>
                        <StatusBadge
                          status={slaToneMap[sla.level]}
                          label={sla.label}
                          size="sm"
                        />
                      </View>

                      <Text style={styles.memberTitle}>
                        {item.memberName} ({item.memberNo})
                      </Text>
                      <Text style={styles.subText} numberOfLines={1}>
                        {item.hospitalName} • {item.diagnosisName ?? item.diagnosisCode}
                      </Text>

                      <View style={styles.alertFooter}>
                        <View>
                          <Text style={styles.amountLabel}>Requested</Text>
                          <MoneyText amount={item.requestedAmount} variant="label" />
                        </View>
                        <Text style={styles.timeText}>
                          {formatDateTimeIST(item.submittedAt ?? item.createdAt)}
                        </Text>
                      </View>
                    </AppCard>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  kpiCard: {
    flex: 1,
    gap: spacing.xs,
  },
  kpiIconWrap: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  kpiValue: {
    ...typography.display,
    fontSize: 26,
    lineHeight: 32,
  },
  kpiLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricsCard: {
    paddingVertical: spacing.md,
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metricValue: {
    ...typography.label,
    fontSize: 14,
  },
  section: {
    marginTop: spacing.xs,
  },
  alertList: {
    gap: spacing.md,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  refWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  refNo: {
    ...typography.label,
    color: colors.primary,
  },
  memberTitle: {
    ...typography.h3,
    fontSize: 15,
  },
  subText: {
    ...typography.bodySmall,
    marginTop: 2,
  },
  alertFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  amountLabel: {
    ...typography.caption,
    fontSize: 11,
  },
  timeText: {
    ...typography.caption,
  },
});
