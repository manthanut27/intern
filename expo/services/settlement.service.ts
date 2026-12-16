import { apiClient } from '@/services/api-client';
import {
  mapPayment,
  mapSettlement,
  toBackendPaymentMode,
  unwrapArray,
  unwrapResponse,
} from '@/services/mappers';
import type { Payment, PaymentMode, Settlement } from '@/types/api';

const SETTLEMENT_PREAUTH_STATUSES = new Set([
  'Discharged',
  'Settlement prepared',
  'Settlement approved',
  'Settled',
  'Paid',
  'PENDING_APPROVAL',
  'AWAITING_SECOND_APPROVAL',
  'APPROVED',
  'PAID',
]);

export async function listSettlements(): Promise<Settlement[]> {
  // Backend exposes settlement-eligible preauths via GET /preauths (no standalone GET /settlements route).
  const response = await apiClient.get('/preauths');
  const raw = response.data as Record<string, unknown>;
  const rows = Array.isArray(raw?.preauths)
    ? (raw.preauths as Record<string, unknown>[])
    : unwrapArray<Record<string, unknown>>(response.data, 'settlements');

  return rows
    .filter((row) => {
      const status = String(row.status ?? '');
      const hasSettlementStatus = Boolean(row.settlement_status ?? row.settlementStatus);
      return hasSettlementStatus || SETTLEMENT_PREAUTH_STATUSES.has(status) || Boolean(row.preauthId);
    })
    .map((row) => mapSettlement(row, row));
}

export async function getSettlementById(settlementId: string): Promise<Settlement> {
  const response = await apiClient.get(`/preauths/${settlementId}`);
  const raw = unwrapResponse<Record<string, unknown>>(response.data);
  return mapSettlement(
    raw,
    raw.preauth as Record<string, unknown> | undefined,
    Array.isArray(raw.payments) ? raw.payments : undefined,
  );
}

export async function prepareSettlement(settlementId: string): Promise<Settlement> {
  const response = await apiClient.post(`/settlements/${settlementId}/prepare`);
  return mapSettlement(unwrapResponse(response.data, 'settlement'));
}

export async function approveSettlement(settlementId: string): Promise<Settlement> {
  const response = await apiClient.post(`/settlements/${settlementId}/approve`);
  return mapSettlement(unwrapResponse(response.data, 'settlement'));
}

export async function recordPayment(payload: {
  settlementId: string;
  mode: PaymentMode;
  referenceNo: string;
  paidOn: string;
}): Promise<Payment> {
  const response = await apiClient.post(`/settlements/${payload.settlementId}/payments`, {
    mode: toBackendPaymentMode(payload.mode),
    reference_no: payload.referenceNo,
    paid_on: payload.paidOn,
  });
  return mapPayment(unwrapResponse(response.data, 'payment'), payload.settlementId);
}

export async function reversePayment(
  paymentId: string,
  payload: { reason: string; referenceNo: string },
): Promise<Payment> {
  const response = await apiClient.post(`/payments/${paymentId}/reverse`, {
    reason: payload.reason,
    reference_no: payload.referenceNo,
  });
  return mapPayment(unwrapResponse(response.data, 'reversal'));
}
