import type {
  AttachmentCategory,
  AttachmentItem,
  CalculationBreakdown,
  CatalogListsResponse,
  CostHead,
  CostPreviewResponse,
  CoverSummary,
  DashboardSummary,
  DischargeType,
  EligibilityCheckItem,
  EligibilityResponse,
  Enhancement,
  EnhancementStatus,
  EstimateLine,
  Hospital,
  HospitalReportRow,
  Member,
  NotificationItem,
  NotificationType,
  Payment,
  PaymentMode,
  Policy,
  PolicyStatus,
  PolicyType,
  PreAuth,
  PreAuthKind,
  PreAuthRemark,
  PreAuthStatus,
  PreAuthSummary,
  RemarkVisibility,
  RoomType,
  Settlement,
  SettlementStatus,
  TimelineEvent,
  TimelineEventType,
  UserRole,
  WaitingPeriodItem,
} from '@/types/api';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawRecord = Record<string, any>;

export function unwrapResponse<T = RawRecord>(payload: unknown, key?: string): T {
  if (payload && typeof payload === 'object') {
    const obj = payload as RawRecord;
    if (key && obj[key] !== undefined) {
      return obj[key] as T;
    }
    if (obj.data !== undefined) {
      const inner = obj.data;
      if (key && inner && typeof inner === 'object' && (inner as RawRecord)[key] !== undefined) {
        return (inner as RawRecord)[key] as T;
      }
      return inner as T;
    }
  }
  return payload as T;
}

export function unwrapArray<T = RawRecord>(payload: unknown, key: string): T[] {
  const unwrapped = unwrapResponse<unknown>(payload, key);
  return Array.isArray(unwrapped) ? (unwrapped as T[]) : [];
}

