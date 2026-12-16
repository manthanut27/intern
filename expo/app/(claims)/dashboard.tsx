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
import { normalizeApiError } from '@/services/api-client';
import { getDashboardSummary } from '@/services/preauth.service';
import { listSettlements } from '@/services/settlement.service';
import { useAuthStore } from '@/store/auth.store';
import type { DashboardSummary, Settlement } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

export default function ClaimsDashboardScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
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
        const [dashboardRes, settlementsRes] = await Promise.all([
          getDashboardSummary(user),
          listSettlements(),
        ]);
        setSummary(dashboardRes);
        setSettlements(settlementsRes);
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

  const pendingSettlements = settlements.filter(
    (s) => s.status === 'PENDING_APPROVAL' || s.status === 'AWAITING_SECOND_APPROVAL',
  );

  const dualApproverPending = pendingSettlements.filter(
    (s) => s.requiresSecondApprover || Number(s.admissibleAmount) > 100_000,
  );

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadData(true)}
      header={<AppHeader title="Claims & Settlements" />}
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
          <View style={styles.kpiRow}>
            <AppCard style={styles.kpiCard} elevated>
              <View style={[styles.kpiIconWrap, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="receipt-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.kpiValue}>{pendingSettlements.length}</Text>
              <Text style={styles.kpiLabel}>Pending Approvals</Text>
            </AppCard>

            <AppCard style={styles.kpiCard} elevated>
              <View style={[styles.kpiIconWrap, { backgroundColor: colors.warningBg }]}>
                <Ionicons name="people-outline" size={20} color={colors.warning} />
              </View>
              <Text style={[styles.kpiValue, { color: colors.warning }]}>
                {dualApproverPending.length}
              </Text>
              <Text style={styles.kpiLabel}>{'> ₹1,00,000 Dual-Approver'}</Text>
            </AppCard>
          </View>

          {summary ? (
            <AppCard style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Total Settled</Text>
                  <MoneyText amount={summary.settledAmountTotal} variant="h3" />
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Total Approved</Text>
                  <MoneyText amount={summary.approvedAmountTotal} variant="h3" />
                </View>
              </View>
            </AppCard>
          ) : null}

          <PrimaryButton
            title={`Settlement Queue (${pendingSettlements.length})`}
            onPress={() => router.push('/(claims)/settlements')}
            icon={<Ionicons name="list-outline" size={18} color={colors.white} />}
            fullWidth
          />

          <View style={styles.section}>
            <SectionHeader
              title="Pending Approvals"
              actionLabel="View All"
              onActionPress={() => router.push('/(claims)/settlements')}
            />

            {pendingSettlements.length === 0 ? (
              <AppCard>
                <EmptyState
                  icon="checkmark-done-outline"
                  title="No pending settlements"
                />
              </AppCard>
            ) : (
              <View style={styles.listGap}>
                {pendingSettlements.map((item) => {
                  const isDual =
                    item.requiresSecondApprover || Number(item.admissibleAmount) > 100_000;
                  return (
                    <AppCard
                      key={item.id}
                      onPress={() => router.push(`/(claims)/settlements/${item.id}`)}
                      elevated
                    >
                      <View style={styles.cardTop}>
                        <Text style={styles.refNo}>{item.preauthReferenceNo}</Text>
                        <StatusBadge
                          status={item.status}
                          tone={
                            item.status === 'AWAITING_SECOND_APPROVAL' ? 'warning' : 'info'
                          }
                          size="sm"
                        />
                      </View>

                      <Text style={styles.memberTitle}>
                        {item.memberName} ({item.memberNo})
                      </Text>
                      <Text style={styles.subText} numberOfLines={1}>
                        {item.hospitalName}
                      </Text>

                      {isDual ? (
                        <View style={styles.dualPill}>
                          <Ionicons name="shield-half-outline" size={14} color={colors.warning} />
                          <Text style={styles.dualText}>Dual Approver Required (&gt; ₹1,00,000)</Text>
                        </View>
                      ) : null}

                      <View style={styles.cardFooter}>
                        <View>
                          <Text style={styles.amountLabel}>Net Payable</Text>
                          <MoneyText
                            amount={item.netPayableToHospital}
                            variant="label"
                            color={colors.primary}
                          />
                        </View>
                        <Text style={styles.dateText}>
                          Prepared {formatDateTimeIST(item.preparedAt)}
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
  summaryCard: {
    paddingVertical: spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  summaryDivider: {
    width: 1,
    height: 36,
    backgroundColor: colors.border,
  },
  summaryLabel: {
    ...typography.caption,
  },
  section: {
    marginTop: spacing.xs,
  },
  listGap: {
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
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
  dualPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warningBg,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    marginTop: spacing.sm,
  },
  dualText: {
    ...typography.caption,
    color: colors.warning,
    fontSize: 11,
  },
  cardFooter: {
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
  dateText: {
    ...typography.caption,
    fontSize: 11,
  },
});
