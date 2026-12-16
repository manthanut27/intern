import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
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
import { listPendingQueue } from '@/services/approval.service';
import { normalizeApiError } from '@/services/api-client';
import type { PreAuthSummary } from '@/types/api';
import { formatDateTimeIST, getSlaStatus, type SlaUrgencyLevel } from '@/utils/format';

const SLA_BADGE_MAP: Record<SlaUrgencyLevel, 'RED' | 'AMBER' | 'GREEN'> = {
  red: 'RED',
  amber: 'AMBER',
  green: 'GREEN',
  none: 'GREEN',
};

export default function MedicalPendingQueueScreen() {
  const router = useRouter();

  const [items, setItems] = useState<PreAuthSummary[]>([]);
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const list = await listPendingQueue(emergencyOnly);
        // Ensure oldest-first default sort
        const sorted = [...list].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );
        setItems(sorted);
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [emergencyOnly],
  );

  useEffect(() => {
    void loadQueue(false);
  }, [loadQueue]);

  return (
    <ScreenContainer
      scroll={false}
      padding={false}
      header={<AppHeader title="Pending Queue" />}
    >
      <View style={styles.filterBar}>
        <Pressable
          onPress={() => setEmergencyOnly((prev) => !prev)}
          accessibilityRole="button"
          accessibilityState={{ selected: emergencyOnly }}
          style={({ pressed }) => [
            styles.filterChip,
            emergencyOnly && styles.filterChipActive,
            pressed && styles.filterChipPressed,
          ]}
        >
          <Ionicons
            name={emergencyOnly ? 'flash' : 'flash-outline'}
            size={15}
            color={emergencyOnly ? colors.white : colors.error}
          />
          <Text
            style={[
              styles.filterChipText,
              emergencyOnly && styles.filterChipTextActive,
            ]}
          >
            Emergency Only
          </Text>
        </Pressable>

        <Text style={styles.countText}>
          {items.length} {items.length === 1 ? 'case' : 'cases'}
        </Text>
      </View>

      {loading ? (
        <LoadingState message="Loading pending queue..." />
      ) : error ? (
        <ErrorState
          title="Failed to load queue"
          message={error}
          onRetry={() => void loadQueue(false)}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadQueue(true)}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="checkmark-done-outline"
              title={emergencyOnly ? 'No emergency cases pending' : 'No pending cases'}
              description={
                emergencyOnly ? 'Clear filter to view planned cases.' : undefined
              }
              actionLabel={emergencyOnly ? 'Show All Cases' : undefined}
              onActionPress={emergencyOnly ? () => setEmergencyOnly(false) : undefined}
            />
          }
          renderItem={({ item }) => {
            const sla = getSlaStatus(item.slaDeadline);
            const badgeStatus = SLA_BADGE_MAP[sla.level];
            const displayStatus = item.status === 'QUERY' ? 'QUERY_RAISED' : item.status;

            return (
              <AppCard
                onPress={() => router.push(`/(medical)/review/${item.id}`)}
                elevated
                style={styles.card}
              >
                <View style={styles.topRow}>
                  <View style={styles.refGroup}>
                    <Text style={styles.refNo}>{item.referenceNo}</Text>
                    {item.kind === 'EMERGENCY' ? (
                      <StatusBadge status="RED" label="Emergency" size="sm" />
                    ) : (
                      <StatusBadge status="DRAFT" label="Planned" size="sm" showDot={false} />
                    )}
                  </View>
                  <StatusBadge status={badgeStatus} label={sla.label} size="sm" />
                </View>

                <Text style={styles.memberName}>
                  {item.memberName}{' '}
                  <Text style={styles.memberNo}>({item.memberNo})</Text>
                </Text>

                <Text style={styles.metaText} numberOfLines={1}>
                  {item.hospitalName}
                </Text>
                <Text style={styles.metaText} numberOfLines={1}>
                  {item.diagnosisName ?? item.diagnosisCode} •{' '}
                  {item.procedureName ?? item.procedureCode}
                </Text>

                <View style={styles.amountsRow}>
                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Requested</Text>
                    <MoneyText amount={item.requestedAmount} variant="label" />
                  </View>

                  <View style={styles.amountCol}>
                    <Text style={styles.amountLabel}>Admissible</Text>
                    {item.approvedAmount ? (
                      <MoneyText
                        amount={item.approvedAmount}
                        variant="label"
                        color={colors.success}
                      />
                    ) : (
                      <Text style={styles.pendingCalcText}>Pending calc</Text>
                    )}
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <StatusBadge status={displayStatus} size="sm" />
                  <Text style={styles.dateText}>
                    {formatDateTimeIST(item.submittedAt ?? item.createdAt)}
                  </Text>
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
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.error,
    backgroundColor: colors.errorBg,
  },
  filterChipActive: {
    backgroundColor: colors.error,
    borderColor: colors.error,
  },
  filterChipPressed: {
    opacity: 0.8,
  },
  filterChipText: {
    ...typography.label,
    fontSize: 13,
    color: colors.error,
  },
  filterChipTextActive: {
    color: colors.white,
  },
  countText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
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
    marginBottom: 2,
  },
  refGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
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
  metaText: {
    ...typography.bodySmall,
  },
  amountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  amountCol: {
    flex: 1,
    gap: 2,
  },
  amountLabel: {
    ...typography.caption,
    fontSize: 11,
  },
  pendingCalcText: {
    ...typography.bodySmall,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  dateText: {
    ...typography.caption,
    fontSize: 11,
  },
});
