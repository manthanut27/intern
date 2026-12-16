import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  CoverProgressBar,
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
import { getMyCover, getMyPreauths } from '@/services/member.service';
import type { CoverSummary, Member, PolicyStatus, PreAuthSummary } from '@/types/api';
import { formatDateIST } from '@/utils/format';

function getPolicyBadgeTone(status: PolicyStatus): 'success' | 'warning' | 'error' | 'neutral' {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'SUSPENDED':
      return 'warning';
    case 'LAPSED':
    case 'EXPIRED':
      return 'error';
    default:
      return 'neutral';
  }
}

export default function MemberDashboardScreen(): React.ReactElement {
  const router = useRouter();

  const [member, setMember] = useState<Member | null>(null);
  const [cover, setCover] = useState<CoverSummary | null>(null);
  const [preauths, setPreauths] = useState<PreAuthSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (refreshing = false) => {
    if (refreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const [coverResult, preauthList] = await Promise.all([
        getMyCover(),
        getMyPreauths(),
      ]);
      setMember(coverResult.member);
      setCover(coverResult.cover);

      const sorted = [...preauthList].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
      setPreauths(sorted);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const latestPreauth = preauths[0] ?? null;

  return (
    <ScreenContainer
      refreshing={isRefreshing}
      onRefresh={() => void loadDashboard(true)}
      header={<AppHeader title="Member Portal" />}
    >
      {isLoading ? (
        <LoadingState message="Loading your policy & cover..." />
      ) : error ? (
        <ErrorState
          title="Unable to load dashboard"
          message={error}
          onRetry={() => void loadDashboard(false)}
        />
      ) : !member || !cover ? (
        <EmptyState
          icon="shield-outline"
          title="No Active Policy Found"
          description="We could not find an active health insurance policy linked to your account."
          actionLabel="Refresh"
          onActionPress={() => void loadDashboard(false)}
        />
      ) : (
        <View style={styles.stack}>
          {/* Active Policy Card */}
          <AppCard elevated>
            <View style={styles.policyTopRow}>
              <View style={styles.policyTitleBlock}>
                <Text style={styles.caption}>ACTIVE POLICY</Text>
                <Text style={styles.policyNumber}>{member.policyNumber}</Text>
                {member.policy?.policyType ? (
                  <Text style={styles.policyMeta}>
                    {member.policy.policyType === 'FLOATER'
                      ? 'Family Floater Plan'
                      : 'Individual Plan'}
                    {member.relation ? ` · ${member.relation}` : ''}
                  </Text>
                ) : null}
              </View>
              <StatusBadge
                status={member.policyStatus}
                tone={getPolicyBadgeTone(member.policyStatus)}
                showDot
              />
            </View>

            {member.policy ? (
              <View style={styles.policyDatesRow}>
                <View style={styles.dateItem}>
                  <Text style={styles.caption}>Valid From</Text>
                  <Text style={styles.dateValue}>
                    {formatDateIST(member.policy.policyStartDate)}
                  </Text>
                </View>
                <View style={styles.dateItem}>
                  <Text style={styles.caption}>Valid Until</Text>
                  <Text style={styles.dateValue}>
                    {formatDateIST(member.policy.policyEndDate)}
                  </Text>
                </View>
              </View>
            ) : null}
          </AppCard>

          {/* Cover Balance & Progress */}
          <AppCard>
            <SectionHeader
              title="Cover Balance"
              actionLabel="Details"
              onActionPress={() => router.push('/(member)/cover')}
            />

            <View style={styles.sumInsuredRow}>
              <Text style={styles.sumLabel}>Total Sum Insured</Text>
              <MoneyText amount={cover.sumInsured} variant="h2" color={colors.primary} />
            </View>

            <CoverProgressBar
              totalSumInsured={cover.sumInsured}
              usedAmount={cover.amountUsed}
              heldAmount={cover.amountHeld}
              availableAmount={cover.availableBalance}
              style={styles.progressBar}
            />

            <View style={styles.balanceGrid}>
              <View style={styles.balanceCell}>
                <Text style={styles.caption}>Used</Text>
                <MoneyText amount={cover.amountUsed} variant="label" />
              </View>
              <View style={styles.balanceCell}>
                <Text style={styles.caption}>Held (Active)</Text>
                <MoneyText amount={cover.amountHeld} variant="label" color={colors.warning} />
              </View>
              <View style={styles.balanceCell}>
                <Text style={styles.caption}>Available</Text>
                <MoneyText
                  amount={cover.availableBalance}
                  variant="label"
                  color={colors.success}
                />
              </View>
            </View>
          </AppCard>

          {/* Quick Link to QR E-Card */}
          <AppCard
            onPress={() => router.push('/(member)/card')}
            style={styles.ecardBanner}
          >
            <View style={styles.ecardRow}>
              <View style={styles.ecardIconWrap}>
                <Ionicons name="qr-code-outline" size={26} color={colors.primary} />
              </View>
              <View style={styles.ecardTextBlock}>
                <Text style={styles.ecardTitle}>Digital Health E-Card</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </View>
          </AppCard>

          {/* Latest Pre-Auth Status */}
          <View>
            <SectionHeader
              title="Latest Pre-Authorization"
              actionLabel={preauths.length > 0 ? 'View All' : undefined}
              onActionPress={
                preauths.length > 0 ? () => router.push('/(member)/preauths') : undefined
              }
            />

            {latestPreauth ? (
              <AppCard onPress={() => router.push('/(member)/preauths')}>
                <View style={styles.preauthHeader}>
                  <View style={styles.preauthRefBlock}>
                    <Text style={styles.preauthRef}>{latestPreauth.referenceNo}</Text>
                    <Text style={styles.preauthHospital} numberOfLines={1}>
                      {latestPreauth.hospitalName}
                    </Text>
                  </View>
                  <StatusBadge
                    status={latestPreauth.status}
                    tone={latestPreauth.status === 'QUERY' ? 'warning' : undefined}
                    label={latestPreauth.status === 'QUERY' ? 'Query' : undefined}
                    showDot
                  />
                </View>

                <View style={styles.preauthMetaRow}>
                  <View style={styles.preauthAmountBlock}>
                    <Text style={styles.caption}>Requested</Text>
                    <MoneyText amount={latestPreauth.requestedAmount} variant="label" />
                  </View>
                  {latestPreauth.approvedAmount ? (
                    <View style={styles.preauthAmountBlock}>
                      <Text style={styles.caption}>Approved</Text>
                      <MoneyText
                        amount={latestPreauth.approvedAmount}
                        variant="label"
                        color={colors.success}
                      />
                    </View>
                  ) : null}
                  <View style={styles.preauthDateBlock}>
                    <Text style={styles.caption}>Updated</Text>
                    <Text style={styles.dateValueSmall}>
                      {formatDateIST(latestPreauth.updatedAt)}
                    </Text>
                  </View>
                </View>
              </AppCard>
            ) : (
              <AppCard>
                <EmptyState
                  icon="document-text-outline"
                  title="No Pre-Authorizations Yet"
                  description="Your cashless pre-authorization requests will appear here."
                />
              </AppCard>
            )}
          </View>

          <PrimaryButton
            title="View QR E-Card"
            onPress={() => router.push('/(member)/card')}
            icon={<Ionicons name="qr-code-outline" size={18} color={colors.white} />}
            fullWidth
          />
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  policyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  policyTitleBlock: {
    flex: 1,
    gap: 2,
  },
  caption: {
    ...typography.caption,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  policyNumber: {
    ...typography.h2,
    marginTop: 2,
  },
  policyMeta: {
    ...typography.bodySmall,
  },
  policyDatesRow: {
    flexDirection: 'row',
    gap: spacing.xl,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dateItem: {
    flex: 1,
    gap: 2,
  },
  dateValue: {
    ...typography.label,
  },
  dateValueSmall: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  sumInsuredRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  sumLabel: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  progressBar: {
    marginBottom: spacing.md,
  },
  balanceGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  balanceCell: {
    flex: 1,
    gap: 2,
  },
  ecardBanner: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  ecardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  ecardIconWrap: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ecardTextBlock: {
    flex: 1,
    gap: 2,
  },
  ecardTitle: {
    ...typography.h3,
    color: colors.primaryDark,
  },
  preauthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  preauthRefBlock: {
    flex: 1,
    gap: 2,
  },
  preauthRef: {
    ...typography.label,
  },
  preauthHospital: {
    ...typography.bodySmall,
  },
  preauthMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  preauthAmountBlock: {
    gap: 2,
  },
  preauthDateBlock: {
    alignItems: 'flex-end',
    gap: 2,
  },
});
