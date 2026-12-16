const inrFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatInr(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return `₹${inrFormatter.format(num)}`;
}

export function formatIst(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return (
    d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }) + ' IST'
  );
}

export function formatDateOnly(value) {
  if (!value) return '—';
  return String(value).slice(0, 10);
}

export const STATUS_BADGES = {
  Draft: 'badge-slate',
  Submitted: 'badge-info',
  'Under review': 'badge-info',
  Query: 'badge-warning',
  'Rejected (no response)': 'badge-danger',
  Approved: 'badge-success',
  Rejected: 'badge-danger',
  Admitted: 'badge-teal',
  'Enhancement pending': 'badge-purple',
  Discharged: 'badge-info',
  Settled: 'badge-teal',
  Paid: 'badge-success',
};

export const ROLE_LABELS = {
  hospital_desk: 'Hospital Desk',
  medical_officer: 'Medical Officer',
  claims_manager: 'Claims Manager',
  member: 'Member',
  admin: 'Admin',
};

export function getSlaInfo(preauth, nowMs = Date.now()) {
  if (!preauth?.due_at) return null;
  const activeStatuses = new Set(['Submitted', 'Under review', 'Query', 'Enhancement pending']);
  const dueMs = new Date(preauth.due_at).getTime();
  const slaHours = preauth.kind === 'emergency' ? 1 : 4;
  const totalMs = slaHours * 3600 * 1000;
  const startMs = dueMs - totalMs;
  const remainingMs = dueMs - nowMs;
  const elapsedPct = Math.max(0, Math.min(200, ((nowMs - startMs) / totalMs) * 100));

  const formatDelta = (ms) => {
    const absMin = Math.floor(Math.abs(ms) / 60000);
    const hrs = Math.floor(absMin / 60);
    const mins = absMin % 60;
    return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
  };

  if (!activeStatuses.has(preauth.status)) {
    return {
      breached: Boolean(preauth.sla_breached),
      tone: preauth.sla_breached ? 'danger' : 'slate',
      label: preauth.sla_breached ? 'Past SLA Limit' : 'Within SLA',
    };
  }

  if (remainingMs < 0 || preauth.sla_breached) {
    return {
      breached: true,
      tone: 'danger',
      label: `BREACHED (-${formatDelta(remainingMs)})`,
    };
  }

  if (elapsedPct >= 75) {
    return {
      breached: false,
      tone: 'warning',
      label: `${formatDelta(remainingMs)} left (>=75%)`,
    };
  }

  return {
    breached: false,
    tone: 'success',
    label: `${formatDelta(remainingMs)} left`,
  };
}

// Offline Emergency Queue (X-14)
const OFFLINE_KEY = 'shieldcare_offline_emergency_drafts_v1';

export function getOfflineDrafts() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_KEY) || '[]');
  } catch {
    return [];
  }
}

export function saveOfflineDraft(draft) {
  const list = getOfflineDrafts();
  const item = {
    ...draft,
    local_id: `OFF-${Date.now()}`,
    queued_at: new Date().toISOString(),
  };
  list.push(item);
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(list));
  return item;
}

export function removeOfflineDraft(localId) {
  const list = getOfflineDrafts().filter((d) => d.local_id !== localId);
  localStorage.setItem(OFFLINE_KEY, JSON.stringify(list));
  return list;
}
