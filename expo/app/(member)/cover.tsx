import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  CoverProgressBar,
  EmptyState,
  ErrorState,
  LoadingState,
  MoneyText,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { getMyCover } from '@/services/member.service';
import type { CoverSummary, Member } from '@/types/api';
import { formatDateIST } from '@/utils/format';

export default function MemberCoverScreen(): React.ReactElement {
  const [member, setMember] = useState<Member | null>(null);
  const [cover, setCover] = useState<CoverSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCover = useCallback(async (refreshing = false) => {
    if (refreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const result = await getMyCover();
      setMember(result.member);
      setCover(result.cover);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCover(false);
  }, [loadCover]);

  const policy = member?.policy;
  const coPayPercent = cover?.coPayPercent ?? policy?.coPayPercent;
  const waitingPeriods = member?.waitingPeriods ?? [];

  return (
    <ScreenContainer
      refreshing={isRefreshing}
      onRefresh={() => void loadCover(true)}
      header={<AppHeader title="Policy & Cover" />}
    >
      {isLoading ? (
        <LoadingState message="Loading policy & cover details..." />
      ) : error ? (
        <ErrorState
          title="Unable to load cover"
          message={error}
          onRetry={() => void loadCover(false)}
        />
      ) : !member || !cover ? (
        <EmptyState
          icon="shield-outline"
          title="No Cover Details Available"
          description="Policy and cover information could not be found for your account."
          actionLabel="Retry"
          onActionPress={() => void loadCover(false)}
        />
      ) : (
        <View style={styles.stack}>
          {/* Cover Balance Breakdown */}
          <AppCard elevated>
            <SectionHeader title="Sum Insured Breakdown" />
            <CoverProgressBar
              totalSumInsured={cover.sumInsured}
              usedAmount={cover.amountUsed}
              heldAmount={cover.amountHeld}
              availableAmount={cover.availableBalance}
              style={styles.progressBar}
            />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Total Sum Insured</Text>
              <MoneyText amount={cover.sumInsured} variant="label" />
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Amount Used (Settled)</Text>
              <MoneyText amount={cover.amountUsed} variant="label" color={colors.primary} />
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Amount Held (Active Pre-Auths)</Text>
              <MoneyText amount={cover.amountHeld} variant="label" color={colors.warning} />
            </View>
            <View style={[styles.detailRow, styles.detailRowLast]}>
              <Text style={styles.detailLabel}>Available Balance</Text>
              <MoneyText amount={cover.availableBalance} variant="h3" color={colors.success} />
            </View>
          </AppCard>

          {/* Policy Details */}
          <AppCard>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle}>Policy Information</Text>
              <StatusBadge
                status={member.policyStatus}
                tone={member.policyStatus === 'ACTIVE' ? 'success' : 'warning'}
                showDot
              />
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Policy Number</Text>
              <Text style={styles.detailValue}>{member.policyNumber}</Text>
            </View>
            {policy ? (
              <>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Policy Type</Text>
                  <Text style={styles.detailValue}>{policy.policyType}</Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Policy Period</Text>
                  <Text style={styles.detailValue}>
                    {formatDateIST(policy.policyStartDate)} – {formatDateIST(policy.policyEndDate)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Continuity Date</Text>
                  <Text style={styles.detailValue}>{formatDateIST(policy.continuityDate)}</Text>
                </View>
                <View style={[styles.detailRow, styles.detailRowLast]}>
                  <Text style={styles.detailLabel}>Premium Status</Text>
                  <StatusBadge
                    status={policy.premiumPaid ? 'PAID' : 'PENDING'}
                    label={policy.premiumPaid ? 'Paid' : 'Pending'}
                    tone={policy.premiumPaid ? 'success' : 'warning'}
                  />
                </View>
              </>
            ) : null}
          </AppCard>

          {/* Co-Pay & Room Limits */}
          <AppCard>
            <SectionHeader title="Co-Pay & Room Limits" />

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Co-Pay Percentage</Text>
              <Text style={styles.detailValue}>
                {coPayPercent ? `${coPayPercent}%` : '0%'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>
                Room Rent Limit / Day
                {policy?.roomRentCapPercent ? ` (${policy.roomRentCapPercent}%)` : ''}
              </Text>
              {cover.roomRentLimitPerDay ? (
                <MoneyText amount={cover.roomRentLimitPerDay} variant="label" />
              ) : (
                <Text style={styles.detailValue}>As per policy</Text>
              )}
            </View>
            <View style={[styles.detailRow, styles.detailRowLast]}>
              <Text style={styles.detailLabel}>
                ICU Limit / Day
                {policy?.icuCapPercent ? ` (${policy.icuCapPercent}%)` : ''}
              </Text>
              {cover.icuLimitPerDay ? (
                <MoneyText amount={cover.icuLimitPerDay} variant="label" />
              ) : (
                <Text style={styles.detailValue}>As per policy</Text>
              )}
            </View>
          </AppCard>

          {/* Waiting Periods */}
          <AppCard>
            <SectionHeader title="Waiting Period Status" />

            {waitingPeriods.length === 0 ? (
              <Text style={styles.emptyText}>No waiting periods recorded.</Text>
            ) : (
              <View style={styles.waitingList}>
                {waitingPeriods.map((item, idx) => (
                  <View
                    key={item.code}
                    style={[
                      styles.waitingItem,
                      idx === waitingPeriods.length - 1 && styles.waitingItemLast,
                    ]}
                  >
                    <View style={styles.waitingHeader}>
                      <View style={styles.waitingTitleRow}>
                        <Ionicons
                          name={item.satisfied ? 'checkmark-circle' : 'time-outline'}
                          size={18}
                          color={item.satisfied ? colors.success : colors.warning}
                        />
                        <Text style={styles.waitingLabel}>{item.label}</Text>
                      </View>
                      <StatusBadge
                        status={item.satisfied ? 'SATISFIED' : 'WAITING'}
                        label={item.satisfied ? 'Satisfied' : 'In Progress'}
                        tone={item.satisfied ? 'success' : 'warning'}
                        size="sm"
                      />
                    </View>

                    <Text style={styles.waitingDate}>
                      Eligible From: {formatDateIST(item.eligibleFrom)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </AppCard>
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  progressBar: {
    marginBottom: spacing.md,
  },
  cardTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  cardTitle: {
    ...typography.h3,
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
    flex: 1,
  },
  detailValue: {
    ...typography.label,
    textAlign: 'right',
  },
  waitingList: {
    gap: spacing.md,
  },
  waitingItem: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  waitingItemLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  waitingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  waitingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
  },
  waitingLabel: {
    ...typography.label,
    flex: 1,
  },
  waitingDate: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  emptyText: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
});
