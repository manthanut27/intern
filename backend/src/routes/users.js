const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { getPool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('hospital_desk'));

const createHospitalUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(100, 'Username must be at most 100 characters')
    .regex(/^\S+$/, 'Username cannot contain spaces'),
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(150, 'Full name must be at most 150 characters'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.string().optional(),
  hospital_id: z.coerce.number().int().nullable().optional(),
});

router.get('/', async (req, res, next) => {
  try {
    if (!req.user.hospital_id) {
      return res.status(403).json({ error: 'Hospital assignment required' });
    }

    const [rows] = await getPool().query(
      `SELECT u.id, u.username, u.name, u.role, u.hospital_id, h.name AS hospital_name,
              u.active, u.created_at
       FROM users u
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       WHERE u.hospital_id = ? AND u.role = 'hospital_desk'
       ORDER BY u.id DESC`,
      [req.user.hospital_id]
    );

    return res.json({ users: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (!req.user.hospital_id) {
      return res.status(403).json({ error: 'Hospital assignment required' });
    }

    const parsed = createHospitalUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const d = parsed.data;

    // Prevent privilege escalation or cross-hospital user creation
    if (d.role && d.role.toLowerCase() !== 'hospital_desk') {
      return res.status(403).json({ error: 'Hospital Desk can only create Hospital Desk accounts' });
    }
    if (d.hospital_id !== undefined && d.hospital_id !== null && d.hospital_id !== req.user.hospital_id) {
      return res.status(403).json({ error: 'Cannot create users for another hospital' });
    }

    const hash = await bcrypt.hash(d.password, 10);
    const [resDb] = await getPool().query(
      `INSERT INTO users (username, name, role, hospital_id, member_id, password_hash)
       VALUES (?, ?, 'hospital_desk', ?, NULL, ?)`,
      [d.username, d.name, req.user.hospital_id, hash]
    );

    const [rows] = await getPool().query(
      `SELECT u.id, u.username, u.name, u.role, u.hospital_id, h.name AS hospital_name,
              u.active, u.created_at
       FROM users u
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       WHERE u.id = ?`,
      [resDb.insertId]
    );

    return res.status(201).json({ user: rows[0] });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    return next(err);
  }
});

module.exports = router;
