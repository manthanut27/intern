const TRANSITIONS = [
  { from: 'Draft', event: 'submit', to: 'Submitted', roles: ['hospital_desk'] },
  { from: 'Submitted', event: 'open', to: 'Under review', roles: ['medical_officer'] },
  { from: 'Under review', event: 'query', to: 'Query', roles: ['medical_officer'], requiresRemarkMin10: true },
  { from: 'Query', event: 'reply', to: 'Under review', roles: ['hospital_desk'] },
  { from: 'Query', event: 'query_timeout', to: 'Rejected (no response)', roles: ['system'] },
  { from: 'Under review', event: 'approve', to: 'Approved', roles: ['medical_officer'] },
  { from: 'Under review', event: 'reject', to: 'Rejected', roles: ['medical_officer'], requiresRemarkMin10: true },
  { from: 'Approved', event: 'admit', to: 'Admitted', roles: ['hospital_desk'] },
  { from: 'Admitted', event: 'request_enhancement', to: 'Enhancement pending', roles: ['hospital_desk'] },
  { from: 'Enhancement pending', event: 'enhancement_approve', to: 'Admitted', roles: ['medical_officer'] },
  { from: 'Enhancement pending', event: 'enhancement_reject', to: 'Admitted', roles: ['medical_officer'], requiresRemarkMin10: true },
  { from: 'Admitted', event: 'discharge', to: 'Discharged', roles: ['hospital_desk'] },
  { from: 'Discharged', event: 'settle', to: 'Settled', roles: ['claims_manager'] },
  { from: 'Settled', event: 'record_payment', to: 'Paid', roles: ['claims_manager'] },
];

function validateTransition({ currentStatus, event, role, remark = '' }) {
  const match = TRANSITIONS.find((t) => t.from === currentStatus && t.event === event);
  if (!match) {
    // Check if the event exists on other statuses to return clear error
    const validForEvent = TRANSITIONS.filter((t) => t.event === event);
    if (validForEvent.length > 0) {
      return {
        ok: false,
        status: 409,
        error: `Illegal status transition: cannot run '${event}' from status '${currentStatus}'`,
      };
    }
    return { ok: false, status: 400, error: `Unknown lifecycle event '${event}'` };
  }

  if (!match.roles.includes(role)) {
    return {
      ok: false,
      status: 403,
      error: `Role '${role}' is not permitted to perform '${event}'`,
    };
  }

  if (match.requiresRemarkMin10) {
    const trimmed = String(remark || '').trim();
    if (trimmed.length < 10) {
      return {
        ok: false,
        status: 400,
        error: `Remark must be at least 10 characters for '${event}'`,
      };
    }
  }

  return { ok: true, nextStatus: match.to, transition: match };
}

module.exports = {
  TRANSITIONS,
  validateTransition,
};
