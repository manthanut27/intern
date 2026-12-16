/**
 * Display formatting utilities for INR currency, IST timestamps, and SLA badges.
 *
 * All calculations and deadlines remain server-authoritative; these helpers
 * are strictly for consistent client presentation.
 */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const istDateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const istDateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

/**
 * Formats a decimal string or number as Indian Rupees with 2 decimal places.
 * Example: "125000.00" -> "₹ 1,25,000.00"
 */
export function formatINR(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') {
    return '₹ 0.00';
  }
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) {
    return '₹ 0.00';
  }
  const isNegative = numeric < 0;
  const formatted = inrFormatter.format(Math.abs(numeric));
  return isNegative ? `-₹ ${formatted}` : `₹ ${formatted}`;
}

/**
 * Formats an ISO 8601 UTC timestamp in IST (Asia/Kolkata).
 */
export function formatDateTimeIST(isoString: string | null | undefined): string {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return `${istDateTimeFormatter.format(date)} IST`;
}

/**
 * Formats an ISO 8601 date/timestamp as a short IST date.
 */
export function formatDateIST(isoString: string | null | undefined): string {
  if (!isoString) {
    return '—';
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return istDateFormatter.format(date);
}

export type SlaUrgencyLevel = 'green' | 'amber' | 'red' | 'none';

export interface SlaStatusDisplay {
  level: SlaUrgencyLevel;
  breached: boolean;
  remainingMs: number;
  label: string;
}

/**
 * Display-only helper that computes countdown/urgency from server `slaDeadline`.
 * Never used to enforce business rules on the client.
 */
export function getSlaStatus(
  slaDeadline: string | null | undefined,
  nowMs: number = Date.now(),
): SlaStatusDisplay {
  if (!slaDeadline) {
    return {
      level: 'none',
      breached: false,
      remainingMs: 0,
      label: 'No SLA',
    };
  }

  const deadlineMs = new Date(slaDeadline).getTime();
  if (Number.isNaN(deadlineMs)) {
    return {
      level: 'none',
      breached: false,
      remainingMs: 0,
      label: 'Invalid SLA',
    };
  }

  const remainingMs = deadlineMs - nowMs;
  if (remainingMs <= 0) {
    const overdueMinutes = Math.max(1, Math.floor(Math.abs(remainingMs) / 60_000));
    const hours = Math.floor(overdueMinutes / 60);
    const mins = overdueMinutes % 60;
    const overdueText = hours > 0 ? `${hours}h ${mins}m overdue` : `${mins}m overdue`;
    return {
      level: 'red',
      breached: true,
      remainingMs,
      label: `Breached (${overdueText})`,
    };
  }

  const remainingMinutes = Math.ceil(remainingMs / 60_000);
  const hours = Math.floor(remainingMinutes / 60);
  const mins = remainingMinutes % 60;
  const timeLeft = hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;

  // Red if <= 20 min, Amber if <= 60 min, otherwise Green
  const level: SlaUrgencyLevel =
    remainingMinutes <= 20 ? 'red' : remainingMinutes <= 60 ? 'amber' : 'green';

  return {
    level,
    breached: false,
    remainingMs,
    label: timeLeft,
  };
}
