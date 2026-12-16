const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { getPool } = require('../db/pool');
const { getActiveSettings } = require('../services/settingsService');
const { authenticate, getEffectiveNow } = require('../middleware/auth');
const { toMySqlUtc } = require('../rules/time');

const router = express.Router();

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const { username, password } = parsed.data;
    const pool = getPool();
    const now = getEffectiveNow(req);
    const settings = await getActiveSettings(pool, now);
    const maxAttempts = Number(settings.lockout_max_attempts || 5);
    const lockMinutes = Number(settings.lockout_minutes || 15);
    const idleMinutes = Number(settings.session_idle_minutes || 30);

    const [users] = await pool.query(
      `SELECT u.*, h.code AS hospital_code, h.name AS hospital_name
       FROM users u
       LEFT JOIN hospitals h ON h.id = u.hospital_id
       WHERE u.username = ?`,
      [username.trim()]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = users[0];
    if (!user.active) {
      return res.status(403).json({ error: 'Account is disabled' });
    }

    if (user.locked_until && new Date(user.locked_until).getTime() > now.getTime()) {
      return res.status(423).json({
        error: `Account locked due to repeated failed attempts. Try again after ${new Date(user.locked_until).toISOString()}`,
        locked_until: user.locked_until,
      });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      const nextAttempts = (user.failed_attempts || 0) + 1;
      if (nextAttempts >= maxAttempts) {
        const lockedUntil = new Date(now.getTime() + lockMinutes * 60 * 1000);
        await pool.query(
          'UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?',
          [nextAttempts, toMySqlUtc(lockedUntil), user.id]
        );
        return res.status(423).json({
          error: `Account locked for ${lockMinutes} minutes after ${maxAttempts} wrong passwords`,
          locked_until: lockedUntil.toISOString(),
        });
      }
      await pool.query('UPDATE users SET failed_attempts = ? WHERE id = ?', [nextAttempts, user.id]);
      return res.status(401).json({
        error: `Invalid username or password (${maxAttempts - nextAttempts} attempts remaining)`,
      });
    }

    await pool.query(
      'UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?',
      [user.id]
    );

    const sessionId = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(now.getTime() + idleMinutes * 60 * 1000);
    await pool.query(
      'INSERT INTO sessions (id, user_id, last_activity_at, expires_at) VALUES (?, ?, ?, ?)',
      [sessionId, user.id, toMySqlUtc(now), toMySqlUtc(expiresAt)]
    );

    res.cookie('sid', sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: idleMinutes * 60 * 1000,
    });

    return res.json({
      token: sessionId,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        hospital_id: user.hospital_id,
        member_id: user.member_id,
        hospital_code: user.hospital_code,
        hospital_name: user.hospital_name,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await getPool().query('DELETE FROM sessions WHERE id = ?', [req.sessionId]);
    res.clearCookie('sid');
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticate, async (req, res) => {
  return res.json({ user: req.user });
});

module.exports = router;
