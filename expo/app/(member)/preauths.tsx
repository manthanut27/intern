import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
import { colors, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import { getMyPreauths } from '@/services/member.service';
import type { PreAuthStatus, PreAuthSummary } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

function getPreAuthBadgeProps(status: PreAuthStatus): {
  label?: string;
  tone?: 'success' | 'warning' | 'error' | 'info' | 'neutral';
} {
  switch (status) {
    case 'QUERY':
      return { label: 'Query Raised', tone: 'warning' };
    case 'ADMITTED':
      return { label: 'Admitted', tone: 'info' };
    case 'DISCHARGED':
      return { label: 'Discharged', tone: 'info' };
    case 'PAID':
      return { label: 'Paid', tone: 'success' };
    default:
      return {};
  }
}

export default function MemberPreAuthsScreen(): React.ReactElement {
  const [preauths, setPreauths] = useState<PreAuthSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPreauths = useCallback(async (refreshing = false) => {
    if (refreshing) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const list = await getMyPreauths();
      const sorted = [...list].sort(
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
    void loadPreauths(false);
  }, [loadPreauths]);

  return (
    <ScreenContainer
      refreshing={isRefreshing}
      onRefresh={() => void loadPreauths(true)}
      header={<AppHeader title="My Pre-Authorizations" />}
    >
      {isLoading ? (
        <LoadingState message="Loading your pre-authorizations..." />
      ) : error ? (
        <ErrorState
          title="Unable to load pre-authorizations"
          message={error}
          onRetry={() => void loadPreauths(false)}
        />
      ) : preauths.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title="No Pre-Authorizations Found"
          description="No pre-authorization requests yet."
          actionLabel="Refresh"
          onActionPress={() => void loadPreauths(false)}
        />
      ) : (
        <View style={styles.list}>
          {preauths.map((item) => {
            const badgeProps = getPreAuthBadgeProps(item.status);
            return (
              <AppCard key={item.id} elevated>
                <View style={styles.headerRow}>
                  <View style={styles.titleBlock}>
                    <Text style={styles.referenceNo}>{item.referenceNo}</Text>
                    <Text style={styles.hospitalName}>{item.hospitalName}</Text>
                  </View>
                  <StatusBadge
                    status={item.status}
                    label={badgeProps.label}
                    tone={badgeProps.tone}
                    showDot
                  />
                </View>

                <View style={styles.metaGrid}>
                  <View style={styles.metaCell}>
                    <Text style={styles.caption}>Admission Type</Text>
                    <Text style={styles.metaValue}>
                      {item.kind === 'EMERGENCY' ? 'Emergency' : 'Planned'} · {item.roomType}
                    </Text>
                  </View>
                  <View style={styles.metaCellRight}>
                    <Text style={styles.caption}>Submitted</Text>
                    <Text style={styles.metaValue}>
                      {formatDateTimeIST(item.submittedAt ?? item.createdAt)}
                    </Text>
                  </View>
                </View>

                <View style={styles.amountsRow}>
                  <View style={styles.amountBlock}>
                    <Text style={styles.caption}>Requested Amount</Text>
                    <MoneyText amount={item.requestedAmount} variant="label" />
                  </View>

                  {item.approvedAmount ? (
                    <View style={styles.amountBlock}>
                      <Text style={styles.caption}>Approved Amount</Text>
                      <MoneyText
                        amount={item.approvedAmount}
                        variant="label"
                        color={colors.success}
                      />
                    </View>
                  ) : null}

                  <View style={styles.amountBlockRight}>
                    <Text style={styles.caption}>Last Updated</Text>
                    <Text style={styles.updatedText}>
                      {formatDateTimeIST(item.updatedAt)}
                    </Text>
                  </View>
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
  list: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  referenceNo: {
    ...typography.h3,
  },
  hospitalName: {
    ...typography.bodySmall,
  },
  caption: {
    ...typography.caption,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  metaGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  metaCell: {
    flex: 1,
    gap: 2,
  },
  metaCellRight: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 2,
  },
  metaValue: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  amountBlock: {
    gap: 2,
  },
  amountBlockRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  updatedText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
