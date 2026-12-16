import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  MoneyText,
  ScreenContainer,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { getMyCover } from '@/services/member.service';
import type { CoverSummary, Member } from '@/types/api';
import { formatDateIST } from '@/utils/format';

export default function MemberCardScreen(): React.ReactElement {
  const [member, setMember] = useState<Member | null>(null);
  const [cover, setCover] = useState<CoverSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCard = useCallback(async (refreshing = false) => {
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
    void loadCard(false);
  }, [loadCard]);

  return (
    <ScreenContainer
      refreshing={isRefreshing}
      onRefresh={() => void loadCard(true)}
      header={<AppHeader title="Digital Health E-Card" />}
    >
      {isLoading ? (
        <LoadingState message="Loading your digital E-Card..." />
      ) : error ? (
        <ErrorState
          title="Unable to load E-Card"
          message={error}
          onRetry={() => void loadCard(false)}
        />
      ) : !member ? (
        <EmptyState
          icon="card-outline"
          title="E-Card Unavailable"
          description="No member policy record was found for your account."
          actionLabel="Retry"
          onActionPress={() => void loadCard(false)}
        />
      ) : (
        <View style={styles.stack}>
          {/* Digital Insurance Card Header */}
          <View style={styles.idCard}>
            <View style={styles.idCardTop}>
              <View style={styles.brandRow}>
                <Ionicons name="medkit" size={20} color="#2dd4bf" />
                <Text style={styles.brandText}>CASHLESS HEALTH E-CARD</Text>
              </View>
              <StatusBadge
                status={member.policyStatus}
                tone={member.policyStatus === 'ACTIVE' ? 'success' : 'warning'}
                showDot
              />
            </View>

            <View style={styles.memberSection}>
              <Text style={styles.cardCaption}>MEMBER NAME</Text>
              <Text style={styles.memberName}>{member.name}</Text>
            </View>

            <View style={styles.idGrid}>
              <View style={styles.idCell}>
                <Text style={styles.cardCaption}>POLICY NUMBER</Text>
                <Text style={styles.cardValue}>{member.policyNumber}</Text>
              </View>
              <View style={styles.idCell}>
                <Text style={styles.cardCaption}>MEMBER ID</Text>
                <Text style={styles.cardValue}>{member.id}</Text>
              </View>
            </View>

            <View style={styles.idGrid}>
              <View style={styles.idCell}>
                <Text style={styles.cardCaption}>MEMBER NO</Text>
                <Text style={styles.cardValue}>{member.memberNo}</Text>
              </View>
              {cover ? (
                <View style={styles.idCell}>
                  <Text style={styles.cardCaption}>SUM INSURED</Text>
                  <MoneyText
                    amount={cover.sumInsured}
                    variant="label"
                    color="#ffffff"
                  />
                </View>
              ) : null}
            </View>

            {member.policy ? (
              <View style={styles.validityRow}>
                <Text style={styles.validityText}>
                  Valid: {formatDateIST(member.policy.policyStartDate)} –{' '}
                  {formatDateIST(member.policy.policyEndDate)}
                </Text>
              </View>
            ) : null}
          </View>

          {/* QR Code Card — PRD X-08: payload MUST contain ONLY the memberId string */}
          <AppCard elevated style={styles.qrCard}>
            <Text style={styles.qrTitle}>Scan at Hospital Desk</Text>

            <View style={styles.qrContainer} testID="member-ecard-qr">
              <QRCode
                value={member.id}
                size={200}
                color="#0f1f24"
                backgroundColor="#ffffff"
              />
            </View>

            <View style={styles.memberIdPill}>
              <Text style={styles.memberIdPillLabel}>Member ID: </Text>
              <Text style={styles.memberIdPillValue}>{member.id}</Text>
            </View>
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
  idCard: {
    backgroundColor: '#0f1f24',
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: '#115e59',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  idCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  brandText: {
    ...typography.caption,
    color: '#ffffff',
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  memberSection: {
    gap: 2,
  },
  cardCaption: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '600',
    color: '#2dd4bf',
    letterSpacing: 0.6,
  },
  memberName: {
    ...typography.h1,
    color: '#ffffff',
  },
  idGrid: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  idCell: {
    flex: 1,
    gap: 2,
  },
  cardValue: {
    ...typography.label,
    color: '#ffffff',
  },
  validityRow: {
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#115e59',
  },
  validityText: {
    ...typography.caption,
    color: '#2dd4bf',
  },
  qrCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  qrTitle: {
    ...typography.h3,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  qrContainer: {
    padding: spacing.lg,
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#115e59',
  },
  memberIdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  memberIdPillLabel: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  memberIdPillValue: {
    ...typography.label,
    color: colors.textPrimary,
  },
});
