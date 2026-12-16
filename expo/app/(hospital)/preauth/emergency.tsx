import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
import {
  AppCard,
  AppHeader,
  ConfirmationDialog,
  ErrorState,
  FormInput,
  LoadingState,
  MoneyText,
  PrimaryButton,
  ScreenContainer,
  SearchableDropdown,
  SearchInput,
  SecondaryButton,
  SectionHeader,
  StatusBadge,
  type SearchableDropdownOption,
} from '@/components';
import { colors, radii, spacing, typography } from '@/constants/theme';
import {
  generateIdempotencyKey,
  isDeviceOnline,
  saveEmergencyDraft,
} from '@/features/offline/offline-draft.service';
import { ApiError, normalizeApiError } from '@/services/api-client';
import { getMemberById, searchMembers } from '@/services/member.service';
import {
  checkEligibility,
  createPreAuthDraft,
  getCatalogLists,
  previewPreAuthCost,
  submitPreAuth,
  updatePreAuthDraft,
} from '@/services/preauth.service';
import { useAuthStore } from '@/store/auth.store';
import type {
  CostHead,
  CostPreviewResponse,
  DiagnosisOption,
  EligibilityResponse,
  EstimateLine,
  Member,
  OfflineEmergencyDraft,
  ProcedureOption,
  RoomType,
} from '@/types/api';
import { formatDateTimeIST, formatINR } from '@/utils/format';

const COST_HEADS: { value: CostHead; label: string }[] = [
  { value: 'ROOM_RENT', label: 'Room Rent' },
  { value: 'DOCTOR', label: 'Doctor Fees' },
  { value: 'SURGERY', label: 'Surgery / OT' },
  { value: 'MEDICINES', label: 'Medicines' },
  { value: 'CONSUMABLES', label: 'Consumables' },
  { value: 'DIAGNOSTICS', label: 'Diagnostics' },
  { value: 'OTHER', label: 'Other' },
];

interface FieldErrors {
  member?: string;
  diagnosisCode?: string;
  procedureCode?: string;
  admissionAt?: string;
  expectedDays?: string;
  estimateLines?: string;
}