function toStr(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

function toOptionalStr(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  return String(value);
}

function toMoney(value: unknown, fallback = '0.00'): string {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (Number.isFinite(num)) {
    return num.toFixed(2);
  }
  return String(value);
}

function toOptionalMoney(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  return toMoney(value);
}

function toBool(value: unknown): boolean {
  return Boolean(value);
}

function normalizeUserRole(role: unknown): UserRole {
  const normalized = toStr(role, 'MEMBER').trim().toUpperCase();
  switch (normalized) {
    case 'HOSPITAL_DESK':
    case 'MEDICAL_OFFICER':
    case 'CLAIMS_MANAGER':
    case 'MEMBER':
    case 'ADMIN':
      return normalized;
    default:
      return 'MEMBER';
  }
}

export function normalizePolicyStatus(status: unknown): PolicyStatus {
  const s = toStr(status, 'ACTIVE').trim().toUpperCase();
  if (s === 'LAPSED' || s === 'SUSPENDED' || s === 'EXPIRED' || s === 'ACTIVE') {
    return s;
  }
  return 'ACTIVE';
}

export function normalizePolicyType(type: unknown): PolicyType {
  return toStr(type, 'INDIVIDUAL').trim().toUpperCase() === 'FLOATER' ? 'FLOATER' : 'INDIVIDUAL';
}

export function normalizePreAuthKind(kind: unknown): PreAuthKind {
  return toStr(kind, 'PLANNED').trim().toUpperCase() === 'EMERGENCY' ? 'EMERGENCY' : 'PLANNED';
}

export function normalizeRoomType(roomType: unknown): RoomType {
  return toStr(roomType, 'WARD').trim().toUpperCase() === 'ICU' ? 'ICU' : 'WARD';
}

export function normalizePreAuthStatus(status: unknown): PreAuthStatus {
  const raw = toStr(status, 'DRAFT').trim().toLowerCase();
  if (raw === 'draft') return 'DRAFT';
  if (raw === 'submitted') return 'SUBMITTED';
  if (raw === 'under review' || raw === 'under_review') return 'UNDER_REVIEW';
  if (raw === 'query') return 'QUERY';
  if (raw === 'approved') return 'APPROVED';
  if (raw === 'rejected' || raw.startsWith('rejected')) return 'REJECTED';
  if (raw === 'admitted' || raw === 'enhancement pending' || raw === 'enhancement_pending') return 'ADMITTED';
  if (raw === 'discharged') return 'DISCHARGED';
  if (raw === 'settled' || raw === 'settlement prepared' || raw === 'settlement approved') return 'SETTLED';
  if (raw === 'paid') return 'PAID';

  const upper = raw.toUpperCase();
  if (
    upper === 'DRAFT' ||
    upper === 'SUBMITTED' ||
    upper === 'UNDER_REVIEW' ||
    upper === 'QUERY' ||
    upper === 'APPROVED' ||
    upper === 'REJECTED' ||
    upper === 'ADMITTED' ||
    upper === 'DISCHARGED' ||
    upper === 'SETTLED' ||
    upper === 'PAID'
  ) {
    return upper;
  }
  return 'DRAFT';
}

export function normalizeCostHead(head: unknown): CostHead {
  const raw = toStr(head, 'OTHER').trim().toLowerCase();
  if (raw === 'room rent' || raw === 'room_rent') return 'ROOM_RENT';
  if (raw === 'doctor') return 'DOCTOR';
  if (raw === 'ot' || raw === 'surgery') return 'SURGERY';
  if (raw === 'medicines') return 'MEDICINES';
  if (raw === 'consumables') return 'CONSUMABLES';
  if (raw === 'investigations' || raw === 'diagnostics') return 'DIAGNOSTICS';
  return 'OTHER';
}

export function toBackendCostHead(head: CostHead | string): string {
  switch (head) {
    case 'ROOM_RENT':
      return 'Room rent';
    case 'DOCTOR':
      return 'Doctor';
    case 'SURGERY':
    case 'OT':
      return 'OT';
    case 'DIAGNOSTICS':
    case 'INVESTIGATIONS':
      return 'Investigations';
    case 'MEDICINES':
      return 'Medicines';
    case 'CONSUMABLES':
      return 'Consumables';
    case 'OTHER':
    default:
      return 'Non-payable';
  }
}

export function toBackendEstimateLines(lines: EstimateLine[]): Array<{
  head: string;
  amount: number;
  description?: string;
}> {
  return (lines ?? []).map((line) => ({
    head: toBackendCostHead(line.head),
    amount: Number(line.amount),
    ...(line.description ? { description: line.description } : {}),
  }));
}

export function mapHospital(raw: RawRecord): Hospital {
  return {
    id: toStr(raw.id),
    code: toStr(raw.code),
    name: toStr(raw.name),
    city: toStr(raw.city),
    tier: toStr(raw.tier, 'TIER_1'),
    discountPercent: toMoney(raw.discountPercent ?? raw.discount_pct),
    taxPercent: toMoney(raw.taxPercent ?? raw.tax_pct),
    contractStart: toStr(raw.contractStart ?? raw.contract_start),
    contractEnd: toStr(raw.contractEnd ?? raw.contract_end),
    suspended: toBool(raw.suspended),
  };
}

export function mapCoverSummary(raw: RawRecord = {}, policy?: RawRecord): CoverSummary {
  const sumInsured = toMoney(raw.sumInsured ?? raw.sum_insured);
  const amountUsed = toMoney(raw.amountUsed ?? raw.amount_used);
  const amountHeld = toMoney(raw.amountHeld ?? raw.held_amount);
  const availableBalance = toMoney(raw.availableBalance ?? raw.available);
  return {
    sumInsured,
    amountUsed,
    amountHeld,
    availableBalance,
    coPayPercent: toOptionalMoney(raw.coPayPercent ?? policy?.co_pay_pct ?? policy?.coPayPercent),
    roomRentLimitPerDay: toOptionalMoney(raw.roomRentLimitPerDay ?? raw.ward_room_limit),
    icuLimitPerDay: toOptionalMoney(raw.icuLimitPerDay ?? raw.icu_room_limit),
  };
}

export function mapPolicy(raw?: RawRecord | null): Policy | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    id: toStr(raw.id),
    policyNumber: toStr(raw.policyNumber ?? raw.policy_no),
    policyType: normalizePolicyType(raw.policyType ?? raw.type),
    status: normalizePolicyStatus(raw.status),
    sumInsured: toMoney(raw.sumInsured ?? raw.sum_insured),
    roomRentCapPercent: toMoney(raw.roomRentCapPercent ?? raw.room_rent_pct),
    icuCapPercent: toMoney(raw.icuCapPercent ?? raw.icu_rent_pct),
    coPayPercent: toMoney(raw.coPayPercent ?? raw.co_pay_pct),
    policyStartDate: toStr(raw.policyStartDate ?? raw.start_date),
    policyEndDate: toStr(raw.policyEndDate ?? raw.end_date),
    continuityDate: toStr(raw.continuityDate ?? raw.continuity_date),
    premiumPaid: raw.premiumPaid !== undefined ? Boolean(raw.premiumPaid) : Boolean(raw.premium_paid ?? true),
  };
}

