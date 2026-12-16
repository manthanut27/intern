const cron = require('node-cron');
const { getPool, withTransaction } = require('../db/pool');
const { getActiveSettings } = require('../services/settingsService');
const { toMySqlUtc, toDate } = require('../rules/time');
const { notifyUsers, getHospitalDeskUserIds, getRoleUserIds } = require('../services/notificationService');

async function runSlaMaintenance(now = new Date()) {
  const pool = getPool();
  const settings = await getActiveSettings(pool, now);
  const queryExpiryHours = Number(settings.query_expiry_hours || 48);
  const nowStr = toMySqlUtc(now);

  // 1. Mark SLA breached for open review items past due_at
  await pool.query(
    `UPDATE preauths
     SET sla_breached = 1
     WHERE status IN ('Submitted', 'Under review', 'Query', 'Enhancement pending')
       AND due_at IS NOT NULL
       AND due_at < ?
       AND sla_breached = 0`,
    [nowStr]
  );

  // 2. 75% time used notifications (X-05)
  const [nearDue] = await pool.query(
    `SELECT p.id, p.preauth_no, p.hospital_id, p.kind, p.submitted_at, p.due_at
     FROM preauths p
     WHERE p.status IN ('Submitted', 'Under review', 'Query', 'Enhancement pending')
       AND p.due_at IS NOT NULL
       AND p.warned_75_pct = 0`
  );
  for (const pa of nearDue) {
    const slaHours = pa.kind === 'emergency'
      ? Number(settings.emergency_sla_hours || 1)
      : Number(settings.planned_sla_hours || 4);
    const dueMs = toDate(pa.due_at).getTime();
    const totalMs = slaHours * 3600 * 1000;
    const startMs = dueMs - totalMs;
    if (now.getTime() >= startMs + totalMs * 0.75) {
      await withTransaction(async (conn) => {
        const [res] = await conn.query(
          'UPDATE preauths SET warned_75_pct = 1 WHERE id = ? AND warned_75_pct = 0',
          [pa.id]
        );
        if (res.affectedRows > 0) {
          const moIds = await getRoleUserIds(conn, 'medical_officer');
          await notifyUsers(conn, moIds, {
            preauthId: pa.id,
            type: 'sla_75_warning',
            message: `Pre-auth ${pa.preauth_no} has reached 75% of its decision time limit`,
          });
        }
      });
    }
  }

  // 3. Auto-reject unanswered Queries after 48 hours (BR-11, Section 4)
  const cutoffMs = now.getTime() - queryExpiryHours * 3600 * 1000;
  const cutoffStr = toMySqlUtc(new Date(cutoffMs));

  const [expiredQueries] = await pool.query(
    `SELECT p.id, p.preauth_no, p.hospital_id,
            (SELECT MAX(sh.created_at)
             FROM status_history sh
             WHERE sh.preauth_id = p.id AND sh.to_status = 'Query') AS query_started_at
     FROM preauths p
     WHERE p.status = 'Query'
     HAVING query_started_at IS NOT NULL AND query_started_at <= ?`,
    [cutoffStr]
  );

  for (const q of expiredQueries) {
    await withTransaction(async (conn) => {
      const [locked] = await conn.query(
        `SELECT id, status, hospital_id, preauth_no FROM preauths WHERE id = ? FOR UPDATE`,
        [q.id]
      );
      if (locked.length === 0 || locked[0].status !== 'Query') return;

      await conn.query(
        `UPDATE preauths SET status = 'Rejected (no response)', decided_at = ?, sla_breached = 1 WHERE id = ?`,
        [nowStr, q.id]
      );
      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Query', 'Rejected (no response)', 'query_timeout', NULL, ?, ?)`,
        [q.id, `Auto-rejected by system after ${queryExpiryHours} hours with no hospital reply`, nowStr]
      );
      const deskIds = await getHospitalDeskUserIds(conn, locked[0].hospital_id);
      await notifyUsers(conn, deskIds, {
        preauthId: q.id,
        type: 'status_change',
        message: `Pre-auth ${locked[0].preauth_no} moved to Rejected (no response) after ${queryExpiryHours}h query timeout`,
      });
    });
  }
}

let cronTask = null;
function startSlaCron() {
  if (cronTask) return cronTask;
  cronTask = cron.schedule(
    '* * * * *',
    () =>
      runSlaMaintenance(new Date()).catch((err) => {
        console.error('SLA cron tick failed:', err.message);
      }),
    {
      name: 'sla-maintenance',
      noOverlap: true,
      suppressMissedWarning: true,
    }
  );
  return cronTask;
}

function stopSlaCron() {
  if (cronTask) {
    const t = cronTask;
    cronTask = null;
    return t.destroy();
  }
  return undefined;
}

module.exports = {
  runSlaMaintenance,
  startSlaCron,
  stopSlaCron,
};