export default function EmergencyPreAuthScreen() {
  const router = useRouter();
  const { memberId: paramMemberId } = useLocalSearchParams<{ memberId?: string }>();
  const user = useAuthStore((s) => s.user);

  const [isOnline, setIsOnline] = useState(true);
  const [initializingMember, setInitializingMember] = useState(Boolean(paramMemberId));
  const [memberLoadError, setMemberLoadError] = useState<string | null>(null);

  // Selected member & picker modal
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [memberOptions, setMemberOptions] = useState<Member[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);

  // Catalog lists
  const [diagnoses, setDiagnoses] = useState<DiagnosisOption[]>([]);
  const [procedures, setProcedures] = useState<ProcedureOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Form fields
  const [diagnosisCode, setDiagnosisCode] = useState('');
  const [procedureCode, setProcedureCode] = useState('');
  const [admissionAt, setAdmissionAt] = useState(() => new Date().toISOString());
  const [expectedDays, setExpectedDays] = useState('3');
  const [roomType, setRoomType] = useState<RoomType>('ICU');
  const [accident, setAccident] = useState(false);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [estimateLines, setEstimateLines] = useState<EstimateLine[]>([
    { head: 'ROOM_RENT', amount: '' },
    { head: 'DOCTOR', amount: '' },
    { head: 'SURGERY', amount: '' },
  ]);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Server responses
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [eligibilityResult, setEligibilityResult] = useState<EligibilityResponse | null>(null);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResult, setPreviewResult] = useState<CostPreviewResponse | null>(null);

  // Draft & submission state
  const [idempotencyKey] = useState(() => generateIdempotencyKey());
  const [serverDraftId, setServerDraftId] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitVisible, setConfirmSubmitVisible] = useState(false);
  const [savedOfflineDraft, setSavedOfflineDraft] = useState<OfflineEmergencyDraft | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOnline(Boolean(state.isConnected && state.isInternetReachable !== false));
    });
    return unsubscribe;
  }, []);

  const loadParamMember = useCallback(async () => {
    if (!paramMemberId) {
      setInitializingMember(false);
      return;
    }
    setInitializingMember(true);
    setMemberLoadError(null);
    try {
      const m = await getMemberById(paramMemberId);
      setSelectedMember(m);
    } catch (err) {
      setMemberLoadError(normalizeApiError(err).message);
    } finally {
      setInitializingMember(false);
    }
  }, [paramMemberId]);

  useEffect(() => {
    void loadParamMember();
  }, [loadParamMember]);

  const loadCatalogLists = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await getCatalogLists();
      setDiagnoses(res.diagnoses);
      setProcedures(res.procedures);
    } catch (err) {
      setCatalogError(normalizeApiError(err).message);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogLists();
  }, [loadCatalogLists]);

  const diagnosisDropdownOptions = useMemo<SearchableDropdownOption[]>(
    () =>
      diagnoses.map((d) => ({
        value: d.code,
        label: `${d.code} · ${d.name}`,
        badges: d.isSpecificDisease ? ['Specific Disease'] : undefined,
      })),
    [diagnoses],
  );

  const procedureDropdownOptions = useMemo<SearchableDropdownOption[]>(
    () =>
      procedures.map((p) => {
        const badges: string[] = [];
        if (p.isDayCare) badges.push('Day Care');
        if (p.subLimit) badges.push(`Sub-limit ${formatINR(p.subLimit)}`);
        return {
          value: p.code,
          label: `${p.code} · ${p.name}`,
          badges: badges.length > 0 ? badges : undefined,
        };
      }),
    [procedures],
  );

  const handleSelectDiagnosis = (code: string) => {
    setDiagnosisCode(code);
    setFieldErrors((prev) => ({ ...prev, diagnosisCode: undefined }));
    setEligibilityResult(null);
    setPreviewResult(null);
  };

  const handleSelectProcedure = (code: string) => {
    setProcedureCode(code);
    setFieldErrors((prev) => ({ ...prev, procedureCode: undefined }));
    setEligibilityResult(null);
    setPreviewResult(null);
  };

  const loadMemberOptions = useCallback(async (q: string) => {
    setSearchingMembers(true);
    try {
      const results = await searchMembers(q);
      setMemberOptions(results);
    } catch {
      setMemberOptions([]);
    } finally {
      setSearchingMembers(false);
    }
  }, []);

  useEffect(() => {
    if (pickerVisible) {
      void loadMemberOptions(memberSearch);
    }
  }, [pickerVisible, memberSearch, loadMemberOptions]);

  const parsedEstimateLines = (): EstimateLine[] =>
    estimateLines
      .filter((l) => l.amount.trim() !== '' && Number(l.amount) > 0)
      .map((l) => ({
        head: l.head,
        amount: Number(l.amount).toFixed(2),
        description: l.description?.trim() || undefined,
      }));

  const validateForm = (requireEstimate = true): boolean => {
    const errs: FieldErrors = {};
    if (!selectedMember) {
      errs.member = 'Please select an insured member.';
    }
    if (!diagnosisCode.trim()) {
      errs.diagnosisCode = 'Diagnosis code is required.';
    }
    if (!procedureCode.trim()) {
      errs.procedureCode = 'Procedure code is required.';
    }
    const admDate = new Date(admissionAt.trim());
    if (!admissionAt.trim() || Number.isNaN(admDate.getTime())) {
      errs.admissionAt = 'Enter a valid ISO admission date/time.';
    }
    const days = Number(expectedDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      errs.expectedDays = 'Expected stay must be a whole number (1–365 days).';
    }
    if (requireEstimate) {
      const validLines = parsedEstimateLines();
      if (validLines.length === 0) {
        errs.estimateLines = 'Enter at least one cost head amount greater than 0.';
      }
      for (const line of estimateLines) {
        if (line.amount.trim() !== '') {
          const val = Number(line.amount);
          if (!Number.isFinite(val) || val < 0) {
            errs.estimateLines = 'All estimate amounts must be valid non-negative numbers.';
            break;
          }
        }
      }
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setActionError(Object.values(errs).join(' '));
      return false;
    }
    return true;
  };

  const handleUpdateLineAmount = (head: CostHead, amount: string) => {
    setEstimateLines((prev) =>
      prev.map((l) => (l.head === head ? { ...l, amount } : l)),
    );
    setPreviewResult(null);
  };

  const handleAddCostHead = (head: CostHead) => {
    setEstimateLines((prev) => {
      if (prev.some((l) => l.head === head)) return prev;
      return [...prev, { head, amount: '' }];
    });
  };

  const handleRemoveCostHead = (head: CostHead) => {
    setEstimateLines((prev) => prev.filter((l) => l.head !== head));
    setPreviewResult(null);
  };

  const handleCheckEligibility = async () => {
    setActionError(null);
    setStatusBanner(null);
    if (!validateForm(false) || !selectedMember) return;

    setEligibilityLoading(true);
    try {
      const res = await checkEligibility({
        memberId: selectedMember.id,
        hospitalId: user?.hospitalId ?? undefined,
        diagnosisCode: diagnosisCode.trim(),
        procedureCode: procedureCode.trim(),
        kind: 'EMERGENCY',
        accident,
        admissionAt: admissionAt.trim(),
        expectedDays: Number(expectedDays),
      });
      setEligibilityResult(res);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setEligibilityLoading(false);
    }
  };

  const handlePreviewCost = async () => {
    setActionError(null);
    setStatusBanner(null);
    if (!validateForm() || !selectedMember) return;

    setPreviewLoading(true);
    try {
      const res = await previewPreAuthCost({
        memberId: selectedMember.id,
        hospitalId: user?.hospitalId ?? undefined,
        diagnosisCode: diagnosisCode.trim(),
        procedureCode: procedureCode.trim(),
        kind: 'EMERGENCY',
        accident,
        admissionAt: admissionAt.trim(),
        expectedDays: Number(expectedDays),
        roomType,
        estimateLines: parsedEstimateLines(),
      });
      setPreviewResult(res);
    } catch (err) {
      setActionError(normalizeApiError(err).message);
    } finally {
      setPreviewLoading(false);
    }
  };

  const saveAsOfflineX14Draft = async () => {
    if (!selectedMember) return;
    const saved = await saveEmergencyDraft({
      hospitalId: user?.hospitalId ?? 'hos_001',
      createdByUserId: user?.id ?? 'usr_desk_01',
      memberId: selectedMember.id,
      memberNo: selectedMember.memberNo,
      memberName: selectedMember.name,
      diagnosisCode: diagnosisCode.trim(),
      procedureCode: procedureCode.trim(),
      accident,
      admissionAt: admissionAt.trim(),
      expectedDays: Number(expectedDays),
      roomType,
      estimateLines: parsedEstimateLines(),
      clinicalNotes: clinicalNotes.trim() || undefined,
    });
    setSavedOfflineDraft(saved);
    setStatusBanner(
      `Saved offline X-14 emergency draft (${saved.localId}). Status: PENDING sync.`,
    );
  };

  const handleSaveDraft = async () => {
    setActionError(null);
    setStatusBanner(null);
    if (!validateForm() || !selectedMember) return;

    setSavingDraft(true);
    try {
      const online = await isDeviceOnline();
      if (!online) {
        await saveAsOfflineX14Draft();
        return;
      }

      if (serverDraftId) {
        await updatePreAuthDraft(serverDraftId, {
          diagnosisCode: diagnosisCode.trim(),
          procedureCode: procedureCode.trim(),
          kind: 'EMERGENCY',
          accident,
          admissionAt: admissionAt.trim(),
          expectedDays: Number(expectedDays),
          roomType,
          estimateLines: parsedEstimateLines(),
          clinicalNotes: clinicalNotes.trim() || undefined,
        });
        setStatusBanner('Pre-auth draft updated on server.');
      } else {
        const created = await createPreAuthDraft({
          memberId: selectedMember.id,
          diagnosisCode: diagnosisCode.trim(),
          procedureCode: procedureCode.trim(),
          kind: 'EMERGENCY',
          accident,
          admissionAt: admissionAt.trim(),
          expectedDays: Number(expectedDays),
          roomType,
          estimateLines: parsedEstimateLines(),
          clinicalNotes: clinicalNotes.trim() || undefined,
          idempotencyKey,
        });
        setServerDraftId(created.id);
        setStatusBanner(`Draft saved (${created.referenceNo}).`);
      }
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (err instanceof ApiError && err.isNetworkError) {
        await saveAsOfflineX14Draft();
      } else {
        setActionError(normalized.message);
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRequestSubmit = async () => {
    setActionError(null);
    setStatusBanner(null);
    if (!validateForm() || !selectedMember) return;

    const online = await isDeviceOnline();
    if (!online) {
      setSavingDraft(true);
      try {
        await saveAsOfflineX14Draft();
      } catch (err) {
        setActionError(normalizeApiError(err).message);
      } finally {
        setSavingDraft(false);
      }
      return;
    }

    setConfirmSubmitVisible(true);
  };

  const handleConfirmSubmit = async () => {
    if (!selectedMember) return;
    setSubmitting(true);
    setActionError(null);

    try {
      let draftId = serverDraftId;
      if (!draftId) {
        const created = await createPreAuthDraft({
          memberId: selectedMember.id,
          diagnosisCode: diagnosisCode.trim(),
          procedureCode: procedureCode.trim(),
          kind: 'EMERGENCY',
          accident,
          admissionAt: admissionAt.trim(),
          expectedDays: Number(expectedDays),
          roomType,
          estimateLines: parsedEstimateLines(),
          clinicalNotes: clinicalNotes.trim() || undefined,
          idempotencyKey,
        });
        draftId = created.id;
        setServerDraftId(created.id);
      }

      const submitted = await submitPreAuth(draftId, idempotencyKey);
      setConfirmSubmitVisible(false);
      router.replace(`/(hospital)/requests/${submitted.id}`);
    } catch (err) {
      setConfirmSubmitVisible(false);
      if (err instanceof ApiError && err.isNetworkError) {
        await saveAsOfflineX14Draft();
      } else {
        setActionError(normalizeApiError(err).message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <AppHeader
      title="Emergency Pre-Auth"
      subtitle={user?.hospitalName || undefined}
      isOffline={!isOnline}
      onNotificationPress={() => router.push('/notifications' as never)}
    />
  );

  if (initializingMember) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <LoadingState fullScreen message="Loading member details..." />
      </ScreenContainer>
    );
  }

  if (memberLoadError && !selectedMember) {
    return (
      <ScreenContainer scroll={false} header={header} padding={false}>
        <ErrorState message={memberLoadError} onRetry={() => void loadParamMember()} />
      </ScreenContainer>
    );
  }

  const unusedCostHeads = COST_HEADS.filter(
    (ch) => !estimateLines.some((l) => l.head === ch.value),
  );

  return (
    <ScreenContainer header={header} keyboardAvoiding>
      {!isOnline ? (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
          <Text style={styles.offlineBannerText}>
            Offline mode: drafts save locally and auto-sync when online.
          </Text>
        </View>
      ) : null}

      {savedOfflineDraft ? (
        <AppCard style={styles.offlineSavedCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.offlineSavedTitle}>X-14 Offline Draft Saved</Text>
            <StatusBadge status="OFFLINE_PENDING" size="sm" />
          </View>
          <Text style={styles.helperText}>
            Local ID: {savedOfflineDraft.localId}
          </Text>
          <Text style={styles.helperText}>
            Idempotency Key: {savedOfflineDraft.idempotencyKey}
          </Text>
          <Text style={styles.helperText}>
            Saved at: {formatDateTimeIST(savedOfflineDraft.createdAt)}
          </Text>
          <SecondaryButton
            title="View on Dashboard"
            onPress={() => router.push('/(hospital)/dashboard')}
            style={styles.smallBtn}
          />
        </AppCard>
      ) : null}

      {statusBanner && !savedOfflineDraft ? (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{statusBanner}</Text>
        </View>
      ) : null}

      {actionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      {/* Member & Hospital */}
      <SectionHeader title="Patient & Hospital" />
      <AppCard style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flexOne}>
            <Text style={styles.fieldLabel}>Hospital</Text>
            <Text style={styles.hospitalValue}>
              {user?.hospitalName ?? 'Assigned Network Hospital'}
            </Text>
          </View>
          <StatusBadge status="EMERGENCY" label="EMERGENCY" tone="error" size="sm" />
        </View>

        <View style={styles.divider} />

        <View style={styles.rowBetween}>
          <View style={styles.flexOne}>
            <Text style={styles.fieldLabel}>Insured Member *</Text>
            {selectedMember ? (
              <>
                <Text style={styles.memberName}>
                  {selectedMember.name} ({selectedMember.memberNo})
                </Text>
                <View style={styles.memberSubRow}>
                  <Text style={styles.helperText}>
                    Policy {selectedMember.policyNumber} • Available:{' '}
                  </Text>
                  <MoneyText
                    amount={selectedMember.cover.availableBalance}
                    variant="caption"
                    color={colors.success}
                  />
                </View>
              </>
            ) : (
              <Text style={styles.placeholderText}>No member selected</Text>
            )}
          </View>
          <SecondaryButton
            title={selectedMember ? 'Change' : 'Select'}
            onPress={() => setPickerVisible(true)}
            style={styles.smallBtn}
          />
        </View>
        {fieldErrors.member ? (
          <Text style={styles.fieldError}>{fieldErrors.member}</Text>
        ) : null}
      </AppCard>

      {/* Clinical & Stay Details */}
      <SectionHeader title="Clinical & Admission Details" />
      <AppCard style={styles.card}>
        {catalogError ? (
          <View style={styles.catalogErrorRow}>
            <Text style={styles.catalogErrorText}>
              Could not load diagnosis/procedure lists: {catalogError}
            </Text>
            <SecondaryButton
              title="Retry"
              onPress={() => void loadCatalogLists()}
              style={styles.smallBtn}
            />
          </View>
        ) : null}

        <SearchableDropdown
          label="Diagnosis Code (ICD)"
          required
          placeholder="Select diagnosis code"
          searchPlaceholder="Search by ICD code or diagnosis name"
          value={diagnosisCode}
          options={diagnosisDropdownOptions}
          onSelect={handleSelectDiagnosis}
          loading={catalogLoading}
          loadingText="Loading diagnosis codes..."
          emptyText="No matching diagnosis codes found."
          error={fieldErrors.diagnosisCode}
        />

        <SearchableDropdown
          label="Procedure Code"
          required
          placeholder="Select procedure code"
          searchPlaceholder="Search by procedure code or name"
          value={procedureCode}
          options={procedureDropdownOptions}
          onSelect={handleSelectProcedure}
          loading={catalogLoading}
          loadingText="Loading procedure codes..."
          emptyText="No matching procedure codes found."
          error={fieldErrors.procedureCode}
        />

        <FormInput
          label="Admission Date & Time (ISO 8601)"
          required
          value={admissionAt}
          onChangeText={setAdmissionAt}
          placeholder="Enter admission date and time (ISO 8601)"
          helperText={`IST: ${formatDateTimeIST(admissionAt)}`}
          error={fieldErrors.admissionAt}
        />

        <FormInput
          label="Expected Stay (Days)"
          required
          value={expectedDays}
          onChangeText={setExpectedDays}
          keyboardType="number-pad"
          placeholder="Enter expected stay in days"
          error={fieldErrors.expectedDays}
        />

        <View style={styles.toggleGroup}>
          <Text style={styles.fieldLabel}>Room Type *</Text>
          <View style={styles.chipRow}>
            {(['WARD', 'ICU'] as RoomType[]).map((rt) => {
              const active = roomType === rt;
              return (
                <Pressable
                  key={rt}
                  onPress={() => {
                    setRoomType(rt);
                    setPreviewResult(null);
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {rt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.toggleGroup}>
          <Text style={styles.fieldLabel}>Accident Case?</Text>
          <View style={styles.chipRow}>
            {[
              { label: 'No', value: false },
              { label: 'Yes (MLC / Accident)', value: true },
            ].map((opt) => {
              const active = accident === opt.value;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setAccident(opt.value)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <FormInput
          label="Emergency Classification / Clinical Notes"
          value={clinicalNotes}
          onChangeText={setClinicalNotes}
          placeholder="Brief triage or clinical justification"
          multiline
        />
      </AppCard>

      {/* Estimate by Cost Head */}
      <SectionHeader title="Estimate by Cost Head" />
      <AppCard style={styles.card}>
        {estimateLines.map((line) => {
          const meta = COST_HEADS.find((c) => c.value === line.head);
          return (
            <View key={line.head} style={styles.estimateRow}>
              <View style={styles.estimateInputWrap}>
                <FormInput
                  label={`${meta?.label ?? line.head} (₹)`}
                  value={line.amount}
                  onChangeText={(val) => handleUpdateLineAmount(line.head, val)}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
              </View>
              {estimateLines.length > 1 ? (
                <Pressable
                  onPress={() => handleRemoveCostHead(line.head)}
                  accessibilityLabel={`Remove ${meta?.label ?? line.head}`}
                  style={styles.removeHeadBtn}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.error} />
                </Pressable>
              ) : null}
            </View>
          );
        })}

        {unusedCostHeads.length > 0 ? (
          <View style={styles.addHeadWrap}>
            <Text style={styles.helperText}>Add cost head:</Text>
            <View style={styles.chipRow}>
              {unusedCostHeads.map((ch) => (
                <Pressable
                  key={ch.value}
                  onPress={() => handleAddCostHead(ch.value)}
                  style={styles.addChip}
                >
                  <Ionicons name="add" size={14} color={colors.primary} />
                  <Text style={styles.addChipText}>{ch.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {fieldErrors.estimateLines ? (
          <Text style={styles.fieldError}>{fieldErrors.estimateLines}</Text>
        ) : null}
      </AppCard>

      {/* Server Checks: Eligibility & Preview */}
      {isOnline ? (
        <View style={styles.checkActionsRow}>
          <SecondaryButton
            title="Check Eligibility"
            onPress={() => void handleCheckEligibility()}
            loading={eligibilityLoading}
            style={styles.flexOne}
          />
          <SecondaryButton
            title="Preview Cost"
            onPress={() => void handlePreviewCost()}
            loading={previewLoading}
            style={styles.flexOne}
          />
        </View>
      ) : null}

      {/* Eligibility Result */}
      {eligibilityResult ? (
        <AppCard style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Eligibility Check</Text>
            <StatusBadge
              status={eligibilityResult.eligible ? 'APPROVED' : 'REJECTED'}
              label={eligibilityResult.eligible ? 'Eligible' : 'Not Eligible'}
              tone={eligibilityResult.eligible ? 'success' : 'error'}
            />
          </View>

          {eligibilityResult.checks.some((c) => !c.passed) ? (
            <View style={styles.failedBox}>
              <Text style={styles.failedTitle}>Failed Eligibility Rules:</Text>
              {eligibilityResult.checks
                .filter((c) => !c.passed)
                .map((c, idx) => (
                  <View key={`${c.rule}_${idx}`} style={styles.checkItem}>
                    <Ionicons name="close-circle" size={16} color={colors.error} />
                    <View style={styles.flexOne}>
                      <Text style={styles.checkRule}>{c.rule}</Text>
                      {c.reason ? (
                        <Text style={styles.checkReason}>{c.reason}</Text>
                      ) : null}
                      {c.eligibleFrom ? (
                        <Text style={styles.checkReason}>
                          Eligible from: {formatDateTimeIST(c.eligibleFrom)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))}
            </View>
          ) : null}

          {eligibilityResult.checks
            .filter((c) => c.passed)
            .map((c, idx) => (
              <View key={`${c.rule}_pass_${idx}`} style={styles.checkItem}>
                <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                <Text style={styles.checkRulePass}>{c.rule}</Text>
              </View>
            ))}
        </AppCard>
      ) : null}

      {/* Indicative Cost Preview */}
      {previewResult ? (
        <AppCard style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <Ionicons name="information-circle-outline" size={18} color={colors.info} />
            <Text style={styles.previewBannerText}>
              Indicative Preview — does not create cover hold
            </Text>
          </View>

          <View style={styles.calcGrid}>
            <View style={styles.calcRow}>
              <Text style={styles.calcLabel}>Estimate Total (Server)</Text>
              <MoneyText amount={previewResult.calculation.estimateTotal} variant="label" />
            </View>
            {previewResult.calculation.nonPayablesDeducted ? (
              <View style={styles.calcRow}>
                <Text style={styles.calcLabel}>Non-Payables Deducted</Text>
                <MoneyText
                  amount={previewResult.calculation.nonPayablesDeducted}
                  variant="bodySmall"
                />
              </View>
            ) : null}
            {previewResult.calculation.roomCapApplied ? (
              <View style={styles.calcRow}>
                <Text style={styles.calcLabel}>Room Cap Applied</Text>
                <MoneyText
                  amount={previewResult.calculation.roomCapApplied}
                  variant="bodySmall"
                />
              </View>
            ) : null}
            {previewResult.calculation.coPayDeducted ? (
              <View style={styles.calcRow}>
                <Text style={styles.calcLabel}>Co-Pay Deducted</Text>
                <MoneyText
                  amount={previewResult.calculation.coPayDeducted}
                  variant="bodySmall"
                />
              </View>
            ) : null}
            <View style={styles.divider} />
            <View style={styles.calcRow}>
              <Text style={styles.calcTotalLabel}>Indicative Approved Amount</Text>
              <MoneyText
                amount={previewResult.calculation.approvedAmount}
                variant="h3"
                color={colors.primary}
              />
            </View>
            <View style={styles.calcRow}>
              <Text style={styles.calcLabel}>Cover Hold Created</Text>
              <MoneyText amount={previewResult.heldAmount} variant="caption" />
            </View>
          </View>
        </AppCard>
      ) : null}

      {/* Save / Submit Actions */}
      {statusBanner && !savedOfflineDraft ? (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{statusBanner}</Text>
        </View>
      ) : null}

      {actionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      <View style={styles.submitActions}>
        <SecondaryButton
          title={isOnline ? 'Save Draft' : 'Save Offline Draft (X-14)'}
          onPress={() => void handleSaveDraft()}
          loading={savingDraft}
          fullWidth
        />
        <PrimaryButton
          title={isOnline ? 'Submit Emergency Pre-Auth' : 'Save Offline for Sync'}
          onPress={() => void handleRequestSubmit()}
          loading={submitting}
          fullWidth
        />
      </View>

      {/* Member Picker Modal */}
      <Modal
        visible={pickerVisible}
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.modalContainer}>
          <AppHeader
            title="Select Member"
            showBack
            onBackPress={() => setPickerVisible(false)}
          />
          <View style={styles.modalBody}>
            <SearchInput
              value={memberSearch}
              onChangeText={setMemberSearch}
              placeholder="Search by policy no, member ID, name, or mobile"
              autoFocus
              style={styles.modalSearch}
            />
            {searchingMembers ? (
              <LoadingState message="Searching members..." />
            ) : (
              <ScrollView contentContainerStyle={styles.modalList}>
                {memberOptions.map((m) => (
                  <AppCard
                    key={m.id}
                    onPress={() => {
                      setSelectedMember(m);
                      setFieldErrors((prev) => ({ ...prev, member: undefined }));
                      setEligibilityResult(null);
                      setPreviewResult(null);
                      setPickerVisible(false);
                    }}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.flexOne}>
                        <Text style={styles.memberName}>{m.name}</Text>
                        <Text style={styles.helperText}>
                          {m.memberNo} • {m.policyNumber}
                        </Text>
                      </View>
                      <MoneyText
                        amount={m.cover.availableBalance}
                        variant="label"
                        color={colors.primary}
                      />
                    </View>
                  </AppCard>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={confirmSubmitVisible}
        title="Submit Emergency Pre-Auth"
        message="This places a cover hold on the policy and starts the 60-min emergency SLA timer. Continue?"
        confirmLabel="Submit Now"
        loading={submitting}
        onConfirm={() => void handleConfirmSubmit()}
        onCancel={() => setConfirmSubmitVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  offlineBannerText: {
    ...typography.bodySmall,
    color: colors.warning,
    flex: 1,
  },
  offlineSavedCard: {
    marginBottom: spacing.md,
    borderColor: colors.warning,
    gap: spacing.xs,
  },
  offlineSavedTitle: {
    ...typography.label,
    color: colors.textPrimary,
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
  card: {
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flexOne: {
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  hospitalValue: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  memberName: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  memberSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 2,
  },
  helperText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  placeholderText: {
    ...typography.bodySmall,
    color: colors.textMuted,
  },
  fieldError: {
    ...typography.caption,
    color: colors.error,
  },
  smallBtn: {
    minHeight: 38,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  toggleGroup: {
    gap: spacing.xs,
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
  estimateRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  estimateInputWrap: {
    flex: 1,
  },
  removeHeadBtn: {
    height: 48,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addHeadWrap: {
    gap: spacing.xs,
  },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  addChipText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  checkActionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  failedBox: {
    backgroundColor: colors.errorBg,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  failedTitle: {
    ...typography.label,
    color: colors.error,
  },
  checkItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkRule: {
    ...typography.label,
    color: colors.error,
  },
  checkReason: {
    ...typography.bodySmall,
    color: colors.textPrimary,
  },
  checkRulePass: {
    ...typography.bodySmall,
    color: colors.textPrimary,
  },
  previewCard: {
    marginBottom: spacing.lg,
    gap: spacing.md,
    borderColor: colors.info,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.infoBg,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  previewBannerText: {
    ...typography.label,
    color: colors.info,
    flex: 1,
  },
  calcGrid: {
    gap: spacing.sm,
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  calcLabel: {
    ...typography.bodySmall,
    color: colors.textSecondary,
  },
  calcTotalLabel: {
    ...typography.label,
    color: colors.textPrimary,
  },
  submitActions: {
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalBody: {
    flex: 1,
    padding: spacing.lg,
  },
  modalSearch: {
    marginBottom: spacing.md,
  },
  modalList: {
    gap: spacing.sm,
    paddingBottom: spacing.xl,
  },
  modalCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  catalogErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.warningBg,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  catalogErrorText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
  },
});