export function mapWaitingPeriods(raw: unknown): WaitingPeriodItem[] | undefined {
  if (Array.isArray(raw)) {
    return raw.map((item: RawRecord) => ({
      code: toStr(item.code ?? item.rule),
      label: toStr(item.label),
      satisfied: Boolean(item.satisfied ?? item.completed ?? item.passed),
      eligibleFrom: toStr(item.eligibleFrom ?? item.ends_on),
      description: toOptionalStr(item.description),
    }));
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as RawRecord;
    const items: WaitingPeriodItem[] = [];
    if (obj.initial_wait && typeof obj.initial_wait === 'object') {
      const iw = obj.initial_wait as RawRecord;
      items.push({
        code: 'INITIAL_WAIT',
        label: 'Initial Waiting Period',
        satisfied: Boolean(iw.completed),
        eligibleFrom: toStr(iw.ends_on),
        description: `${iw.days_elapsed ?? 0} of ${iw.required_days ?? 30} days elapsed`,
      });
    }
    if (obj.specific_wait && typeof obj.specific_wait === 'object') {
      const sw = obj.specific_wait as RawRecord;
      items.push({
        code: 'SPECIFIC_WAIT',
        label: 'Specific Disease Waiting Period',
        satisfied: Boolean(sw.completed),
        eligibleFrom: toStr(sw.ends_on),
        description: `${sw.months_elapsed ?? 0} of ${sw.required_months ?? 24} months elapsed`,
      });
    }
    return items.length > 0 ? items : undefined;
  }
  return undefined;
}

export function mapMemberContext(raw: RawRecord): Member {
  // Supports both flat camelCase Member (unit tests) and backend coverContext { member, policy, cover, waiting_periods, last_5_preauths }
  const isNestedContext = raw.member && typeof raw.member === 'object';
  const m = (isNestedContext ? raw.member : raw) as RawRecord;
  const p = (raw.policy && typeof raw.policy === 'object' ? raw.policy : undefined) as RawRecord | undefined;
  const c = (raw.cover && typeof raw.cover === 'object' ? raw.cover : {}) as RawRecord;

  const declaredRaw = m.declaredPed ?? m.declared_diseases;
  let declaredPed: string[] | undefined;
  if (Array.isArray(declaredRaw)) {
    declaredPed = declaredRaw.map((d) => toStr(d));
  } else if (typeof declaredRaw === 'string' && declaredRaw.trim()) {
    declaredPed = declaredRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const lastPreauthsRaw = raw.lastPreauths ?? raw.last_5_preauths;
  const lastPreauths = Array.isArray(lastPreauthsRaw)
    ? lastPreauthsRaw.map((pa) => mapPreAuthSummary(pa as RawRecord))
    : undefined;

  return {
    id: toStr(m.id),
    memberNo: toStr(m.memberNo ?? m.member_no),
    name: toStr(m.name),
    dateOfBirth: toOptionalStr(m.dateOfBirth ?? m.date_of_birth),
    gender: toOptionalStr(m.gender),
    mobile: toOptionalStr(m.mobile),
    relation: toOptionalStr(m.relation),
    policyNumber: toStr(m.policyNumber ?? p?.policy_no ?? p?.policyNumber),
    policyStatus: normalizePolicyStatus(m.policyStatus ?? p?.status),
    policy: mapPolicy(p),
    cover: mapCoverSummary(c, p),
    declaredPed,
    waitingPeriods: mapWaitingPeriods(raw.waitingPeriods ?? raw.waiting_periods),
    lastPreauths,
  };
}

export function mapEstimateLines(raw: unknown): EstimateLine[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((line: RawRecord) => ({
    head: normalizeCostHead(line.head),
    amount: toMoney(line.amount),
    description: toOptionalStr(line.description),
  }));
}

export function mapCalculation(raw?: RawRecord | null): CalculationBreakdown | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const estimateTotal = toMoney(raw.estimateTotal ?? raw.rawTotal ?? raw.estimate_total);
  const afterNonPayables = toMoney(raw.afterNonPayables ?? raw.discountedTotal ?? estimateTotal);
  const afterRoomCap = toMoney(raw.afterRoomCap ?? raw.admissibleBeforeCap ?? afterNonPayables);
  const afterProcedureLimit = toMoney(raw.afterProcedureLimit ?? raw.admissibleBeforeCap ?? afterRoomCap);
  const afterCoPay = toMoney(raw.afterCoPay ?? raw.finalApproved ?? afterProcedureLimit);
  const approvedAmount = toMoney(
    raw.approvedAmount ?? raw.finalApproved ?? raw.admissibleAmount ?? raw.approved_amount,
  );

  return {
    estimateTotal,
    nonPayablesDeducted: toOptionalMoney(raw.nonPayablesDeducted),
    afterNonPayables,
    roomCapApplied: toOptionalMoney(raw.roomCapApplied),
    afterRoomCap,
    procedureSubLimit: toOptionalMoney(raw.procedureSubLimit),
    afterProcedureLimit,
    coPayDeducted: toOptionalMoney(raw.coPayDeducted ?? raw.coPayAmount),
    afterCoPay,
    availableCoverCap: toOptionalMoney(raw.availableCoverCap),
    approvedAmount,
  };
}

