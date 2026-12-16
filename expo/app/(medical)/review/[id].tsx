import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
  SecondaryButton,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import {
  approvePreAuth,
  decideEnhancement,
  openPreAuthForReview,
  queryPreAuth,
  rejectPreAuth,
} from '@/services/approval.service';
import { normalizeApiError } from '@/services/api-client';
import { getMemberById } from '@/services/member.service';
import { getPreAuthById } from '@/services/preauth.service';
import type { Enhancement, Member, PreAuth } from '@/types/api';
import { formatDateIST, formatDateTimeIST, getSlaStatus } from '@/utils/format';

const QUICK_QUERY_TEMPLATES = [
  'Please upload latest clinical notes and treating doctor advice.',
  'Please provide diagnostic and lab reports supporting the diagnosis.',
  'Clarify room category and itemized cost breakup.',
  'Confirm pre-existing disease history and symptom duration.',
];

type PendingPreAuthAction =
  | { kind: 'APPROVE' }
  | { kind: 'QUERY'; remark: string }
  | { kind: 'REJECT'; remark: string }
  | { kind: 'ENHANCEMENT'; version: number; decision: 'APPROVE' | 'REJECT'; remark?: string };

const COST_HEAD_LABELS: Record<string, string> = {
  ROOM_RENT: 'Room Rent',
  DOCTOR: 'Doctor Fees',
  SURGERY: 'Surgery / Procedure',
  MEDICINES: 'Medicines',
  CONSUMABLES: 'Consumables',
  DIAGNOSTICS: 'Diagnostics',
  OTHER: 'Other Charges',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MedicalReviewDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [preauth, setPreauth] = useState<PreAuth | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [remarkText, setRemarkText] = useState('');
  const [remarkError, setRemarkError] = useState<string | null>(null);
  const [enhancementRemark, setEnhancementRemark] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingPreAuthAction | null>(null);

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
        let record = await getPreAuthById(id);

        // Call POST /preauths/:id/open if still in SUBMITTED state
        if (record.status === 'SUBMITTED') {
          record = await openPreAuthForReview(id);
        }

        setPreauth(record);

        try {
          const memberRes = await getMemberById(record.memberId);
          setMember(memberRes);
        } catch {
          // Member detail enrichment is non-fatal
          setMember(null);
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

  const handleRequestAction = (type: 'APPROVE' | 'QUERY' | 'REJECT') => {
    if (!preauth) return;
    setActionError(null);
    setRemarkError(null);

    if (preauth.status !== 'SUBMITTED' && preauth.status !== 'UNDER_REVIEW') {
      setActionError(`Cannot perform ${type.toLowerCase()} in ${preauth.status} status.`);
      return;
    }

    if (type === 'APPROVE') {
      setPendingAction({ kind: 'APPROVE' });
      return;
    }

    const trimmed = remarkText.trim();
    if (trimmed.length < 10) {
      setRemarkError('Remark must be at least 10 characters for Query or Reject.');
      return;
    }

    setPendingAction({ kind: type, remark: trimmed });
  };

  const handleRequestEnhancementDecision = (
    enhancement: Enhancement,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    if (enhancement.status !== 'PENDING') {
      setActionError('This enhancement has already been decided.');
      return;
    }
    setActionError(null);
    setPendingAction({
      kind: 'ENHANCEMENT',
      version: enhancement.version,
      decision,
      remark: enhancementRemark.trim() || undefined,
    });
  };

  const handleConfirmDecision = async () => {
    if (!preauth || !pendingAction) return;

    setSubmitting(true);
    setActionError(null);

    try {
      if (pendingAction.kind === 'APPROVE') {
        await approvePreAuth(preauth.id);
      } else if (pendingAction.kind === 'QUERY') {
        await queryPreAuth(preauth.id, { remark: pendingAction.remark });
        setRemarkText('');
      } else if (pendingAction.kind === 'REJECT') {
        await rejectPreAuth(preauth.id, { remark: pendingAction.remark });
        setRemarkText('');
      } else if (pendingAction.kind === 'ENHANCEMENT') {
        await decideEnhancement(preauth.id, pendingAction.version, {
          decision: pendingAction.decision,
          remark: pendingAction.remark,
        });
        setEnhancementRemark('');
      }

      setPendingAction(null);
      const refreshed = await getPreAuthById(preauth.id);
      setPreauth(refreshed);
    } catch (err) {
      setPendingAction(null);
      setActionError(normalizeApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const getDialogMeta = (): {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
  } => {
    if (!pendingAction) {
      return { title: '', message: '', confirmLabel: 'Confirm', destructive: false };
    }
    if (pendingAction.kind === 'APPROVE') {
      return {
        title: 'Approve Pre-Authorization',
        message: `Approve ${preauth?.referenceNo ?? ''} at admissible amount?`,
        confirmLabel: 'Approve',
        destructive: false,
      };
    }
    if (pendingAction.kind === 'QUERY') {
      return {
        title: 'Raise Hospital Query',
        message: `Send query to hospital for ${preauth?.referenceNo ?? ''}?`,
        confirmLabel: 'Send Query',
        destructive: false,
      };
    }
    if (pendingAction.kind === 'REJECT') {
      return {
        title: 'Reject Pre-Authorization',
        message: `Reject ${preauth?.referenceNo ?? ''}? This cannot be undone.`,
        confirmLabel: 'Reject',
        destructive: true,
      };
    }
    return {
      title: `${pendingAction.decision === 'APPROVE' ? 'Approve' : 'Reject'} Enhancement v${pendingAction.version}`,
      message: `Confirm ${pendingAction.decision.toLowerCase()} decision for enhancement v${pendingAction.version}?`,
      confirmLabel: pendingAction.decision === 'APPROVE' ? 'Approve' : 'Reject',
      destructive: pendingAction.decision === 'REJECT',
    };
  };

  const canMakeDecision =
    preauth?.status === 'SUBMITTED' || preauth?.status === 'UNDER_REVIEW';

  const sla = getSlaStatus(preauth?.slaDeadline);
  const slaBadgeStatus =
    sla.level === 'red' ? 'RED' : sla.level === 'amber' ? 'AMBER' : 'GREEN';

  const dialogMeta = getDialogMeta();

  return (
    <ScreenContainer
      keyboardAvoiding
      refreshing={refreshing}
      onRefresh={() => void loadDetail(true)}
      header={
        <AppHeader
          title={preauth?.referenceNo ?? 'Pre-Auth Review'}
          subtitle={preauth?.hospitalName}
          showBack
          onBackPress={() => router.back()}
        />
      }
    >
      {loading ? (
        <LoadingState message="Loading pre-authorization..." />
      ) : error ? (
        <ErrorState
          title="Unable to load pre-authorization"
          message={error}
          onRetry={() => void loadDetail(false)}
        />
      ) : !preauth ? (
        <EmptyState
          title="Pre-authorization not found"
          actionLabel="Go Back"
          onActionPress={() => router.back()}
        />
      ) : (
        <View style={styles.content}>
          {/* Status & Alerts */}
          <AppCard elevated style={styles.sectionCard}>
            <View style={styles.badgeRow}>
              <StatusBadge
                status={preauth.status === 'QUERY' ? 'QUERY_RAISED' : preauth.status}
              />
              {preauth.kind === 'EMERGENCY' ? (
                <StatusBadge status="RED" label="Emergency" size="sm" />
              ) : (
                <StatusBadge status="DRAFT" label="Planned" size="sm" showDot={false} />
              )}
              {preauth.accident ? (
                <StatusBadge status="SLA_WARNING" label="Accident" size="sm" />
              ) : null}
              {preauth.slaDeadline ? (
                <StatusBadge status={slaBadgeStatus} label={sla.label} size="sm" />
              ) : null}
            </View>

            {preauth.overlappingAlert ? (
              <View style={styles.warningBanner}>
                <Ionicons name="warning-outline" size={18} color={colors.warning} />
                <Text style={styles.warningText}>
                  Overlapping admission detected
                  {preauth.overlappingPreauthIds?.length
                    ? ` (${preauth.overlappingPreauthIds.join(', ')})`
                    : ''}.
                </Text>
              </View>
            ) : null}

            {preauth.stayOverrunWarning ? (
              <View style={styles.warningBanner}>
                <Ionicons name="time-outline" size={18} color={colors.warning} />
                <Text style={styles.warningText}>
                  Stay exceeded expected {preauth.expectedDays} day(s).
                </Text>
              </View>
            ) : null}
          </AppCard>

          {/* Member & Policy */}
          <View>
            <SectionHeader title="Member & Policy" />
            <AppCard style={styles.sectionCard}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Member</Text>
                <Text style={styles.kvValue}>
                  {preauth.memberName} ({preauth.memberNo})
                </Text>
              </View>
              {member ? (
                <>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Policy Number</Text>
                    <Text style={styles.kvValue}>
                      {member.policyNumber} ({member.policy?.policyType ?? '—'})
                    </Text>
                  </View>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Policy Status</Text>
                    <StatusBadge
                      status={member.policyStatus === 'ACTIVE' ? 'APPROVED' : 'REJECTED'}
                      label={member.policyStatus}
                      size="sm"
                    />
                  </View>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Sum Insured</Text>
                    <MoneyText amount={member.cover.sumInsured} variant="label" />
                  </View>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Available Balance</Text>
                    <MoneyText
                      amount={member.cover.availableBalance}
                      variant="label"
                      color={colors.success}
                    />
                  </View>
                  {member.declaredPed?.length ? (
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Declared PED</Text>
                      <Text style={styles.kvValue}>{member.declaredPed.join(', ')}</Text>
                    </View>
                  ) : null}
                  {member.waitingPeriods?.length ? (
                    <View style={styles.subList}>
                      <Text style={styles.subListTitle}>Waiting Periods</Text>
                      {member.waitingPeriods.map((wp) => (
                        <View key={wp.code} style={styles.checkRow}>
                          <Ionicons
                            name={wp.satisfied ? 'checkmark-circle' : 'close-circle'}
                            size={16}
                            color={wp.satisfied ? colors.success : colors.error}
                          />
                          <Text style={styles.checkText}>
                            {wp.label} (from {formatDateIST(wp.eligibleFrom)})
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : (
                <Text style={styles.mutedNote}>
                  Member policy details unavailable.
                </Text>
              )}
            </AppCard>
          </View>

          {/* Eligibility */}
          <View>
            <SectionHeader title="Eligibility" />
            <AppCard style={styles.sectionCard}>
              {preauth.eligibility?.checks?.length ? (
                preauth.eligibility.checks.map((chk) => (
                  <View key={chk.rule} style={styles.checkRow}>
                    <Ionicons
                      name={chk.passed ? 'checkmark-circle' : 'close-circle'}
                      size={18}
                      color={chk.passed ? colors.success : colors.error}
                    />
                    <View style={styles.checkBody}>
                      <Text style={styles.kvValue}>{chk.rule.replace(/_/g, ' ')}</Text>
                      {chk.reason ? (
                        <Text style={styles.mutedNote}>{chk.reason}</Text>
                      ) : null}
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.checkRow}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                  <Text style={styles.checkText}>
                    Eligibility checks passed.
                  </Text>
                </View>
              )}
            </AppCard>
          </View>

          {/* Clinical & Estimate */}
          <View>
            <SectionHeader title="Clinical & Estimate" />
            <AppCard style={styles.sectionCard}>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Diagnosis</Text>
                <Text style={styles.kvValue}>
                  {preauth.diagnosisName ?? preauth.diagnosisCode} ({preauth.diagnosisCode})
                </Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Procedure</Text>
                <Text style={styles.kvValue}>
                  {preauth.procedureName ?? preauth.procedureCode} ({preauth.procedureCode})
                </Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Room & Stay</Text>
                <Text style={styles.kvValue}>
                  {preauth.roomType} • {preauth.expectedDays} day(s)
                </Text>
              </View>
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Admission</Text>
                <Text style={styles.kvValue}>{formatDateTimeIST(preauth.admissionAt)}</Text>
              </View>

              <View style={styles.divider} />
              <Text style={styles.subListTitle}>Estimate Line Items</Text>
              {preauth.estimateLines.map((line, idx) => (
                <View key={`${line.head}-${idx}`} style={styles.kvRow}>
                  <Text style={styles.kvLabel}>
                    {COST_HEAD_LABELS[line.head] ?? line.head}
                    {line.description ? ` (${line.description})` : ''}
                  </Text>
                  <MoneyText amount={line.amount} variant="bodySmall" color={colors.textPrimary} />
                </View>
              ))}
              <View style={styles.divider} />
              <View style={styles.kvRow}>
                <Text style={styles.totalLabel}>Total Requested</Text>
                <MoneyText amount={preauth.requestedAmount} variant="h3" />
              </View>
            </AppCard>
          </View>

          {/* Admissibility Breakdown */}
          <View>
            <SectionHeader title="Admissibility Breakdown" />
            <AppCard style={styles.sectionCard}>
              {preauth.calculation ? (
                <>
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>Estimate Total</Text>
                    <MoneyText amount={preauth.calculation.estimateTotal} variant="bodySmall" />
                  </View>
                  {preauth.calculation.nonPayablesDeducted ? (
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Non-Payables Deducted</Text>
                      <MoneyText
                        amount={preauth.calculation.nonPayablesDeducted}
                        variant="bodySmall"
                        color={colors.error}
                      />
                    </View>
                  ) : null}
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>After Non-Payables</Text>
                    <MoneyText amount={preauth.calculation.afterNonPayables} variant="bodySmall" />
                  </View>
                  {preauth.calculation.roomCapApplied ? (
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Room Cap</Text>
                      <Text style={styles.kvValue}>{preauth.calculation.roomCapApplied}</Text>
                    </View>
                  ) : null}
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>After Room Cap</Text>
                    <MoneyText amount={preauth.calculation.afterRoomCap} variant="bodySmall" />
                  </View>
                  {preauth.calculation.procedureSubLimit ? (
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Procedure Sub-Limit</Text>
                      <Text style={styles.kvValue}>{preauth.calculation.procedureSubLimit}</Text>
                    </View>
                  ) : null}
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>After Procedure Limit</Text>
                    <MoneyText
                      amount={preauth.calculation.afterProcedureLimit}
                      variant="bodySmall"
                    />
                  </View>
                  {preauth.calculation.coPayDeducted ? (
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Co-Pay Deducted</Text>
                      <MoneyText
                        amount={preauth.calculation.coPayDeducted}
                        variant="bodySmall"
                        color={colors.error}
                      />
                    </View>
                  ) : null}
                  <View style={styles.kvRow}>
                    <Text style={styles.kvLabel}>After Co-Pay</Text>
                    <MoneyText amount={preauth.calculation.afterCoPay} variant="bodySmall" />
                  </View>
                  {preauth.calculation.availableCoverCap ? (
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Available Cover Cap</Text>
                      <MoneyText
                        amount={preauth.calculation.availableCoverCap}
                        variant="bodySmall"
                      />
                    </View>
                  ) : null}
                  <View style={styles.divider} />
                  <View style={styles.kvRow}>
                    <Text style={styles.totalLabel}>Admissible Amount</Text>
                    <MoneyText
                      amount={preauth.calculation.approvedAmount}
                      variant="h3"
                      color={colors.success}
                    />
                  </View>
                </>
              ) : (
                <Text style={styles.mutedNote}>
                  Calculation not available yet.
                </Text>
              )}
            </AppCard>
          </View>

          {/* Attachments */}
          <View>
            <SectionHeader title="Attachments" />
            <AppCard style={styles.sectionCard}>
              {preauth.attachments?.length ? (
                preauth.attachments.map((att) => (
                  <View key={att.id} style={styles.attachmentRow}>
                    <Ionicons name="document-attach-outline" size={20} color={colors.primary} />
                    <View style={styles.attachmentBody}>
                      <Text style={styles.kvValue}>{att.fileName}</Text>
                      <Text style={styles.mutedNote}>
                        {att.category.replace(/_/g, ' ')} • {formatFileSize(att.sizeBytes)} •{' '}
                        {formatDateTimeIST(att.uploadedAt)}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.mutedNote}>No documents attached.</Text>
              )}
            </AppCard>
          </View>

          {/* Enhancements */}
          {preauth.enhancements?.length ? (
            <View>
              <SectionHeader title="Enhancements" />
              <View style={styles.stackGap}>
                {preauth.enhancements.map((enh) => (
                  <AppCard key={enh.id} style={styles.sectionCard}>
                    <View style={styles.badgeRow}>
                      <Text style={styles.kvValue}>Enhancement v{enh.version}</Text>
                      <StatusBadge
                        status={
                          enh.status === 'PENDING' ? 'ENHANCEMENT_REQUESTED' : enh.status
                        }
                        size="sm"
                      />
                      {enh.flaggedForManualReview ? (
                        <StatusBadge status="AMBER" label="Manual Review Flag" size="sm" />
                      ) : null}
                    </View>

                    <Text style={styles.bodyText}>{enh.reason}</Text>

                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Previous Total</Text>
                      <MoneyText amount={enh.previousTotal} variant="bodySmall" />
                    </View>
                    <View style={styles.kvRow}>
                      <Text style={styles.kvLabel}>Requested Total</Text>
                      <MoneyText amount={enh.requestedTotal} variant="label" />
                    </View>

                    {enh.status === 'PENDING' ? (
                      <View style={styles.enhActions}>
                        <FormInput
                          label="Remark (optional)"
                          placeholder="Clinical note..."
                          value={enhancementRemark}
                          onChangeText={setEnhancementRemark}
                        />
                        <View style={styles.actionRow}>
                          <View style={styles.actionCol}>
                            <SecondaryButton
                              title="Reject"
                              onPress={() => handleRequestEnhancementDecision(enh, 'REJECT')}
                              disabled={submitting}
                              fullWidth
                            />
                          </View>
                          <View style={styles.actionCol}>
                            <PrimaryButton
                              title="Approve"
                              variant="success"
                              onPress={() => handleRequestEnhancementDecision(enh, 'APPROVE')}
                              disabled={submitting}
                              fullWidth
                            />
                          </View>
                        </View>
                      </View>
                    ) : enh.decisionRemark ? (
                      <Text style={styles.mutedNote}>
                        Decision Remark: {enh.decisionRemark}
                      </Text>
                    ) : null}
                  </AppCard>
                ))}
              </View>
            </View>
          ) : null}

          {/* Remarks */}
          <View>
            <SectionHeader title="Remarks" />
            <AppCard style={styles.sectionCard}>
              {preauth.remarks?.length ? (
                preauth.remarks.map((rem) => {
                  const isInternal = rem.visibility === 'INTERNAL';
                  return (
                    <View key={rem.id} style={styles.remarkItem}>
                      <View style={styles.remarkHeader}>
                        <Text style={styles.kvValue}>{rem.authorName}</Text>
                        <StatusBadge
                          status={isInternal ? 'SLA_WARNING' : 'SUBMITTED'}
                          label={isInternal ? 'Internal' : 'Hospital-Visible'}
                          tone={isInternal ? 'warning' : 'info'}
                          size="sm"
                          showDot={false}
                        />
                      </View>
                      <Text style={styles.bodyText}>{rem.body}</Text>
                      <Text style={styles.mutedNote}>
                        {rem.authorRole.replace(/_/g, ' ')} • {formatDateTimeIST(rem.createdAt)}
                      </Text>
                    </View>
                  );
                })
              ) : (
                <Text style={styles.mutedNote}>No remarks recorded yet.</Text>
              )}
            </AppCard>
          </View>

          {/* Medical Decision Panel */}
          <View>
            <SectionHeader title="Decision" />
            <AppCard style={styles.sectionCard}>
              {actionError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={18} color={colors.error} />
                  <Text style={styles.errorBannerText}>{actionError}</Text>
                </View>
              ) : null}

              {!canMakeDecision ? (
                <View style={styles.lockedNotice}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.textSecondary} />
                  <Text style={styles.lockedText}>
                    {preauth.status === 'QUERY'
                      ? 'Awaiting hospital response.'
                      : `Actions disabled (${preauth.status}).`}
                  </Text>
                </View>
              ) : (
                <>
                  <Text style={styles.subListTitle}>Quick Query Templates</Text>
                  <View style={styles.templateWrap}>
                    {QUICK_QUERY_TEMPLATES.map((tpl) => (
                      <Pressable
                        key={tpl}
                        onPress={() => {
                          setRemarkText(tpl);
                          setRemarkError(null);
                        }}
                        style={({ pressed }) => [
                          styles.templateChip,
                          pressed && styles.templateChipPressed,
                        ]}
                      >
                        <Text style={styles.templateChipText}>{tpl}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <FormInput
                    label="Query / Rejection Remark"
                    placeholder="Min 10 characters for Query or Reject"
                    multiline
                    value={remarkText}
                    onChangeText={(text) => {
                      setRemarkText(text);
                      if (remarkError) setRemarkError(null);
                    }}
                    error={remarkError ?? undefined}
                  />

                  <View style={styles.actionRow}>
                    <View style={styles.actionCol}>
                      <SecondaryButton
                        title="Query"
                        onPress={() => handleRequestAction('QUERY')}
                        disabled={submitting}
                        fullWidth
                      />
                    </View>
                    <View style={styles.actionCol}>
                      <PrimaryButton
                        title="Reject"
                        variant="danger"
                        onPress={() => handleRequestAction('REJECT')}
                        disabled={submitting}
                        fullWidth
                      />
                    </View>
                  </View>

                  <PrimaryButton
                    title="Approve Pre-Auth"
                    variant="success"
                    onPress={() => handleRequestAction('APPROVE')}
                    disabled={submitting}
                    icon={<Ionicons name="checkmark-circle-outline" size={18} color={colors.white} />}
                    fullWidth
                  />
                </>
              )}
            </AppCard>
          </View>
        </View>
      )}

      <ConfirmationDialog
        visible={pendingAction !== null}
        title={dialogMeta.title}
        message={dialogMeta.message}
        confirmLabel={dialogMeta.confirmLabel}
        destructive={dialogMeta.destructive}
        loading={submitting}
        onConfirm={() => void handleConfirmDecision()}
        onCancel={() => {
          if (!submitting) setPendingAction(null);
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
  stackGap: {
    gap: spacing.md,
  },
  sectionCard: {
    gap: spacing.sm,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    padding: spacing.md,
    borderRadius: radii.md,
    marginTop: spacing.xs,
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
  errorBannerText: {
    ...typography.bodySmall,
    color: colors.error,
    flex: 1,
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
  totalLabel: {
    ...typography.h3,
    fontSize: 15,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  subList: {
    marginTop: spacing.xs,
    gap: spacing.xs,
  },
  subListTitle: {
    ...typography.label,
    color: colors.textSecondary,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkBody: {
    flex: 1,
    gap: 2,
  },
  checkText: {
    ...typography.bodySmall,
    color: colors.textPrimary,
    flex: 1,
  },
  mutedNote: {
    ...typography.caption,
    color: colors.textMuted,
  },
  bodyText: {
    ...typography.body,
    fontSize: 14,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  attachmentBody: {
    flex: 1,
    gap: 2,
  },
  remarkItem: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  remarkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  enhActions: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  templateWrap: {
    gap: spacing.xs,
  },
  templateChip: {
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  templateChipPressed: {
    opacity: 0.75,
  },
  templateChipText: {
    ...typography.caption,
    color: colors.primaryDark,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionCol: {
    flex: 1,
  },
  lockedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  lockedText: {
    ...typography.bodySmall,
    flex: 1,
  },
});
