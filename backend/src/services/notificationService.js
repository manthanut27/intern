const { getPool } = require('../db/pool');

/**
 * Create user notifications without ever exposing internal remarks (AC-15, X-05).
 */
async function notifyUsers(conn, userIds, { preauthId = null, type, message }) {
  const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
  if (uniqueIds.length === 0) return;
  const db = conn || getPool();
  for (const uid of uniqueIds) {
    await db.query(
      'INSERT INTO notifications (user_id, preauth_id, type, message) VALUES (?, ?, ?, ?)',
      [uid, preauthId, type, message.slice(0, 500)]
    );
  }
}

async function getHospitalDeskUserIds(conn, hospitalId) {
  const [rows] = await (conn || getPool()).query(
    `SELECT id FROM users WHERE role = 'hospital_desk' AND hospital_id = ? AND active = 1`,
    [hospitalId]
  );
  return rows.map((r) => r.id);
}

async function getRoleUserIds(conn, role) {
  const [rows] = await (conn || getPool()).query(
    `SELECT id FROM users WHERE role = ? AND active = 1`,
    [role]
  );
  return rows.map((r) => r.id);
}

async function getMemberUserIds(conn, memberId) {
  const [rows] = await (conn || getPool()).query(
    `SELECT id FROM users WHERE role = 'member' AND member_id = ? AND active = 1`,
    [memberId]
  );
  return rows.map((r) => r.id);
}

module.exports = {
  notifyUsers,
  getHospitalDeskUserIds,
  getRoleUserIds,
  getMemberUserIds,
};
