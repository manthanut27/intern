const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { getPool, withTransaction } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { getActiveSettings, getSettingsHistory } = require('../services/settingsService');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

// --- Hospitals (FR-01) ---
const hospitalSchema = z.object({
  code: z.string().min(2).max(50),
  name: z.string().min(2).max(200),
  city: z.string().min(2).max(100),
  tier: z.string().min(1).max(50),
  contract_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  contract_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  discount_pct: z.coerce.number().min(0).max(100).default(0),
  tax_pct: z.coerce.number().min(0).max(100).default(0),
  suspended: z.boolean().default(false),
});

router.get('/hospitals', async (req, res, next) => {
  try {
    const [rows] = await getPool().query('SELECT * FROM hospitals ORDER BY id ASC');
    res.json({ hospitals: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/hospitals', async (req, res, next) => {
  try {
    const parsed = hospitalSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const [result] = await getPool().query(
      `INSERT INTO hospitals (code, name, city, tier, contract_start, contract_end, discount_pct, tax_pct, suspended)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.code.trim(), d.name.trim(), d.city.trim(), d.tier.trim(), d.contract_start, d.contract_end, d.discount_pct, d.tax_pct, d.suspended ? 1 : 0]
    );
    const [rows] = await getPool().query('SELECT * FROM hospitals WHERE id = ?', [result.insertId]);
    res.status(201).json({ hospital: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Hospital code already exists' });
    next(err);
  }
});

router.patch('/hospitals/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = hospitalSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const fields = [];
    const params = [];
    for (const [k, v] of Object.entries(d)) {
      if (k === 'suspended') {
        fields.push('suspended = ?');
        params.push(v ? 1 : 0);
      } else {
        fields.push(`${k} = ?`);
        params.push(v);
      }
    }
    if (fields.length === 0) return res.status(400).json({ error: 'No fields to update' });
    params.push(id);
    await getPool().query(`UPDATE hospitals SET ${fields.join(', ')} WHERE id = ?`, params);
    const [rows] = await getPool().query('SELECT * FROM hospitals WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Hospital not found' });
    res.json({ hospital: rows[0] });
  } catch (err) {
    next(err);
  }
});

// --- Members & Policies (FR-03) ---
const createMemberPolicySchema = z.object({
  policy_no: z.string().min(2).max(100),
  policy_type: z.enum(['floater', 'individual']),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  premium_paid: z.boolean().default(true),
  room_rent_pct: z.coerce.number().min(0).max(100).default(1),
  icu_rent_pct: z.coerce.number().min(0).max(100).default(2),
  co_pay_pct: z.coerce.number().min(0).max(100).default(10),
  sum_insured: z.coerce.number().positive(),
  amount_used: z.coerce.number().min(0).default(0),
  member_no: z.string().min(2).max(100),
  name: z.string().min(2).max(150),
  mobile: z.string().min(6).max(30),
  continuity_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  declared_diseases: z.array(z.string()).default([]),
});

router.get('/members', async (req, res, next) => {
  try {
    const [rows] = await getPool().query(
      `SELECT m.*, c.sum_insured, c.amount_used, c.label AS cover_label,
              p.policy_no, p.type AS policy_type, p.start_date, p.end_date, p.premium_paid,
              p.room_rent_pct, p.icu_rent_pct, p.co_pay_pct
       FROM members m
       JOIN covers c ON c.id = m.cover_id
       JOIN policies p ON p.id = c.policy_id
       ORDER BY m.id ASC`
    );
    const [disRows] = await getPool().query('SELECT member_id, diagnosis_code FROM member_diseases');
    const disByMember = {};
    for (const d of disRows) {
      if (!disByMember[d.member_id]) disByMember[d.member_id] = [];
      disByMember[d.member_id].push(d.diagnosis_code);
    }
    res.json({
      members: rows.map((r) => ({ ...r, declared_diseases: disByMember[r.id] || [] })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/members', async (req, res, next) => {
  try {
    const parsed = createMemberPolicySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;

    const created = await withTransaction(async (conn) => {
      // Check if policy exists (to allow adding member to existing floater cover)
      const [existingPol] = await conn.query('SELECT * FROM policies WHERE policy_no = ?', [d.policy_no]);
      let policyId;
      let coverId;

      if (existingPol.length > 0) {
        const pol = existingPol[0];
        policyId = pol.id;
        if (pol.type === 'floater') {
          const [covers] = await conn.query('SELECT id FROM covers WHERE policy_id = ? LIMIT 1', [policyId]);
          coverId = covers[0].id;
        } else {
          const [cRes] = await conn.query(
            'INSERT INTO covers (policy_id, label, sum_insured, amount_used) VALUES (?, ?, ?, ?)',
            [policyId, `${d.name} Cover`, d.sum_insured, d.amount_used]
          );
          coverId = cRes.insertId;
        }
      } else {
        const [pRes] = await conn.query(
          `INSERT INTO policies (policy_no, type, start_date, end_date, premium_paid, room_rent_pct, icu_rent_pct, co_pay_pct)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [d.policy_no, d.policy_type, d.start_date, d.end_date, d.premium_paid ? 1 : 0, d.room_rent_pct, d.icu_rent_pct, d.co_pay_pct]
        );
        policyId = pRes.insertId;
        const [cRes] = await conn.query(
          'INSERT INTO covers (policy_id, label, sum_insured, amount_used) VALUES (?, ?, ?, ?)',
          [policyId, `${d.policy_no} Cover`, d.sum_insured, d.amount_used]
        );
        coverId = cRes.insertId;
      }

      const [mRes] = await conn.query(
        'INSERT INTO members (member_no, cover_id, name, mobile, continuity_date) VALUES (?, ?, ?, ?, ?)',
        [d.member_no, coverId, d.name, d.mobile, d.continuity_date]
      );
      const memberId = mRes.insertId;

      for (const code of d.declared_diseases) {
        await conn.query(
          'INSERT IGNORE INTO member_diseases (member_id, diagnosis_code) VALUES (?, ?)',
          [memberId, code]
        );
      }

      return { id: memberId, policy_id: policyId, cover_id: coverId };
    });

    res.status(201).json(created);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Member number already exists' });
    next(err);
  }
});

