import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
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
  type BadgeTone,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { getMemberById } from '@/services/member.service';
import type { Member, PolicyStatus, PreAuthSummary } from '@/types/api';
import { formatDateIST, formatDateTimeIST } from '@/utils/format';

function getPolicyTone(status: PolicyStatus): BadgeTone {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'LAPSED':
    case 'SUSPENDED':
      return 'warning';
    case 'EXPIRED':
      return 'error';
  }
}

function mapPreAuthBadgeStatus(status: PreAuthSummary['status']): string {
  return status === 'QUERY' ? 'QUERY_RAISED' : status;
}

export default function HospitalMemberDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [isOnline, setIsOnline] = useState(true);
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const loadMember = useCallback(
    async (isRefresh = false) => {
      if (!id) {
        setError('Missing member ID.');
        setLoading(false);
        return;
      }

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const data = await getMemberById(id);
        setMember(data);
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void loadMember(false);
  }, [loadMember]);

  const header = (
    <AppHeader
      title={member?.name ?? 'Member Details'}
      subtitle={member ? `${member.memberNo} • ${member.policyNumber}` : undefined}
      showBack
      onBackPress={() => router.back()}
      isOffline={!isOnline}
    />
  );

  if (loading && !refreshing) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <LoadingState fullScreen message="Loading member cover details..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <ErrorState message={error} onRetry={() => void loadMember(false)} />
      </ScreenContainer>
    );
  }

  if (!member) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <EmptyState
          title="Member not found"
          description="Record could not be loaded."
          icon="person-outline"
        />
      </ScreenContainer>
    );
  }

  const coPay = member.cover.coPayPercent ?? member.policy?.coPayPercent;
  const recentPreauths = (member.lastPreauths ?? []).slice(0, 5);

  return (
    <ScreenContainer
      header={header}
      refreshing={refreshing}
      onRefresh={() => void loadMember(true)}
    >
      {/* Primary CTA */}
      <View style={styles.ctaWrap}>
        <PrimaryButton
          title="Start Emergency Pre-Auth"
          onPress={() =>
            router.push({
              pathname: '/(hospital)/preauth/emergency',
              params: { memberId: member.id },
            })
          }
          fullWidth
          icon={<Ionicons name="medkit-outline" size={20} color={colors.white} />}
        />
      </View>

      {/* Policy & Member Info */}
      <AppCard style={styles.sectionCard}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <Text style={styles.sectionTitle}>Policy & Member Profile</Text>
            <Text style={styles.subText}>Policy No: {member.policyNumber}</Text>
          </View>
          <StatusBadge
            status={member.policyStatus}
            label={member.policyStatus}
            tone={getPolicyTone(member.policyStatus)}
          />
        </View>

        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Member ID</Text>
            <Text style={styles.infoValue}>{member.memberNo}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Mobile</Text>
            <Text style={styles.infoValue}>{member.mobile ?? '—'}</Text>
          </View>
          {member.relation ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Relation</Text>
              <Text style={styles.infoValue}>{member.relation}</Text>
            </View>
          ) : null}
          {member.policy ? (
            <>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Policy Type</Text>
                <Text style={styles.infoValue}>{member.policy.policyType}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Valid Until</Text>
                <Text style={styles.infoValue}>
                  {formatDateIST(member.policy.policyEndDate)}
                </Text>
              </View>
            </>
          ) : null}
        </View>
      </AppCard>

      {/* Cover Summary */}
      <SectionHeader title="Cover Balance" />
      <AppCard style={styles.sectionCard}>
        <CoverProgressBar
          totalSumInsured={member.cover.sumInsured}
          usedAmount={member.cover.amountUsed}
          heldAmount={member.cover.amountHeld}
          availableAmount={member.cover.availableBalance}
          style={styles.progressBar}
        />

        <View style={styles.coverGrid}>
          <View style={styles.coverItem}>
            <Text style={styles.infoLabel}>Sum Insured</Text>
            <MoneyText amount={member.cover.sumInsured} variant="label" />
          </View>
          <View style={styles.coverItem}>
            <Text style={styles.infoLabel}>Used</Text>
            <MoneyText amount={member.cover.amountUsed} variant="label" />
          </View>
          <View style={styles.coverItem}>
            <Text style={styles.infoLabel}>Held</Text>
            <MoneyText
              amount={member.cover.amountHeld}
              variant="label"
              color={colors.warning}
            />
          </View>
          <View style={styles.coverItem}>
            <Text style={styles.infoLabel}>Available Balance</Text>
            <MoneyText
              amount={member.cover.availableBalance}
              variant="h3"
              color={colors.success}
            />
          </View>
        </View>

        <View style={styles.limitsDivider} />

        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Co-Pay</Text>
            <Text style={styles.infoValue}>{coPay ? `${coPay}%` : '0%'}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Room Limit / Day</Text>
            {member.cover.roomRentLimitPerDay ? (
              <MoneyText amount={member.cover.roomRentLimitPerDay} variant="label" />
            ) : (
              <Text style={styles.infoValue}>
                {member.policy?.roomRentCapPercent
                  ? `${member.policy.roomRentCapPercent}% of SI`
                  : '—'}
              </Text>
            )}
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>ICU Limit / Day</Text>
            {member.cover.icuLimitPerDay ? (
              <MoneyText amount={member.cover.icuLimitPerDay} variant="label" />
            ) : (
              <Text style={styles.infoValue}>
                {member.policy?.icuCapPercent
                  ? `${member.policy.icuCapPercent}% of SI`
                  : '—'}
              </Text>
            )}
          </View>
        </View>
      </AppCard>

      {/* Last 5 Hospital-Visible Pre-Auths */}
      <SectionHeader title="Recent Pre-Auths" />
      {recentPreauths.length === 0 ? (
        <EmptyState
          title="No prior pre-authorizations"
          description="No pre-auth history for this member."
          icon="document-text-outline"
        />
      ) : (
        <View style={styles.listGap}>
          {recentPreauths.map((item) => (
            <AppCard
              key={item.id}
              onPress={() => router.push(`/(hospital)/requests/${item.id}`)}
            >
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderLeft}>
                  <Text style={styles.refNo}>{item.referenceNo}</Text>
                  <Text style={styles.subText}>
                    {item.kind} • {item.diagnosisCode} • {item.roomType}
                  </Text>
                </View>
                <StatusBadge status={mapPreAuthBadgeStatus(item.status)} size="sm" />
              </View>
              <View style={styles.preauthFooter}>
                <Text style={styles.dateText}>{formatDateTimeIST(item.createdAt)}</Text>
                <MoneyText amount={item.requestedAmount} variant="label" />
              </View>
            </AppCard>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  ctaWrap: {
    marginBottom: spacing.lg,
  },
  sectionCard: {
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  cardHeaderLeft: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  subText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  infoGrid: {
    gap: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoLabel: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  infoValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
  progressBar: {
    marginBottom: spacing.xs,
  },
  coverGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  coverItem: {
    minWidth: '45%',
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
  limitsDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  listGap: {
    gap: spacing.sm,
  },
  refNo: {
    ...typography.label,
    color: colors.primary,
  },
  preauthFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    marginTop: spacing.sm,
  },
  dateText: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