export function mapEligibility(raw: RawRecord): EligibilityResponse {
  const rawChecks = Array.isArray(raw.checks)
    ? raw.checks
    : Array.isArray(raw.failures) && raw.failures.length > 0
      ? raw.failures
      : Array.isArray(raw.waiting_period_timeline)
        ? raw.waiting_period_timeline
        : [];

  const checks: EligibilityCheckItem[] = rawChecks.map((item: RawRecord) => ({
    rule: toStr(item.rule ?? item.code ?? item.label),
    passed: item.passed !== undefined ? Boolean(item.passed) : false,
    eligibleFrom: toOptionalStr(item.eligibleFrom ?? item.eligible_from ?? item.ends_on),
    reason: toOptionalStr(item.reason ?? item.message),
  }));

  return {
    eligible: Boolean(raw.eligible),
    checks,
  };
}

export function mapCostPreview(raw: RawRecord): CostPreviewResponse {
  const calcRaw = (raw.calculation ?? raw.breakdown ?? {}) as RawRecord;
  const coverBefore = (raw.cover_before ?? {}) as RawRecord;
  return {
    indicative: raw.indicative !== undefined ? Boolean(raw.indicative) : true,
    balanceChanged: raw.balanceChanged !== undefined ? Boolean(raw.balanceChanged) : !Boolean(raw.holds_money ?? false),
    heldAmount: toMoney(raw.heldAmount ?? coverBefore.held_amount),
    calculation: mapCalculation(calcRaw)!,
  };
}

export function mapRemark(raw: RawRecord, preauthIdFallback?: string): PreAuthRemark {
  const visRaw = toStr(raw.visibility, 'visible_to_hospital').toLowerCase();
  const visibility: RemarkVisibility = visRaw === 'internal' ? 'INTERNAL' : 'VISIBLE_TO_HOSPITAL';
  return {
    id: toStr(raw.id),
    preauthId: toStr(raw.preauthId ?? raw.preauth_id ?? preauthIdFallback),
    authorId: toStr(raw.authorId ?? raw.user_id),
    authorName: toStr(raw.authorName ?? raw.user_name ?? 'System'),
    authorRole: normalizeUserRole(raw.authorRole ?? raw.user_role),
    visibility,
    body: toStr(raw.body),
    createdAt: toStr(raw.createdAt ?? raw.created_at),
  };
}

export function mapAttachment(raw: RawRecord, preauthIdFallback?: string): AttachmentItem {
  const stageRaw = toStr(raw.category ?? raw.stage, 'OTHER').toUpperCase();
  let category: AttachmentCategory = 'OTHER';
  if (
    stageRaw === 'CLINICAL_NOTE' ||
    stageRaw === 'DIAGNOSTIC_REPORT' ||
    stageRaw === 'ID_CARD' ||
    stageRaw === 'DISCHARGE_SUMMARY' ||
    stageRaw === 'FINAL_BILL'
  ) {
    category = stageRaw;
  } else if (stageRaw === 'DISCHARGE') {
    category = 'DISCHARGE_SUMMARY';
  } else if (stageRaw === 'PREAUTH' || stageRaw === 'QUERY_REPLY' || stageRaw === 'ENHANCEMENT') {
    category = 'CLINICAL_NOTE';
  }

  return {
    id: toStr(raw.id),
    preauthId: toStr(raw.preauthId ?? raw.preauth_id ?? preauthIdFallback),
    fileName: toStr(raw.fileName ?? raw.original_name),
    mimeType: toStr(raw.mimeType ?? raw.mime_type, 'application/octet-stream'),
    sizeBytes: Number(raw.sizeBytes ?? raw.size_bytes ?? 0),
    category,
    uploadedBy: toStr(raw.uploadedBy ?? raw.uploaded_by_name ?? 'User'),
    uploadedAt: toStr(raw.uploadedAt ?? raw.created_at),
    url: toOptionalStr(raw.url),
  };
}

export function mapEnhancement(raw: RawRecord, preauthIdFallback?: string): Enhancement {
  const statusRaw = toStr(raw.status ?? raw.stage, 'PENDING').toUpperCase();
  let status: EnhancementStatus = 'PENDING';
  if (statusRaw === 'APPROVED' || statusRaw === 'ENHANCEMENT_APPROVED') status = 'APPROVED';
  else if (statusRaw === 'REJECTED' || statusRaw === 'ENHANCEMENT_REJECTED') status = 'REJECTED';

  return {
    id: toStr(raw.id ?? raw.version_no ?? '1'),
    preauthId: toStr(raw.preauthId ?? raw.preauth_id ?? preauthIdFallback),
    version: Number(raw.version ?? raw.version_no ?? raw.versionNo ?? 1),
    reason: toStr(raw.reason ?? raw.enhancement_reason),
    estimateLines: mapEstimateLines(raw.estimateLines ?? raw.lines),
    previousTotal: toMoney(raw.previousTotal ?? raw.previous_total),
    requestedTotal: toMoney(raw.requestedTotal ?? raw.estimateTotal ?? raw.total_amount ?? raw.estimate_total),
    approvedAmount: toOptionalMoney(raw.approvedAmount ?? raw.approved_amount ?? raw.calculated_amount),
    flaggedForManualReview: Boolean(raw.flaggedForManualReview ?? raw.flaggedOver150Pct ?? raw.flagged),
    status,
    decisionRemark: toOptionalStr(raw.decisionRemark ?? raw.decision_remark),
    decidedBy: toOptionalStr(raw.decidedBy ?? raw.decided_by_name),
    decidedAt: toOptionalStr(raw.decidedAt ?? raw.decided_at),
    createdAt: toStr(raw.createdAt ?? raw.created_at),
  };
}

