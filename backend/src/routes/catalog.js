const express = require('express');
const { getPool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { getMemberCoverContext } = require('../services/coverService');
const { getActiveSettings } = require('../services/settingsService');

const router = express.Router();

const READY_MADE_QUERIES = [
  'Please upload indoor case papers and doctor clinical notes from admission.',
  'Please provide diagnostic test / imaging reports confirming the diagnosis.',
  'Please clarify itemized breakup for OT charges, implants, and consumables.',
  'Please confirm exact duration of planned stay and treating doctor registration details.',
  'Please share past treatment history and date of first consultation for this condition.',
];

// GET /api/hospitals?city=
router.get('/hospitals', authenticate, async (req, res, next) => {
  try {
    const city = (req.query.city || '').trim();
    const pool = getPool();
    let sql = 'SELECT * FROM hospitals WHERE 1=1';
    const params = [];
    if (city) {
      sql += ' AND city LIKE ?';
      params.push(`%${city}%`);
    }
    sql += ' ORDER BY name ASC';
    const [rows] = await pool.query(sql, params);
    return res.json({ hospitals: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/lists
router.get('/lists', authenticate, async (req, res, next) => {
  try {
    const pool = getPool();
    const [diagnoses] = await pool.query('SELECT * FROM diagnosis_codes ORDER BY code ASC');
    const [procedures] = await pool.query('SELECT * FROM procedures ORDER BY code ASC');
    const [nonPayables] = await pool.query('SELECT * FROM non_payables ORDER BY item_name ASC');
    const settings = await getActiveSettings(pool, req.now);
    return res.json({
      diagnoses,
      procedures,
      non_payables: nonPayables,
      ready_made_queries: READY_MADE_QUERIES,
      settings,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/members?q= (Staff only)
router.get('/members', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    const pool = getPool();
    let sql = `
      SELECT m.id, m.member_no, m.name, m.mobile, m.continuity_date, m.cover_id,
             p.policy_no, p.type AS policy_type, p.start_date, p.end_date, p.premium_paid,
             p.room_rent_pct, p.icu_rent_pct, p.co_pay_pct,
             c.sum_insured, c.amount_used
      FROM members m
      JOIN covers c ON c.id = m.cover_id
      JOIN policies p ON p.id = c.policy_id
    `;
    const params = [];
    if (q) {
      sql += ` WHERE m.member_no LIKE ? OR m.name LIKE ? OR m.mobile LIKE ? OR p.policy_no LIKE ?`;
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY m.id ASC LIMIT 50';
    const [rows] = await pool.query(sql, params);

    const enriched = await Promise.all(
      rows.map((r) => getMemberCoverContext(pool, r.id, { now: req.now }))
    );

    return res.json({ members: enriched.filter(Boolean) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/members/:id (Staff only)
router.get('/members/:id', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId)) {
      return res.status(400).json({ error: 'Invalid member ID' });
    }
    const pool = getPool();
    const ctx = await getMemberCoverContext(pool, memberId, { now: req.now });
    if (!ctx) {
      return res.status(404).json({ error: 'Member not found' });
    }

    // Last 5 pre-auths: hospital_desk sees only own hospital's (FR-04, FR-23), while held_amount counts ALL hospitals
    const params = [memberId];
    let hospitalFilter = '';
    if (req.user.role === 'hospital_desk') {
      hospitalFilter = ' AND pa.hospital_id = ?';
      params.push(req.user.hospital_id);
    }

    const [preauths] = await pool.query(
      `SELECT pa.id, pa.preauth_no, pa.hospital_id, h.name AS hospital_name, pa.diagnosis_code,
              pa.procedure_code, pa.kind, pa.admission_at, pa.status, pa.held_amount, pa.created_at
       FROM preauths pa
       JOIN hospitals h ON h.id = pa.hospital_id
       WHERE pa.member_id = ? ${hospitalFilter}
       ORDER BY pa.created_at DESC, pa.id DESC
       LIMIT 5`,
      params
    );

    return res.json({
      ...ctx,
      last_5_preauths: preauths,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/me/cover (Member role: FR-05, X-08)
router.get('/me/cover', authenticate, requireRole('member'), async (req, res, next) => {
  try {
    if (!req.user.member_id) {
      return res.status(404).json({ error: 'Member profile not linked' });
    }
    const ctx = await getMemberCoverContext(getPool(), req.user.member_id, { now: req.now });
    if (!ctx) return res.status(404).json({ error: 'Member not found' });
    return res.json(ctx);
  } catch (err) {
    return next(err);
  }
});

// GET /api/me/preauths (Member role: status only, NO remarks per FR-13)
router.get('/me/preauths', authenticate, requireRole('member'), async (req, res, next) => {
  try {
    if (!req.user.member_id) {
      return res.status(404).json({ error: 'Member profile not linked' });
    }
    const [rows] = await getPool().query(
      `SELECT pa.id, pa.preauth_no, pa.hospital_id, h.name AS hospital_name, h.city AS hospital_city,
              pa.diagnosis_code, d.name AS diagnosis_name, pa.procedure_code, pr.name AS procedure_name,
              pa.kind, pa.admission_at, pa.expected_days, pa.room_type, pa.status,
              pa.decision_outcome, pa.held_amount, pa.submitted_at, pa.decided_at, pa.created_at
       FROM preauths pa
       JOIN hospitals h ON h.id = pa.hospital_id
       JOIN diagnosis_codes d ON d.code = pa.diagnosis_code
       JOIN procedures pr ON pr.code = pa.procedure_code
       WHERE pa.member_id = ?
       ORDER BY pa.created_at DESC, pa.id DESC`,
      [req.user.member_id]
    );
    return res.json({ preauths: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/notifications & POST /api/notifications/:id/read (X-05)
router.get('/notifications', authenticate, async (req, res, next) => {
  try {
    const [rows] = await getPool().query(
      `SELECT id, preauth_id, type, message, read_at, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 50`,
      [req.user.id]
    );
    return res.json({ notifications: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/notifications/:id/read', authenticate, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    await getPool().query(
      'UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/notifications/read-all', authenticate, async (req, res, next) => {
  try {
    await getPool().query(
      'UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL',
      [req.user.id]
    );
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
