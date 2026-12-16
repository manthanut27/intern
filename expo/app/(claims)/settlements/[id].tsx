import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  ConfirmationDialog,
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
import { approveSettlement, getSettlementById } from '@/services/settlement.service';
import { useAuthStore } from '@/store/auth.store';
import type { Settlement } from '@/types/api';
import { formatDateTimeIST } from '@/utils/format';

export default function SettlementDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);

  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const loadSettlement = useCallback(
    async (isRefresh = false) => {
      if (!id) {
        setError('Missing settlement ID.');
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
        const res = await getSettlementById(id);
        setSettlement(res);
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
    void loadSettlement(false);
  }, [loadSettlement]);

  const handleConfirmApprove = async () => {
    if (!settlement) return;
    setSubmitting(true);
    setActionError(null);

    try {
      await approveSettlement(settlement.id);
      setConfirmVisible(false);
      const refreshed = await getSettlementById(settlement.id);
      setSettlement(refreshed);
    } catch (err) {
      setConfirmVisible(false);
      setActionError(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const requiresDualApprover = Boolean(
    settlement &&
      (settlement.requiresSecondApprover || Number(settlement.admissibleAmount) > 100_000),
  );
  const isCurrentUserPreparer = Boolean(
    settlement && user?.id && settlement.preparedById === user.id,
  );
  const isCurrentUserFirstApprover = Boolean(
    settlement && user?.id && settlement.firstApprovedById === user.id,
  );
  const dualApproverBlocked =
    requiresDualApprover && (isCurrentUserPreparer || isCurrentUserFirstApprover);

  const isApprovableStatus =
    settlement?.status === 'PENDING_APPROVAL' ||
    settlement?.status === 'AWAITING_SECOND_APPROVAL';

  const statusTone =
    settlement?.status === 'APPROVED' || settlement?.status === 'PAID'
      ? 'success'
      : settlement?.status === 'AWAITING_SECOND_APPROVAL'
        ? 'warning'
        : 'info';

  return (
    <ScreenContainer
      refreshing={refreshing}
      onRefresh={() => void loadSettlement(true)}
      header={
        <AppHeader
          title={settlement?.preauthReferenceNo ?? 'Settlement'}
          subtitle={settlement?.hospitalName}
          showBack
          onBackPress={() => router.back()}
        />
      }
    >
      {loading ? (
        <LoadingState message="Loading settlement..." />
      ) : error ? (
        <ErrorState
          title="Unable to load settlement"
          message={error}
          onRetry={() => void loadSettlement(false)}
        />
      ) : !settlement ? (
        <EmptyState
          title="Settlement not found"
          actionLabel="Go Back"
          onActionPress={() => router.back()}
        />
      ) : (
        <View style={styles.content}>
          {/* Header Status & Member Info */}
          <AppCard elevated style={styles.card}>
            <View style={styles.badgeRow}>
              <StatusBadge status={settlement.status} tone={statusTone} />
              {requiresDualApprover ? (
                <StatusBadge
                  status="SLA_WARNING"
                  label="Dual Approver (> ₹1,00,000)"
                  tone="warning"
                  size="sm"
                />
              ) : null}
            </View>

            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Member</Text>
              <Text style={styles.kvValue}>
                {settlement.memberName} ({settlement.memberNo})
              </Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Hospital</Text>
              <Text style={styles.kvValue}>{settlement.hospitalName}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Pre-Auth Ref</Text>
              <Text style={styles.kvValue}>{settlement.preauthReferenceNo}</Text>
            </View>
          </AppCard>

          {/* Settlement Calculation */}
          <View>
            <SectionHeader title="Calculation Breakdown" />
            <AppCard style={styles.card}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Final Bill</Text>
                <MoneyText amount={settlement.billedAmount} variant="bodySmall" />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Non-Payables</Text>
                <MoneyText
                  amount={settlement.calculation?.nonPayablesDeducted ?? '0.00'}
                  variant="bodySmall"
                  color={colors.error}
                />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Hospital Discount</Text>
                <MoneyText
                  amount={settlement.hospitalDiscountAmount}
                  variant="bodySmall"
                  color={colors.success}
                />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Approved Cap</Text>
                <MoneyText amount={settlement.lastApprovedAmount} variant="bodySmall" />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Admissible Amount</Text>
                <MoneyText amount={settlement.admissibleAmount} variant="label" />
              </View>

              <View style={styles.divider} />

              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Insurer Pays (Before Tax)</Text>
                <MoneyText amount={settlement.insurerPaysBeforeTax} variant="label" />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Patient Share</Text>
                <MoneyText amount={settlement.patientPays} variant="bodySmall" />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Tax Deducted (TDS)</Text>
                <MoneyText
                  amount={settlement.taxDeducted}
                  variant="bodySmall"
                  color={colors.error}
                />
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Unused Hold Released</Text>
                <MoneyText amount={settlement.unusedHoldReleased} variant="bodySmall" />
              </View>

              <View style={styles.divider} />

              <View style={styles.kvRow}>
                <Text style={styles.netLabel}>Net Payment to Hospital</Text>
                <MoneyText
                  amount={settlement.netPayableToHospital}
                  variant="h2"
                  color={colors.primary}
                />
              </View>
            </AppCard>
          </View>

          {/* Prepared-By & Approval Trail */}
          <View>
            <SectionHeader title="Approval Trail" />
            <AppCard style={styles.card}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Prepared By</Text>
                <Text style={styles.kvValue}>{settlement.preparedByName}</Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Prepared At</Text>
                <Text style={styles.kvValue}>
                  {formatDateTimeIST(settlement.preparedAt)}
                </Text>
              </View>

              {settlement.firstApprovedAt ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>First Approved By</Text>
                    <Text style={styles.kvValue}>
                      {settlement.firstApprovedByName ?? '—'}
                    </Text>
                  </View>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>First Approved At</Text>
                    <Text style={styles.kvValue}>
                      {formatDateTimeIST(settlement.firstApprovedAt)}
                    </Text>
                  </View>
                </>
              ) : null}

              {settlement.secondApprovedAt ? (
                <>
                  <View style={styles.divider} />
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Second Approved By</Text>
                    <Text style={styles.kvValue}>
                      {settlement.secondApprovedByName ?? '—'}
                    </Text>
                  </View>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Second Approved At</Text>
                    <Text style={styles.kvValue}>
                      {formatDateTimeIST(settlement.secondApprovedAt)}
                    </Text>
                  </View>
                </>
              ) : null}
            </AppCard>
          </View>

          {/* Approval Action */}
          <View>
            <SectionHeader title="Approval" />
            <AppCard style={styles.card}>
              {actionError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={18} color={colors.error} />
                  <Text style={styles.errorText}>{actionError}</Text>
                </View>
              ) : null}

              {dualApproverBlocked ? (
                <View style={styles.warningBanner}>
                  <Ionicons name="warning-outline" size={20} color={colors.warning} />
                  <Text style={styles.warningText}>
                    Dual-approver (&gt; ₹1,00,000):{' '}
                    {isCurrentUserPreparer
                      ? 'Preparer cannot approve this settlement.'
                      : 'Second Claims Manager approval required.'}
                  </Text>
                </View>
              ) : null}

              {isApprovableStatus ? (
                <PrimaryButton
                  title={
                    settlement.status === 'AWAITING_SECOND_APPROVAL'
                      ? 'Record Second Approval'
                      : 'Approve Settlement'
                  }
                  variant="success"
                  disabled={dualApproverBlocked || submitting}
                  loading={submitting}
                  onPress={() => setConfirmVisible(true)}
                  icon={
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={18}
                      color={colors.white}
                    />
                  }
                  fullWidth
                />
              ) : (
                <View style={styles.completedNotice}>
                  <Ionicons name="checkmark-done-circle" size={18} color={colors.success} />
                  <Text style={styles.completedText}>
                    Status: {settlement.status}. Disbursement is handled on web.
                  </Text>
                </View>
              )}
            </AppCard>
          </View>
        </View>
      )}

      <ConfirmationDialog
        visible={confirmVisible}
        title="Approve Settlement"
        message={`Approve ${settlement?.preauthReferenceNo ?? ''} (Net: ${
          settlement ? `₹${settlement.netPayableToHospital}` : ''
        })?`}
        confirmLabel="Approve"
        loading={submitting}
        onConfirm={() => void handleConfirmApprove()}
        onCancel={() => {
          if (!submitting) setConfirmVisible(false);
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  card: {
    gap: spacing.sm,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  kvLabel: {
    ...typography.bodySmall,
    flex: 1,
  },
  kvValue: {
    ...typography.label,
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  netLabel: {
    ...typography.h3,
    fontSize: 15,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  warningText: {
    ...typography.bodySmall,
    color: colors.warning,
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBg,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  errorText: {
    ...typography.bodySmall,
    color: colors.error,
    flex: 1,
  },
  completedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successBg,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  completedText: {
    ...typography.bodySmall,
    color: colors.success,
    flex: 1,
  },
});