// --- Master Lists: diagnosis_codes, procedures, non_payables ---
router.get('/lists', async (req, res, next) => {
  try {
    const pool = getPool();
    const [diagnoses] = await pool.query('SELECT * FROM diagnosis_codes ORDER BY code ASC');
    const [procedures] = await pool.query('SELECT * FROM procedures ORDER BY code ASC');
    const [non_payables] = await pool.query('SELECT * FROM non_payables ORDER BY item_name ASC');
    res.json({ diagnoses, procedures, non_payables });
  } catch (err) {
    next(err);
  }
});

router.post('/lists/diagnoses', async (req, res, next) => {
  try {
    const schema = z.object({
      code: z.string().min(1).max(50),
      name: z.string().min(2).max(200),
      is_specific_disease: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    await getPool().query(
      `INSERT INTO diagnosis_codes (code, name, is_specific_disease) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), is_specific_disease = VALUES(is_specific_disease)`,
      [parsed.data.code.trim(), parsed.data.name.trim(), parsed.data.is_specific_disease ? 1 : 0]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/lists/procedures', async (req, res, next) => {
  try {
    const schema = z.object({
      code: z.string().min(1).max(50),
      name: z.string().min(2).max(200),
      sub_limit: z.coerce.number().positive().nullable().optional(),
      is_day_care: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    await getPool().query(
      `INSERT INTO procedures (code, name, sub_limit, is_day_care) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), sub_limit = VALUES(sub_limit), is_day_care = VALUES(is_day_care)`,
      [parsed.data.code.trim(), parsed.data.name.trim(), parsed.data.sub_limit ?? null, parsed.data.is_day_care ? 1 : 0]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/lists/non-payables', async (req, res, next) => {
  try {
    const schema = z.object({
      item_name: z.string().min(2).max(200),
      category: z.string().max(100).optional().default('Non-Medical'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    await getPool().query(
      'INSERT INTO non_payables (item_name, category) VALUES (?, ?)',
      [parsed.data.item_name.trim(), parsed.data.category]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Non-payable item already exists' });
    next(err);
  }
});

// --- Users ---
router.get('/users', async (req, res, next) => {
  try {
    const [rows] = await getPool().query(
      `SELECT u.id, u.username, u.name, u.role, u.hospital_id, h.name AS hospital_name,
              u.member_id, m.member_no, u.failed_attempts, u.locked_until, u.active, u.created_at
       FROM users u
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       LEFT JOIN members m ON m.id = u.member_id
       ORDER BY u.id ASC`
    );
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const schema = z.object({
      username: z.string().min(3).max(100),
      name: z.string().min(2).max(150),
      role: z.enum(['hospital_desk', 'medical_officer', 'claims_manager', 'member', 'admin']),
      hospital_id: z.coerce.number().int().nullable().optional(),
      member_id: z.coerce.number().int().nullable().optional(),
      password: z.string().min(6),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    if (d.role === 'hospital_desk' && !d.hospital_id) {
      return res.status(400).json({ error: 'hospital_id is required for hospital_desk role' });
    }
    if (d.role === 'member' && !d.member_id) {
      return res.status(400).json({ error: 'member_id is required for member role' });
    }
    const hospitalId = d.role === 'hospital_desk' ? d.hospital_id : null;
    const memberId = d.role === 'member' ? d.member_id : null;
    const hash = await bcrypt.hash(d.password, 10);
    const [resDb] = await getPool().query(
      'INSERT INTO users (username, name, role, hospital_id, member_id, password_hash) VALUES (?, ?, ?, ?, ?, ?)',
      [d.username.trim(), d.name.trim(), d.role, hospitalId, memberId, hash]
    );
    res.status(201).json({ id: resDb.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Username already exists' });
    next(err);
  }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { active, unlock, password } = req.body;
    const updates = [];
    const params = [];
    if (typeof active === 'boolean') {
      updates.push('active = ?');
      params.push(active ? 1 : 0);
    }
    if (unlock === true) {
      updates.push('failed_attempts = 0', 'locked_until = NULL');
    }
    if (typeof password === 'string' && password.length > 0) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters' });
      }
      const hash = await bcrypt.hash(password, 10);
      updates.push('password_hash = ?', 'failed_attempts = 0', 'locked_until = NULL');
      params.push(hash);
    }
    if (updates.length === 0) return res.status(400).json({ error: 'No changes requested' });
    params.push(id);
    await getPool().query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// --- Rule Settings with Change History (X-12) ---
router.get('/settings', async (req, res, next) => {
  try {
    const pool = getPool();
    const active = await getActiveSettings(pool, req.now);
    const history = await getSettingsHistory(pool);
    res.json({ active, history });
  } catch (err) {
    next(err);
  }
});

router.post('/settings', async (req, res, next) => {
  try {
    const schema = z.object({
      setting_key: z.string().min(1).max(100),
      setting_value: z.union([z.string(), z.number()]),
      remark: z.string().max(255).optional().default('Updated via rule settings screen'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    await getPool().query(
      'INSERT INTO settings (setting_key, setting_value, effective_from, changed_by, remark) VALUES (?, ?, NOW(), ?, ?)',
      [d.setting_key.trim(), String(d.setting_value), req.user.id, d.remark]
    );
    const active = await getActiveSettings(getPool(), req.now);
    const history = await getSettingsHistory(getPool());
    res.status(201).json({ active, history });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