export function mapTimelineEvent(raw: RawRecord, preauthIdFallback?: string): TimelineEvent {
  const visRaw = toStr(raw.visibility, 'ALL').toLowerCase();
  const visibility: RemarkVisibility | 'ALL' =
    visRaw === 'internal'
      ? 'INTERNAL'
      : visRaw === 'visible_to_hospital'
        ? 'VISIBLE_TO_HOSPITAL'
        : 'ALL';

  const typeRaw = toStr(raw.type ?? raw.kind, 'CREATED').toUpperCase() as TimelineEventType;
  return {
    id: toStr(raw.id ?? `${raw.at ?? ''}-${raw.title ?? ''}`),
    preauthId: toStr(raw.preauthId ?? raw.preauth_id ?? preauthIdFallback),
    type: typeRaw,
    title: toStr(raw.title),
    description: toOptionalStr(raw.description ?? raw.detail),
    actorName: toStr(raw.actorName ?? raw.actor ?? 'System'),
    actorRole: normalizeUserRole(raw.actorRole ?? raw.actor_role),
    visibility,
    createdAt: toStr(raw.createdAt ?? raw.at ?? raw.created_at),
  };
}

export function mapPreAuthSummary(raw: RawRecord): PreAuthSummary {
  return {
    id: toStr(raw.id ?? raw.preauth_id),
    referenceNo: toStr(raw.referenceNo ?? raw.preauth_no),
    memberId: toStr(raw.memberId ?? raw.member_id),
    memberName: toStr(raw.memberName ?? raw.member_name),
    memberNo: toStr(raw.memberNo ?? raw.member_no),
    hospitalId: toStr(raw.hospitalId ?? raw.hospital_id),
    hospitalName: toStr(raw.hospitalName ?? raw.hospital_name),
    diagnosisCode: toStr(raw.diagnosisCode ?? raw.diagnosis_code),
    diagnosisName: toOptionalStr(raw.diagnosisName ?? raw.diagnosis_name),
    procedureCode: toStr(raw.procedureCode ?? raw.procedure_code),
    procedureName: toOptionalStr(raw.procedureName ?? raw.procedure_name),
    kind: normalizePreAuthKind(raw.kind),
    accident: Boolean(raw.accident),
    status: normalizePreAuthStatus(raw.status),
    roomType: normalizeRoomType(raw.roomType ?? raw.room_type),
    requestedAmount: toMoney(raw.requestedAmount ?? raw.latest_estimate_total ?? raw.estimate_total ?? raw.held_amount),
    approvedAmount: toOptionalMoney(raw.approvedAmount ?? raw.approved_amount ?? raw.latest_calculated_amount ?? raw.held_amount),
    submittedAt: toOptionalStr(raw.submittedAt ?? raw.submitted_at),
    slaDeadline: toOptionalStr(raw.slaDeadline ?? raw.due_at),
    createdAt: toStr(raw.createdAt ?? raw.created_at),
    updatedAt: toStr(raw.updatedAt ?? raw.updated_at ?? raw.created_at),
  };
}

