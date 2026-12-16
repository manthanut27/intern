const { getPool } = require('../db/pool');
const { getActiveSettings } = require('../services/settingsService');
const { toMySqlUtc, toDate } = require('../rules/time');

function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  if (req.cookies && req.cookies.sid) {
    return req.cookies.sid;
  }
  return null;
}

function getEffectiveNow(req) {
  // Support deterministic test clock ONLY in test/dev mode when x-test-now header is supplied
  if (process.env.NODE_ENV !== 'production' && req.headers['x-test-now']) {
    const d = new Date(req.headers['x-test-now']);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const pool = getPool();
    const now = getEffectiveNow(req);
    const [rows] = await pool.query(
      `SELECT s.id AS session_id, s.last_activity_at, s.expires_at,
              u.id, u.username, u.name, u.role, u.hospital_id, u.member_id, u.active,
              h.code AS hospital_code, h.name AS hospital_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       WHERE s.id = ?`,
      [token]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    const row = rows[0];
    if (!row.active) {
      return res.status(403).json({ error: 'Account is disabled' });
    }

    const settings = await getActiveSettings(pool, now);
    const idleMs = Number(settings.session_idle_minutes || 30) * 60 * 1000;
    const lastActivity = toDate(row.last_activity_at);
    const expiresAt = toDate(row.expires_at);

    if (now.getTime() - lastActivity.getTime() > idleMs || now.getTime() > expiresAt.getTime()) {
      await pool.query('DELETE FROM sessions WHERE id = ?', [token]);
      res.clearCookie('sid');
      return res.status(401).json({ error: 'Session expired due to 30 minutes of inactivity' });
    }

    const nextExpires = new Date(now.getTime() + idleMs);
    await pool.query(
      'UPDATE sessions SET last_activity_at = ?, expires_at = ? WHERE id = ?',
      [toMySqlUtc(now), toMySqlUtc(nextExpires), token]
    );

    req.sessionId = row.session_id;
    req.user = {
      id: row.id,
      username: row.username,
      name: row.name,
      role: row.role,
      hospital_id: row.hospital_id,
      member_id: row.member_id,
      hospital_code: row.hospital_code,
      hospital_name: row.hospital_name,
    };
    req.now = now;
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Role '${req.user.role}' is not authorized for this action` });
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
  getEffectiveNow,
};
