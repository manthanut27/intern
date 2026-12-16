import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  FormInput,
  LoadingState,
  MoneyText,
  PrimaryButton,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import { normalizeApiError } from '@/services/api-client';
import {
  dischargePreAuth,
  getPreAuthById,
  getPreAuthTimeline,
  replyToQuery,
} from '@/services/preauth.service';
import { getSettlementById } from '@/services/settlement.service';
import type {
  DischargeType,
  PreAuth,
  PreAuthStatus,
  Settlement,
  TimelineEvent,
} from '@/types/api';
import { formatDateIST, formatDateTimeIST } from '@/utils/format';

const DISCHARGE_TYPES: { value: DischargeType; label: string }[] = [
  { value: 'NORMAL', label: 'Normal' },
  { value: 'DAMA', label: 'DAMA' },
  { value: 'TRANSFERRED', label: 'Transferred' },
  { value: 'EXPIRED', label: 'Expired' },
];

function mapPreAuthBadgeStatus(status: PreAuthStatus): string {
  return status === 'QUERY' ? 'QUERY_RAISED' : status;
}

export default function HospitalRequestDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [isOnline, setIsOnline] = useState(true);
  const [preauth, setPreauth] = useState<PreAuth | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [settlement, setSettlement] = useState<Settlement | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Query reply state
  const [replyMessage, setReplyMessage] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replying, setReplying] = useState(false);

  // Discharge state
  const [dischargeType, setDischargeType] = useState<DischargeType>('NORMAL');
  const [dischargeConfirmVisible, setDischargeConfirmVisible] = useState(false);
  const [discharging, setDischarging] = useState(false);

  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (!id) {
        setError('Missing pre-authorization ID.');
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
        const [detail, events] = await Promise.all([
          getPreAuthById(id),
          getPreAuthTimeline(id).catch(() => []),
        ]);
        setPreauth(detail);
        setTimeline(events.length > 0 ? events : (detail.timeline ?? []));

        if (detail.settlementId) {
          const settlementData = await getSettlementById(detail.settlementId).catch(
            () => null,
          );
          setSettlement(settlementData);
        } else {
          setSettlement(null);
        }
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
    void loadDetail(false);
  }, [loadDetail]);

  const handleReplySubmit = async () => {
    if (!preauth) return;
    if (!replyMessage.trim()) {
      setReplyError('Please enter a response to the medical officer query.');
      return;
    }
    setReplyError(null);
    setActionError(null);
    setActionFeedback(null);
    setReplying(true);

    try {
      await replyToQuery(preauth.id, { message: replyMessage.trim() });
      setReplyMessage('');
      setActionFeedback('Query reply submitted. Status updated to Under Review.');
      await loadDetail(true);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setReplying(false);
    }
  };

  const handleConfirmDischarge = async () => {
    if (!preauth) return;
    setDischarging(true);
    setActionError(null);
    setActionFeedback(null);

    try {
      await dischargePreAuth(preauth.id, {
        dischargedAt: new Date().toISOString(),
        type: dischargeType,
      });
      setDischargeConfirmVisible(false);
      setActionFeedback(`Patient discharged (${dischargeType}).`);
      await loadDetail(true);
    } catch (err) {
      setDischargeConfirmVisible(false);
      setActionError(normalizeApiError(err).message);
    } finally {
      setDischarging(false);
    }
  };

  const header = (
    <AppHeader
      title={preauth?.referenceNo ?? 'Pre-Auth Detail'}
      subtitle={preauth ? `${preauth.memberName} (${preauth.memberNo})` : undefined}
      showBack
      onBackPress={() => router.back()}
      isOffline={!isOnline}
    />
  );

  if (loading && !refreshing) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <LoadingState fullScreen message="Loading pre-authorization details..." />
      </ScreenContainer>
    );
  }

  if (error) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <ErrorState message={error} onRetry={() => void loadDetail(false)} />
      </ScreenContainer>
    );
  }

  if (!preauth) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <EmptyState
          title="Pre-authorization not found"
          description="Record could not be loaded."
          icon="document-text-outline"
        />
      </ScreenContainer>
    );
  }

  const hospitalRemarks = (preauth.remarks ?? []).filter(
    (r) => r.visibility === 'VISIBLE_TO_HOSPITAL',
  );
  const canReply = preauth.status === 'QUERY';
  const canDischarge =
    preauth.status === 'APPROVED' || preauth.status === 'ADMITTED';

  return (
    <ScreenContainer
      header={header}
      keyboardAvoiding
      refreshing={refreshing}
      onRefresh={() => void loadDetail(true)}
    >
      {actionFeedback ? (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{actionFeedback}</Text>
        </View>
      ) : null}

      {actionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      {preauth.stayOverrunWarning ? (
        <View style={styles.warningBanner}>
          <Ionicons name="warning-outline" size={18} color={colors.warning} />
          <Text style={styles.warningBannerText}>
            Stay Overrun Warning: Actual stay exceeds expected days.
          </Text>
        </View>
      ) : null}

      {/* Summary & Status */}
      <AppCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flexOne}>
            <Text style={styles.refTitle}>{preauth.referenceNo}</Text>
            <Text style={styles.subText}>
              {preauth.kind} • {preauth.roomType} •{' '}
              {preauth.accident ? 'Accident Case' : 'Non-Accident'}
            </Text>
          </View>
          <StatusBadge status={mapPreAuthBadgeStatus(preauth.status)} />
        </View>

        <View style={styles.divider} />

        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Diagnosis</Text>
            <Text style={styles.infoValue}>
              {preauth.diagnosisCode}
              {preauth.diagnosisName ? ` — ${preauth.diagnosisName}` : ''}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Procedure</Text>
            <Text style={styles.infoValue}>
              {preauth.procedureCode}
              {preauth.procedureName ? ` — ${preauth.procedureName}` : ''}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Admission</Text>
            <Text style={styles.infoValue}>
              {formatDateTimeIST(preauth.admissionAt)}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Expected Stay</Text>
            <Text style={styles.infoValue}>{preauth.expectedDays} day(s)</Text>
          </View>
          {preauth.dischargedAt ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Discharged</Text>
              <Text style={styles.infoValue}>
                {formatDateTimeIST(preauth.dischargedAt)} ({preauth.dischargeType})
              </Text>
            </View>
          ) : null}
        </View>
      </AppCard>

      {/* Financials */}
      <SectionHeader title="Financial Summary" />
      <AppCard style={styles.card}>
        <View style={styles.infoGrid}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Requested Amount</Text>
            <MoneyText amount={preauth.requestedAmount} variant="label" />
          </View>
          {preauth.approvedAmount ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Approved Amount</Text>
              <MoneyText
                amount={preauth.approvedAmount}
                variant="h3"
                color={colors.success}
              />
            </View>
          ) : null}
        </View>

        {preauth.estimateLines.length > 0 ? (
          <>
            <View style={styles.divider} />
            <Text style={styles.subHeading}>Estimate Breakdown</Text>
            {preauth.estimateLines.map((line, idx) => (
              <View key={`${line.head}_${idx}`} style={styles.infoRow}>
                <Text style={styles.infoLabel}>{line.head}</Text>
                <MoneyText amount={line.amount} variant="bodySmall" />
              </View>
            ))}
          </>
        ) : null}
      </AppCard>

      {/* Query Reply */}
      {canReply ? (
        <>
          <SectionHeader title="Respond to Query" />
          <AppCard style={styles.card}>
            <FormInput
              label="Reply Message"
              required
              value={replyMessage}
              onChangeText={setReplyMessage}
              placeholder="Enter clinical clarification or supporting details..."
              multiline
              error={replyError ?? undefined}
            />
            <PrimaryButton
              title="Submit Query Reply"
              onPress={() => void handleReplySubmit()}
              loading={replying}
              fullWidth
            />
          </AppCard>
        </>
      ) : null}

      {/* Discharge Action */}
      {canDischarge ? (
        <>
          <SectionHeader title="Patient Discharge" />
          <AppCard style={styles.card}>
            <Text style={styles.subHeading}>Discharge Type</Text>
            <View style={styles.chipRow}>
              {DISCHARGE_TYPES.map((dt) => {
                const active = dischargeType === dt.value;
                return (
                  <Pressable
                    key={dt.value}
                    onPress={() => setDischargeType(dt.value)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {dt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <PrimaryButton
              title="Record Discharge"
              onPress={() => setDischargeConfirmVisible(true)}
              loading={discharging}
              fullWidth
            />
          </AppCard>
        </>
      ) : null}

      {/* Payment & Settlement Status */}
      <SectionHeader title="Payment & Settlement Status" />
      <AppCard style={styles.card}>
        {settlement ? (
          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Settlement Status</Text>
              <StatusBadge status={settlement.status} size="sm" />
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Net Payable to Hospital</Text>
              <MoneyText
                amount={settlement.netPayableToHospital}
                variant="label"
                color={colors.primary}
              />
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Patient Pays</Text>
              <MoneyText amount={settlement.patientPays} variant="bodySmall" />
            </View>

            {settlement.payments && settlement.payments.length > 0 ? (
              <>
                <View style={styles.divider} />
                <Text style={styles.subHeading}>Recorded Payments</Text>
                {settlement.payments.map((pmt) => (
                  <View key={pmt.id} style={styles.paymentItem}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoValue}>
                        {pmt.mode} • {pmt.referenceNo}
                      </Text>
                      <MoneyText
                        amount={pmt.amount}
                        variant="label"
                        color={pmt.isReversal ? colors.error : colors.success}
                      />
                    </View>
                    <Text style={styles.dateText}>
                      Paid on {formatDateIST(pmt.paidOn)}
                      {pmt.isReversal ? ' (Reversal)' : ''}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        ) : (
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Payment Status</Text>
            <Text style={styles.infoValue}>
              {preauth.status === 'PAID'
                ? 'Paid'
                : preauth.status === 'SETTLED'
                  ? 'Settled'
                  : preauth.status === 'DISCHARGED'
                    ? 'Awaiting Settlement'
                    : 'Pending Discharge'}
            </Text>
          </View>
        )}
      </AppCard>

      {/* Remarks */}
      {hospitalRemarks.length > 0 ? (
        <>
          <SectionHeader title="Remarks" />
          <AppCard style={styles.card}>
            {hospitalRemarks.map((rem) => (
              <View key={rem.id} style={styles.remarkItem}>
                <View style={styles.rowBetween}>
                  <Text style={styles.remarkAuthor}>{rem.authorName}</Text>
                  <Text style={styles.dateText}>
                    {formatDateTimeIST(rem.createdAt)}
                  </Text>
                </View>
                <Text style={styles.remarkBody}>{rem.body}</Text>
              </View>
            ))}
          </AppCard>
        </>
      ) : null}

      {/* Timeline */}
      <SectionHeader title="Timeline" />
      <AppCard style={styles.card}>
        {timeline.length === 0 ? (
          <Text style={styles.subText}>No timeline events recorded yet.</Text>
        ) : (
          timeline.map((evt, idx) => (
            <View
              key={evt.id}
              style={[
                styles.timelineItem,
                idx === timeline.length - 1 && styles.timelineItemLast,
              ]}
            >
              <View style={styles.timelineDot} />
              <View style={styles.flexOne}>
                <Text style={styles.timelineTitle}>{evt.title}</Text>
                {evt.description ? (
                  <Text style={styles.timelineDesc}>{evt.description}</Text>
                ) : null}
                <Text style={styles.dateText}>
                  {evt.actorName} • {formatDateTimeIST(evt.createdAt)}
                </Text>
              </View>
            </View>
          ))
        )}
      </AppCard>

      <ConfirmationDialog
        visible={dischargeConfirmVisible}
        title="Confirm Patient Discharge"
        message={`Record ${dischargeType} discharge for ${preauth.memberName} (${preauth.referenceNo})?`}
        confirmLabel="Confirm Discharge"
        loading={discharging}
        onConfirm={() => void handleConfirmDischarge()}
        onCancel={() => setDischargeConfirmVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  refTitle: {
    ...typography.h3,
    color: colors.primary,
  },
  subText: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  subHeading: {
    ...typography.label,
    color: colors.textPrimary,
  },
  infoGrid: {
    gap: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoLabel: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  infoValue: {
    ...typography.label,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  chipText: {
    ...typography.label,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.primary,
  },
  paymentItem: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: 2,
  },
  remarkItem: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  remarkAuthor: {
    ...typography.label,
    color: colors.textPrimary,
  },
  remarkBody: {
    ...typography.bodySmall,
    color: colors.textPrimary,
  },
  timelineItem: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timelineItemLast: {
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginTop: 5,
  },
  timelineTitle: {
    ...typography.label,
    color: colors.textPrimary,
  },
  timelineDesc: {
    ...typography.bodySmall,
    color: colors.textSecondary,
    marginVertical: 2,
  },
  dateText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  successBanner: {
    backgroundColor: colors.successBg,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  successBannerText: {
    ...typography.bodySmall,
    color: colors.success,
  },
  errorBanner: {
    backgroundColor: colors.errorBg,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    ...typography.bodySmall,
    color: colors.error,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  warningBannerText: {
    ...typography.bodySmall,
    color: colors.warning,
    flex: 1,
  },
});