export function mapPreAuthDetail(rawPayload: RawRecord): PreAuth {
  // Backend GET /preauths/:id returns { preauth, versions, remarks, attachments, timeline, discharge, settlement, overlapping_alerts, ... }
  // While POST /preauths/:id/approve or unit tests may return flat or { data } objects.
  const pa = (rawPayload.preauth && typeof rawPayload.preauth === 'object' ? rawPayload.preauth : rawPayload) as RawRecord;
  const id = toStr(pa.id ?? pa.preauth_id);
  const summary = mapPreAuthSummary(pa);

  const versions = Array.isArray(rawPayload.versions) ? rawPayload.versions : [];
  const latestVersion = versions.length > 0 ? (versions[versions.length - 1] as RawRecord) : undefined;
  const rawLines = pa.estimateLines ?? latestVersion?.lines ?? pa.draft_lines ?? [];

  const dischargeObj = (rawPayload.discharge && typeof rawPayload.discharge === 'object'
    ? rawPayload.discharge
    : undefined) as RawRecord | undefined;

  const dischargeTypeRaw = toStr(pa.dischargeType ?? dischargeObj?.discharge_type).toUpperCase();
  const dischargeType: DischargeType | undefined =
    dischargeTypeRaw === 'NORMAL' ||
    dischargeTypeRaw === 'DAMA' ||
    dischargeTypeRaw === 'EXPIRED' ||
    dischargeTypeRaw === 'TRANSFERRED'
      ? (dischargeTypeRaw as DischargeType)
      : dischargeTypeRaw === 'DEATH'
        ? 'EXPIRED'
        : dischargeTypeRaw === 'TRANSFER'
          ? 'TRANSFERRED'
          : dischargeTypeRaw === 'LAMA'
            ? 'DAMA'
            : undefined;

  const overlappingAlerts = Array.isArray(rawPayload.overlapping_alerts)
    ? rawPayload.overlapping_alerts
    : undefined;

  const enhancementVersions = versions.filter((v: RawRecord) => Number(v.version_no ?? 1) > 1);

  const requestedAmount =
    Number(summary.requestedAmount) > 0
      ? summary.requestedAmount
      : toMoney(latestVersion?.estimate_total ?? pa.held_amount);
  const approvedAmount =
    summary.approvedAmount !== undefined && Number(summary.approvedAmount) > 0
      ? summary.approvedAmount
      : toOptionalMoney(latestVersion?.approved_amount) ?? summary.approvedAmount;

  return {
    ...summary,
    requestedAmount,
    approvedAmount,
    admissionAt: toStr(pa.admissionAt ?? pa.admission_at),
    expectedDays: Number(pa.expectedDays ?? pa.expected_days ?? 1),
    actualDays: pa.actualDays !== undefined
      ? Number(pa.actualDays)
      : dischargeObj?.actual_days !== undefined
        ? Number(dischargeObj.actual_days)
        : undefined,
    dischargedAt: toOptionalStr(pa.dischargedAt ?? dischargeObj?.discharged_at),
    dischargeType,
    stayOverrunWarning: Boolean(pa.stayOverrunWarning ?? dischargeObj?.stay_warning),
    overlappingAlert: Boolean(pa.overlappingAlert ?? (overlappingAlerts && overlappingAlerts.length > 0)),
    overlappingPreauthIds: Array.isArray(pa.overlappingPreauthIds)
      ? pa.overlappingPreauthIds.map((x: unknown) => toStr(x))
      : overlappingAlerts?.map((a: RawRecord) => toStr(a.id)),
    estimateLines: mapEstimateLines(rawLines),
    calculation: mapCalculation(
      (rawPayload.calculation ?? pa.calculation ?? latestVersion) as RawRecord | undefined,
    ),
    eligibility: pa.eligibility ? mapEligibility(pa.eligibility as RawRecord) : undefined,
    enhancements: Array.isArray(pa.enhancements)
      ? pa.enhancements.map((e: RawRecord) => mapEnhancement(e, id))
      : enhancementVersions.length > 0
        ? enhancementVersions.map((v: RawRecord) => mapEnhancement(v, id))
        : undefined,
    remarks: Array.isArray(rawPayload.remarks)
      ? rawPayload.remarks.map((r: RawRecord) => mapRemark(r, id))
      : Array.isArray(pa.remarks)
        ? pa.remarks.map((r: RawRecord) => mapRemark(r, id))
        : undefined,
    attachments: Array.isArray(rawPayload.attachments)
      ? rawPayload.attachments.map((a: RawRecord) => mapAttachment(a, id))
      : Array.isArray(pa.attachments)
        ? pa.attachments.map((a: RawRecord) => mapAttachment(a, id))
        : undefined,
    timeline: Array.isArray(rawPayload.timeline)
      ? rawPayload.timeline.map((t: RawRecord) => mapTimelineEvent(t, id))
      : Array.isArray(pa.timeline)
        ? pa.timeline.map((t: RawRecord) => mapTimelineEvent(t, id))
        : undefined,
    settlementId: toOptionalStr(pa.settlementId ?? (rawPayload.settlement as RawRecord | undefined)?.id),
    idempotencyKey: toOptionalStr(pa.idempotencyKey ?? pa.idempotency_key),
  };
}

export function normalizePaymentMode(mode: unknown): PaymentMode {
  const m = toStr(mode, 'NEFT').trim().toUpperCase();
  if (m === 'NEFT' || m === 'RTGS' || m === 'CHEQUE' || m === 'UPI' || m === 'BANK_TRANSFER') {
    return m;
  }
  if (m === 'IMPS') return 'BANK_TRANSFER';
  return 'NEFT';
}

