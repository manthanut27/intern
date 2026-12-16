import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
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
import { listSettlements } from '@/services/settlement.service';
import type { Settlement, SettlementStatus } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

function getSettlementTone(status: SettlementStatus) {
  switch (status) {
    case 'APPROVED':
    case 'PAID':
      return 'success' as const;
    case 'AWAITING_SECOND_APPROVAL':
      return 'warning' as const;
    case 'PENDING_APPROVAL':
    default:
      return 'info' as const;
  }
}

export default function ClaimsSettlementsQueueScreen() {
  const router = useRouter();

  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSettlements = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const list = await listSettlements();
      setSettlements(list);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSettlements(false);
  }, [loadSettlements]);

  return (
    <ScreenContainer
      scroll={false}
      padding={false}
      header={<AppHeader title="Settlement Queue" />}
    >
      {loading ? (
        <LoadingState message="Loading settlements..." />
      ) : error ? (
        <ErrorState
          title="Failed to load settlements"
          message={error}
          onRetry={() => void loadSettlements(false)}
        />
      ) : (
        <FlatList
          data={settlements}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadSettlements(true)}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="No settlements"
            />
          }
          renderItem={({ item }) => {
            const isDual =
              item.requiresSecondApprover || Number(item.admissibleAmount) > 100_000;

            return (
              <AppCard
                onPress={() => router.push(`/(claims)/settlements/${item.id}`)}
                elevated
                style={styles.card}
              >
                <View style={styles.topRow}>
                  <Text style={styles.refNo}>{item.preauthReferenceNo}</Text>
                  <StatusBadge
                    status={item.status}
                    tone={getSettlementTone(item.status)}
                    size="sm"
                  />
                </View>

                <Text style={styles.memberName}>
                  {item.memberName}{' '}
                  <Text style={styles.memberNo}>({item.memberNo})</Text>
                </Text>
                <Text style={styles.hospitalText} numberOfLines={1}>
                  {item.hospitalName}
                </Text>

                {isDual ? (
                  <View style={styles.dualPill}>
                    <Ionicons name="people-outline" size={14} color={colors.warning} />
                    <Text style={styles.dualText}>Dual Approver (&gt; ₹1,00,000)</Text>
                  </View>
                ) : null}

                <View style={styles.amountsGrid}>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Final Bill</Text>
                    <MoneyText amount={item.billedAmount} variant="bodySmall" />
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Admissible</Text>
                    <MoneyText amount={item.admissibleAmount} variant="label" />
                  </View>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Net Payable</Text>
                    <MoneyText
                      amount={item.netPayableToHospital}
                      variant="label"
                      color={colors.primary}
                    />
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <Text style={styles.metaText} numberOfLines={1}>
                    Prepared by {item.preparedByName}
                  </Text>
                  <Text style={styles.metaText}>{formatDateTimeIST(item.preparedAt)}</Text>
                </View>
              </AppCard>
            );
          }}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    flexGrow: 1,
  },
  card: {
    gap: spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  refNo: {
    ...typography.label,
    color: colors.primary,
  },
  memberName: {
    ...typography.h3,
    fontSize: 16,
  },
  memberNo: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  hospitalText: {
    ...typography.bodySmall,
  },
  dualPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warningBg,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    marginTop: 2,
  },
  dualText: {
    ...typography.caption,
    color: colors.warning,
    fontSize: 11,
  },
  amountsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  amountCol: {
    flex: 1,
    gap: 2,
  },
  amountLabel: {
    ...typography.caption,
    fontSize: 11,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  metaText: {
    ...typography.caption,
    fontSize: 11,
    flexShrink: 1,
  },
});
