import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import * as SQLite from 'expo-sqlite';
import { normalizeApiError } from '@/services/api-client';
import { createPreAuthDraft, submitPreAuth } from '@/services/preauth.service';
import type {
  EstimateLine,
  OfflineDraftSyncStatus,
  OfflineEmergencyDraft,
  RoomType,
} from '@/types/api';

const DB_NAME = 'health_preauth_offline.db';

interface OfflineDraftRow {
  local_id: string;
  idempotency_key: string;
  hospital_id: string;
  created_by_user_id: string;
  member_id: string;
  member_no: string;
  member_name: string;
  diagnosis_code: string;
  procedure_code: string;
  accident: number;
  admission_at: string;
  expected_days: number;
  room_type: string;
  estimate_lines_json: string;
  clinical_notes: string | null;
  sync_status: string;
  last_error: string | null;
  retry_count: number;
  server_preauth_id: string | null;
  server_reference_no: string | null;
  server_received_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateOfflineDraftInput {
  hospitalId: string;
  createdByUserId: string;
  memberId: string;
  memberNo: string;
  memberName: string;
  diagnosisCode: string;
  procedureCode: string;
  accident: boolean;
  admissionAt: string;
  expectedDays: number;
  roomType: RoomType;
  estimateLines: EstimateLine[];
  clinicalNotes?: string;
}

export interface SyncBatchResult {
  synced: number;
  failed: number;
  skippedOffline: boolean;
  results: OfflineEmergencyDraft[];
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS offline_emergency_drafts (
          local_id TEXT PRIMARY KEY NOT NULL,
          idempotency_key TEXT NOT NULL UNIQUE,
          hospital_id TEXT NOT NULL,
          created_by_user_id TEXT NOT NULL,
          member_id TEXT NOT NULL,
          member_no TEXT NOT NULL,
          member_name TEXT NOT NULL,
          diagnosis_code TEXT NOT NULL,
          procedure_code TEXT NOT NULL,
          accident INTEGER NOT NULL DEFAULT 0,
          admission_at TEXT NOT NULL,
          expected_days INTEGER NOT NULL,
          room_type TEXT NOT NULL,
          estimate_lines_json TEXT NOT NULL,
          clinical_notes TEXT,
          sync_status TEXT NOT NULL DEFAULT 'PENDING',
          last_error TEXT,
          retry_count INTEGER NOT NULL DEFAULT 0,
          server_preauth_id TEXT,
          server_reference_no TEXT,
          server_received_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export function generateIdempotencyKey(): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  const timePart = Date.now().toString(36);
  return `x14_${timePart}_${randomPart}`;
}

function generateLocalId(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `draft_${Date.now()}_${randomPart}`;
}

function mapRowToDraft(row: OfflineDraftRow): OfflineEmergencyDraft {
  let parsedLines: EstimateLine[] = [];
  try {
    parsedLines = JSON.parse(row.estimate_lines_json) as EstimateLine[];
  } catch {
    parsedLines = [];
  }

  return {
    localId: row.local_id,
    idempotencyKey: row.idempotency_key,
    hospitalId: row.hospital_id,
    createdByUserId: row.created_by_user_id,
    memberId: row.member_id,
    memberNo: row.member_no,
    memberName: row.member_name,
    diagnosisCode: row.diagnosis_code,
    procedureCode: row.procedure_code,
    accident: row.accident === 1,
    admissionAt: row.admission_at,
    expectedDays: row.expected_days,
    roomType: row.room_type as RoomType,
    estimateLines: parsedLines,
    clinicalNotes: row.clinical_notes ?? undefined,
    syncStatus: row.sync_status as OfflineDraftSyncStatus,
    lastError: row.last_error,
    retryCount: row.retry_count,
    serverPreauthId: row.server_preauth_id,
    serverReferenceNo: row.server_reference_no,
    serverReceivedAt: row.server_received_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function isDeviceOnline(): Promise<boolean> {
  const state: NetInfoState = await NetInfo.fetch();
  return Boolean(state.isConnected && state.isInternetReachable !== false);
}

/**
 * Persists an X-14 emergency pre-auth draft in local SQLite.
 * Survives app restarts and offline periods.
 */
export async function saveEmergencyDraft(
  input: CreateOfflineDraftInput,
): Promise<OfflineEmergencyDraft> {
  const db = await getDb();
  const localId = generateLocalId();
  const idempotencyKey = generateIdempotencyKey();
  const nowIso = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO offline_emergency_drafts (
      local_id, idempotency_key, hospital_id, created_by_user_id,
      member_id, member_no, member_name, diagnosis_code, procedure_code,
      accident, admission_at, expected_days, room_type, estimate_lines_json,
      clinical_notes, sync_status, retry_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, ?, ?)`,
    localId,
    idempotencyKey,
    input.hospitalId,
    input.createdByUserId,
    input.memberId,
    input.memberNo,
    input.memberName,
    input.diagnosisCode,
    input.procedureCode,
    input.accident ? 1 : 0,
    input.admissionAt,
    input.expectedDays,
    input.roomType,
    JSON.stringify(input.estimateLines),
    input.clinicalNotes ?? null,
    nowIso,
    nowIso,
  );

  const created = await getOfflineDraftById(localId);
  if (!created) {
    throw new Error('Failed to persist offline emergency draft.');
  }
  return created;
}

export async function listOfflineDrafts(hospitalId?: string): Promise<OfflineEmergencyDraft[]> {
  const db = await getDb();
  const rows = hospitalId
    ? await db.getAllAsync<OfflineDraftRow>(
        `SELECT * FROM offline_emergency_drafts WHERE hospital_id = ? ORDER BY created_at DESC`,
        hospitalId,
      )
    : await db.getAllAsync<OfflineDraftRow>(
        `SELECT * FROM offline_emergency_drafts ORDER BY created_at DESC`,
      );

  return rows.map(mapRowToDraft);
}

export async function getOfflineDraftById(
  localId: string,
): Promise<OfflineEmergencyDraft | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<OfflineDraftRow>(
    `SELECT * FROM offline_emergency_drafts WHERE local_id = ?`,
    localId,
  );
  return row ? mapRowToDraft(row) : null;
}

export async function deleteOfflineDraft(localId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM offline_emergency_drafts WHERE local_id = ?`, localId);
}

/**
 * Syncs a single offline draft with idempotency key.
 * Preserves the draft on failure and records server receipt timestamp on success.
 */
export async function syncDraftById(localId: string): Promise<OfflineEmergencyDraft> {
  const db = await getDb();
  const draft = await getOfflineDraftById(localId);
  if (!draft) {
    throw new Error('Offline draft not found.');
  }

  if (draft.syncStatus === 'SYNCED') {
    return draft;
  }

  const online = await isDeviceOnline();
  if (!online) {
    return draft;
  }

  const syncingAt = new Date().toISOString();
  await db.runAsync(
    `UPDATE offline_emergency_drafts SET sync_status = 'SYNCING', updated_at = ? WHERE local_id = ?`,
    syncingAt,
    localId,
  );

  try {
    const createdPreAuth = await createPreAuthDraft({
      memberId: draft.memberId,
      diagnosisCode: draft.diagnosisCode,
      procedureCode: draft.procedureCode,
      kind: 'EMERGENCY',
      accident: draft.accident,
      admissionAt: draft.admissionAt,
      expectedDays: draft.expectedDays,
      roomType: draft.roomType,
      estimateLines: draft.estimateLines,
      clinicalNotes: draft.clinicalNotes,
      idempotencyKey: draft.idempotencyKey,
    });

    const submitted = await submitPreAuth(createdPreAuth.id, draft.idempotencyKey);
    const serverReceivedAt = submitted.submittedAt ?? submitted.updatedAt ?? new Date().toISOString();
    const updatedAt = new Date().toISOString();

    await db.runAsync(
      `UPDATE offline_emergency_drafts
       SET sync_status = 'SYNCED',
           last_error = NULL,
           server_preauth_id = ?,
           server_reference_no = ?,
           server_received_at = ?,
           updated_at = ?
       WHERE local_id = ?`,
      submitted.id,
      submitted.referenceNo,
      serverReceivedAt,
      updatedAt,
      localId,
    );

    return (await getOfflineDraftById(localId)) ?? draft;
  } catch (err) {
    const normalized = normalizeApiError(err);
    const updatedAt = new Date().toISOString();

    await db.runAsync(
      `UPDATE offline_emergency_drafts
       SET sync_status = 'FAILED',
           last_error = ?,
           retry_count = retry_count + 1,
           updated_at = ?
       WHERE local_id = ?`,
      normalized.message,
      updatedAt,
      localId,
    );

    return (await getOfflineDraftById(localId)) ?? draft;
  }
}

/**
 * Syncs all PENDING or FAILED offline emergency drafts when connectivity is available.
 * Never deletes failed drafts; preserves them with error details for retry.
 */
export async function syncPendingDrafts(hospitalId?: string): Promise<SyncBatchResult> {
  const online = await isDeviceOnline();
  if (!online) {
    return {
      synced: 0,
      failed: 0,
      skippedOffline: true,
      results: [],
    };
  }

  const db = await getDb();
  const rows = hospitalId
    ? await db.getAllAsync<OfflineDraftRow>(
        `SELECT * FROM offline_emergency_drafts
         WHERE hospital_id = ? AND sync_status IN ('PENDING', 'FAILED')
         ORDER BY created_at ASC`,
        hospitalId,
      )
    : await db.getAllAsync<OfflineDraftRow>(
        `SELECT * FROM offline_emergency_drafts
         WHERE sync_status IN ('PENDING', 'FAILED')
         ORDER BY created_at ASC`,
      );

  const results: OfflineEmergencyDraft[] = [];
  let synced = 0;
  let failed = 0;

  for (const row of rows) {
    const updated = await syncDraftById(row.local_id);
    results.push(updated);
    if (updated.syncStatus === 'SYNCED') {
      synced += 1;
    } else if (updated.syncStatus === 'FAILED') {
      failed += 1;
    }
  }

  return {
    synced,
    failed,
    skippedOffline: false,
    results,
  };
}

/**
 * Subscribes to NetInfo changes and automatically triggers pending draft sync
 * when connectivity is restored. Returns an unsubscribe function.
 */
export function subscribeToConnectivityAndAutoSync(
  hospitalId?: string,
  onSyncComplete?: (result: SyncBatchResult) => void,
): () => void {
  let wasOffline = false;

  return NetInfo.addEventListener((state) => {
    const online = Boolean(state.isConnected && state.isInternetReachable !== false);
    if (!online) {
      wasOffline = true;
      return;
    }

    if (wasOffline) {
      wasOffline = false;
      void syncPendingDrafts(hospitalId).then((result) => {
        onSyncComplete?.(result);
      });
    }
  });
}