export function toBackendPaymentMode(mode: PaymentMode): 'NEFT' | 'RTGS' | 'IMPS' | 'Cheque' | 'UPI' {
  switch (mode) {
    case 'CHEQUE':
      return 'Cheque';
    case 'BANK_TRANSFER':
      return 'IMPS';
    case 'NEFT':
    case 'RTGS':
    case 'UPI':
    default:
      return mode;
  }
}

export function mapPayment(raw: RawRecord, settlementIdFallback?: string): Payment {
  return {
    id: toStr(raw.id),
    settlementId: toStr(raw.settlementId ?? raw.settlement_id ?? settlementIdFallback),
    mode: normalizePaymentMode(raw.mode),
    referenceNo: toStr(raw.referenceNo ?? raw.reference_no),
    amount: toMoney(raw.amount),
    paidOn: toStr(raw.paidOn ?? raw.paid_on),
    isReversal: raw.isReversal !== undefined ? Boolean(raw.isReversal) : toStr(raw.kind) === 'reversal',
    reversalReason: toOptionalStr(raw.reversalReason ?? raw.reversal_reason ?? raw.reason),
    reversedPaymentId: toOptionalStr(raw.reversedPaymentId ?? raw.reverses_id),
    createdAt: toStr(raw.createdAt ?? raw.created_at),
  };
}

export function normalizeSettlementStatus(status: unknown): SettlementStatus {
  const s = toStr(status, 'PENDING_APPROVAL').trim().toUpperCase();
  if (s === 'AWAITING_SECOND_APPROVAL') return 'AWAITING_SECOND_APPROVAL';
  if (s === 'APPROVED') return 'APPROVED';
  if (s === 'PAID') return 'PAID';
  if (s === 'PENDING_APPROVAL' || s === 'PREPARED' || s === 'AWAITING_APPROVAL') return 'PENDING_APPROVAL';
  return 'PENDING_APPROVAL';
}

export function mapSettlement(raw: RawRecord, preauthCtx?: RawRecord, paymentsRaw?: unknown[]): Settlement {
  const s = (raw.settlement && typeof raw.settlement === 'object' ? raw.settlement : raw) as RawRecord;
  const id = toStr(s.id ?? s.preauth_id ?? preauthCtx?.id);
  const insurerPaysBeforeTax = toMoney(s.insurerPaysBeforeTax ?? s.insurer_pays ?? s.insurerPays);
  const netPayable = toMoney(s.netPayableToHospital ?? s.net_payment ?? s.netPayment ?? insurerPaysBeforeTax);
  const paymentsList = Array.isArray(paymentsRaw)
    ? paymentsRaw.map((p) => mapPayment(p as RawRecord, id))
    : Array.isArray(s.payments)
      ? s.payments.map((p: RawRecord) => mapPayment(p, id))
      : undefined;

  return {
    id,
    preauthId: toStr(s.preauthId ?? s.preauth_id ?? preauthCtx?.id),
    preauthReferenceNo: toStr(s.preauthReferenceNo ?? s.preauthNo ?? s.preauth_no ?? preauthCtx?.preauth_no),
    memberId: toStr(s.memberId ?? s.member_id ?? preauthCtx?.member_id),
    memberName: toStr(s.memberName ?? s.member_name ?? preauthCtx?.member_name),
    memberNo: toStr(s.memberNo ?? s.member_no ?? preauthCtx?.member_no),
    hospitalId: toStr(s.hospitalId ?? s.hospital_id ?? preauthCtx?.hospital_id),
    hospitalName: toStr(s.hospitalName ?? s.hospital_name ?? preauthCtx?.hospital_name),
    status: normalizeSettlementStatus(s.status ?? s.settlement_status),
    billedAmount: toMoney(s.billedAmount ?? s.finalBillTotal ?? s.billed_total),
    hospitalDiscountAmount: toMoney(s.hospitalDiscountAmount ?? s.discountApplied ?? s.discount_amount),
    admissibleAmount: toMoney(s.admissibleAmount ?? s.admissible_amount ?? insurerPaysBeforeTax),
    lastApprovedAmount: toMoney(s.lastApprovedAmount ?? s.approvedCap ?? s.approved_cap ?? insurerPaysBeforeTax),
    insurerPaysBeforeTax,
    taxDeducted: toMoney(s.taxDeducted ?? s.tax_deducted),
    netPayableToHospital: netPayable,
    patientPays: toMoney(s.patientPays ?? s.patientShare ?? s.patient_pays),
    unusedHoldReleased: toMoney(s.unusedHoldReleased ?? s.releasedHoldAmount ?? s.hold_released),
    requiresSecondApprover: Boolean(s.requiresSecondApprover ?? s.requires_second_approver ?? Number(insurerPaysBeforeTax) > 100000),
    preparedById: toStr(s.preparedById ?? s.prepared_by),
    preparedByName: toStr(s.preparedByName ?? s.prepared_by_name),
    preparedAt: toStr(s.preparedAt ?? s.prepared_at ?? s.created_at),
    firstApprovedById: toOptionalStr(s.firstApprovedById ?? s.approved_by),
    firstApprovedByName: toOptionalStr(s.firstApprovedByName ?? s.approved_by_name),
    firstApprovedAt: toOptionalStr(s.firstApprovedAt ?? s.approved_at),
    secondApprovedById: toOptionalStr(s.secondApprovedById ?? s.second_approved_by),
    secondApprovedByName: toOptionalStr(s.secondApprovedByName ?? s.second_approved_by_name),
    secondApprovedAt: toOptionalStr(s.secondApprovedAt ?? s.second_approved_at),
    payments: paymentsList,
  };
}

