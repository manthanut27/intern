const { getPool } = require('../db/pool');
const { toMySqlUtc } = require('../rules/time');

const DEFAULTS = {
  initial_wait_days: 30,
  specific_wait_months: 24,
  planned_sla_hours: 4,
  emergency_sla_hours: 1,
  emergency_filing_hours: 48,
  query_expiry_hours: 48,
  duplicate_window_days: 7,
  enhancement_max_count: 5,
  enhancement_flag_pct: 150,
  stay_overrun_warn_pct: 20,
  dual_approval_threshold: 100000,
  default_room_rent_pct: 1,
  default_icu_rent_pct: 2,
  lockout_max_attempts: 5,
  lockout_minutes: 15,
  session_idle_minutes: 30,
};

async function getActiveSettings(conn = null, now = new Date()) {
  const db = conn || getPool();
  const nowStr = toMySqlUtc(now);
  const [rows] = await db.query(
    `SELECT s.setting_key, s.setting_value
     FROM settings s
     INNER JOIN (
       SELECT setting_key, MAX(id) AS max_id
       FROM settings
       WHERE effective_from <= ?
       GROUP BY setting_key
     ) latest ON s.id = latest.max_id`,
    [nowStr]
  );

  const merged = { ...DEFAULTS };
  for (const r of rows) {
    const num = Number(r.setting_value);
    merged[r.setting_key] = Number.isFinite(num) ? num : r.setting_value;
  }
  return merged;
}

async function getSettingsHistory(conn = null) {
  const db = conn || getPool();
  const [rows] = await db.query(
    `SELECT s.id, s.setting_key, s.setting_value, s.effective_from, s.remark,
            u.name AS changed_by_name, u.username AS changed_by_username
     FROM settings s
     LEFT JOIN users u ON u.id = s.changed_by
     ORDER BY s.id DESC`
  );
  return rows;
}

module.exports = {
  DEFAULTS,
  getActiveSettings,
  getSettingsHistory,
};