export function mapNotification(raw: RawRecord): NotificationItem {
  const typeRaw = toStr(raw.type, 'PREAUTH_SUBMITTED').toUpperCase() as NotificationType;
  return {
    id: toStr(raw.id),
    type: typeRaw,
    title: toStr(raw.title ?? typeRaw.replace(/_/g, ' ')),
    message: toStr(raw.message),
    entityType: (toStr(raw.entityType, 'PREAUTH').toUpperCase() as 'PREAUTH' | 'SETTLEMENT' | 'PAYMENT'),
    entityId: toStr(raw.entityId ?? raw.preauth_id),
    read: raw.read !== undefined ? Boolean(raw.read) : Boolean(raw.read_at),
    createdAt: toStr(raw.createdAt ?? raw.created_at),
  };
}

export function mapDashboardSummary(raw: RawRecord, role: DashboardSummary['role']): DashboardSummary {
  const m = (raw.metrics && typeof raw.metrics === 'object' ? raw.metrics : raw) as RawRecord;
  const pending = Array.isArray(raw.pending_oldest_first) ? raw.pending_oldest_first : [];
  const emergencyCount =
    m.emergencyCount !== undefined
      ? Number(m.emergencyCount)
      : pending.filter((p: RawRecord) => toStr(p.kind).toLowerCase() === 'emergency').length;
  const slaBreachCount =
    m.slaBreachCount !== undefined
      ? Number(m.slaBreachCount)
      : pending.filter((p: RawRecord) => Boolean(p.sla_breached)).length;

  return {
    role: (m.role as DashboardSummary['role']) ?? role,
    totalPreauths: Number(m.totalPreauths ?? m.preauths_received ?? 0),
    pendingCount: Number(m.pendingCount ?? pending.length),
    emergencyCount,
    slaBreachCount,
    approvedAmountTotal: toMoney(m.approvedAmountTotal ?? m.amount_approved),
    settledAmountTotal: toMoney(m.settledAmountTotal ?? m.amount_settled),
    approvalRatePercent: toMoney(m.approvalRatePercent ?? m.approval_rate_pct),
    averageDecisionMinutes: Number(m.averageDecisionMinutes ?? m.avg_decision_minutes ?? 0),
  };
}

export function mapHospitalReportRow(raw: RawRecord): HospitalReportRow {
  return {
    hospitalId: toStr(raw.hospitalId ?? raw.hospital_id ?? raw.id),
    hospitalCode: toStr(raw.hospitalCode ?? raw.hospital_code ?? raw.code),
    hospitalName: toStr(raw.hospitalName ?? raw.hospital_name ?? raw.name),
    city: toStr(raw.city),
    preauthCount: Number(raw.preauthCount ?? raw.preauth_count ?? raw.total_preauths ?? 0),
    approvedCount: Number(raw.approvedCount ?? raw.approved_count ?? 0),
    approvedAmount: toMoney(raw.approvedAmount ?? raw.approved_amount ?? raw.amount_approved),
    settledAmount: toMoney(raw.settledAmount ?? raw.settled_amount ?? raw.amount_settled),
  };
}

export function mapCatalogLists(raw: RawRecord): CatalogListsResponse {
  const diagnosesRaw = Array.isArray(raw?.diagnoses) ? raw.diagnoses : [];
  const proceduresRaw = Array.isArray(raw?.procedures) ? raw.procedures : [];

  return {
    diagnoses: diagnosesRaw.map((d: RawRecord) => ({
      code: toStr(d.code),
      name: toStr(d.name),
      isSpecificDisease: Boolean(d.isSpecificDisease ?? d.is_specific_disease),
    })),
    procedures: proceduresRaw.map((p: RawRecord) => {
      const rawSubLimit = p.subLimit ?? p.sub_limit;
      return {
        code: toStr(p.code),
        name: toStr(p.name),
        subLimit:
          rawSubLimit !== null && rawSubLimit !== undefined && rawSubLimit !== ''
            ? toMoney(rawSubLimit)
            : null,
        isDayCare: Boolean(p.isDayCare ?? p.is_day_care),
      };
    }),
  };
}
