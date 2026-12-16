const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const Decimal = require('decimal.js');
const { z } = require('zod');
const { getPool, withTransaction } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { getActiveSettings } = require('../services/settingsService');
const { getMemberCoverContext } = require('../services/coverService');
const {
  generatePreauthNo,
  getPreauthFull,
  sumLines,
  runCalculationForContext,
} = require('../services/preauthService');
const { renderApprovalLetterPdf } = require('../services/pdfService');
const { checkEligibility } = require('../rules/eligibility');
const { validateTransition } = require('../rules/fsm');
const { HEADS } = require('../rules/calculation');
const { toMySqlUtc, toDate, calculateActualDays } = require('../rules/time');
const {
  notifyUsers,
  getHospitalDeskUserIds,
  getRoleUserIds,
  getMemberUserIds,
} = require('../services/notificationService');

const router = express.Router();

const uploadDir = path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').replace(/[^a-zA-Z0-9.]/g, '');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const lineSchema = z.object({
  head: z.enum(HEADS),
  amount: z.coerce.number().min(0),
  non_payable_id: z.coerce.number().int().nullable().optional(),
  description: z.string().max(200).nullable().optional(),
});

const preauthBodySchema = z.object({
  member_id: z.coerce.number().int().positive(),
  hospital_id: z.coerce.number().int().positive().optional(),
  diagnosis_code: z.string().min(1),
  procedure_code: z.string().min(1),
  kind: z.enum(['planned', 'emergency']),
  accident: z.boolean().default(false),
  admission_at: z.string().min(1),
  expected_days: z.coerce.number().int().min(1),
  room_type: z.enum(['ward', 'icu']),
  lines: z.array(lineSchema).min(1),
  submit: z.boolean().optional(),
  remark: z.string().optional(),
});

async function loadRefEntities(conn, { memberId, hospitalId, diagnosisCode, procedureCode, now }) {
  const ctx = await getMemberCoverContext(conn, memberId, { now });
  if (!ctx) return { error: 'Member not found', status: 404 };

  const [hRows] = await conn.query('SELECT * FROM hospitals WHERE id = ?', [hospitalId]);
  if (hRows.length === 0) return { error: 'Hospital not found', status: 404 };

  const [dRows] = await conn.query('SELECT * FROM diagnosis_codes WHERE code = ?', [diagnosisCode]);
  if (dRows.length === 0) return { error: 'Diagnosis code not found', status: 400 };

  const [pRows] = await conn.query('SELECT * FROM procedures WHERE code = ?', [procedureCode]);
  if (pRows.length === 0) return { error: 'Procedure code not found', status: 400 };

  const settings = await getActiveSettings(conn, now);

  return {
    ctx,
    hospital: hRows[0],
    diagnosis: dRows[0],
    procedure: pRows[0],
    settings,
  };
}

// POST /api/eligibility (Staff)
router.post('/eligibility', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const schema = z.object({
      member_id: z.coerce.number().int().positive(),
      hospital_id: z.coerce.number().int().positive().optional(),
      diagnosis_code: z.string().min(1),
      procedure_code: z.string().min(1),
      kind: z.enum(['planned', 'emergency']).default('planned'),
      accident: z.boolean().default(false),
      admission_at: z.string().min(1),
      expected_days: z.coerce.number().int().default(1),
      estimate_total: z.coerce.number().default(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const hospitalId = req.user.role === 'hospital_desk' ? req.user.hospital_id : (d.hospital_id || 1);

    const refs = await loadRefEntities(getPool(), {
      memberId: d.member_id,
      hospitalId,
      diagnosisCode: d.diagnosis_code,
      procedureCode: d.procedure_code,
      now: req.now,
    });
    if (refs.error) return res.status(refs.status).json({ error: refs.error });

    const result = checkEligibility({
      member: refs.ctx.member,
      policy: refs.ctx.policy,
      hospital: refs.hospital,
      diagnosis: refs.diagnosis,
      procedure: refs.procedure,
      request: d,
      settings: refs.settings,
      now: req.now,
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/preview (X-01 & AC-14: pure preview, holds NO money, saves NO records)
router.post('/preauths/preview', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const parsed = preauthBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const hospitalId = req.user.role === 'hospital_desk' ? req.user.hospital_id : (d.hospital_id || 1);

    const refs = await loadRefEntities(getPool(), {
      memberId: d.member_id,
      hospitalId,
      diagnosisCode: d.diagnosis_code,
      procedureCode: d.procedure_code,
      now: req.now,
    });
    if (refs.error) return res.status(refs.status).json({ error: refs.error });

    const estimateTotal = sumLines(d.lines).toFixed(2);
    const eligibility = checkEligibility({
      member: refs.ctx.member,
      policy: refs.ctx.policy,
      hospital: refs.hospital,
      diagnosis: refs.diagnosis,
      procedure: refs.procedure,
      request: { ...d, estimate_total: estimateTotal },
      settings: refs.settings,
      now: req.now,
    });

    const calculation = runCalculationForContext({
      lines: d.lines,
      expectedDays: d.expected_days,
      roomType: d.room_type,
      coverContext: refs.ctx,
      procedureSubLimit: refs.procedure.sub_limit,
      settings: refs.settings,
    });

    const patientShare = new Decimal(calculation.rawTotal)
      .sub(new Decimal(calculation.finalApproved))
      .toFixed(2);

    return res.json({
      indicative: true,
      holds_money: false,
      label: 'Indicative cost preview only — no cover is held until Medical Officer approval',
      eligibility,
      calculation,
      likely_approved_amount: calculation.finalApproved,
      likely_patient_share: patientShare,
      cover_before: refs.ctx.cover,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/preauths
router.get('/preauths', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const pool = getPool();
    const { status, emergency, queue } = req.query;
    const where = ['1=1'];
    const params = [];

    // FR-23: Hospital Desk sees ONLY its own hospital's pre-auths
    if (req.user.role === 'hospital_desk') {
      where.push('pa.hospital_id = ?');
      params.push(req.user.hospital_id);
    }

    if (status) {
      where.push('pa.status = ?');
      params.push(status);
    }
    if (queue === 'pending') {
      where.push("pa.status IN ('Submitted', 'Under review', 'Enhancement pending')");
    }
    if (emergency === '1' || emergency === 'true') {
      where.push("pa.kind = 'emergency'");
    }

    // X-06: Oldest first stays the default for approver queue
    const orderBy = req.user.role === 'medical_officer'
      ? 'ORDER BY COALESCE(pa.submitted_at, pa.created_at) ASC, pa.id ASC'
      : 'ORDER BY pa.created_at DESC, pa.id DESC';

    const [rows] = await pool.query(
      `SELECT pa.*,
              h.code AS hospital_code, h.name AS hospital_name, h.city AS hospital_city,
              m.member_no, m.name AS member_name,
              p.policy_no,
              d.name AS diagnosis_name,
              pr.name AS procedure_name,
              (SELECT v.estimate_total FROM preauth_versions v WHERE v.preauth_id = pa.id ORDER BY v.version_no DESC LIMIT 1) AS latest_estimate_total,
              (SELECT v.approved_amount FROM preauth_versions v WHERE v.preauth_id = pa.id ORDER BY v.version_no DESC LIMIT 1) AS latest_calculated_amount,
              (SELECT v.flagged FROM preauth_versions v WHERE v.preauth_id = pa.id ORDER BY v.version_no DESC LIMIT 1) AS latest_flagged,
              st.status AS settlement_status, st.insurer_pays, st.patient_pays, st.net_payment, st.tax_deducted
       FROM preauths pa
       JOIN hospitals h ON h.id = pa.hospital_id
       JOIN members m ON m.id = pa.member_id
       JOIN covers c ON c.id = m.cover_id
       JOIN policies p ON p.id = c.policy_id
       JOIN diagnosis_codes d ON d.code = pa.diagnosis_code
       JOIN procedures pr ON pr.code = pa.procedure_code
       LEFT JOIN settlements st ON st.preauth_id = pa.id
       WHERE ${where.join(' AND ')}
       ${orderBy}`,
      params
    );

    return res.json({ preauths: rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/preauths/:id
router.get('/preauths/:id', authenticate, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid pre-auth ID' });
    const full = await getPreauthFull(getPool(), id, req.user);
    if (!full) return res.status(404).json({ error: 'Pre-authorization not found' });
    return res.json(full);
  } catch (err) {
    return next(err);
  }
});

async function executeSubmitPreauth(conn, { preauthId, user, now, remark }) {
  const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [preauthId]);
  if (paRows.length === 0) return { error: 'Pre-authorization not found', status: 404 };
  const pa = paRows[0];

  if (user.role === 'hospital_desk' && pa.hospital_id !== user.hospital_id) {
    return { error: 'Pre-authorization not found', status: 404 };
  }

  const fsm = validateTransition({ currentStatus: pa.status, event: 'submit', role: user.role });
  if (!fsm.ok) return { error: fsm.error, status: fsm.status };

  const lines = pa.draft_lines_json ? JSON.parse(pa.draft_lines_json) : [];
  if (lines.length === 0) {
    return { error: 'Estimate lines are required before submission', status: 400 };
  }

  const refs = await loadRefEntities(conn, {
    memberId: pa.member_id,
    hospitalId: pa.hospital_id,
    diagnosisCode: pa.diagnosis_code,
    procedureCode: pa.procedure_code,
    now,
  });
  if (refs.error) return { error: refs.error, status: refs.status };

  const estimateTotal = sumLines(lines).toFixed(2);
  const eligibility = checkEligibility({
    member: refs.ctx.member,
    policy: refs.ctx.policy,
    hospital: refs.hospital,
    diagnosis: refs.diagnosis,
    procedure: refs.procedure,
    request: {
      kind: pa.kind,
      accident: Boolean(pa.accident),
      admission_at: pa.admission_at,
      expected_days: pa.expected_days,
      estimate_total: estimateTotal,
    },
    settings: refs.settings,
    now,
  });

  // FR-08: A request that fails eligibility stays in Draft with every reason shown
  if (!eligibility.eligible) {
    return {
      status: 422,
      body: {
        error: eligibility.failures.map((f) => f.message).join('; '),
        eligible: false,
        failures: eligibility.failures,
        waiting_period_timeline: eligibility.waiting_period_timeline,
        preauth_id: pa.id,
        preauth_status: pa.status,
      },
    };
  }

  // Duplicate check (FR-08): same member & hospital within duplicate_window_days, not rejected
  const dupDays = Number(refs.settings.duplicate_window_days || 7);
  const [dups] = await conn.query(
    `SELECT id, preauth_no, admission_at, status
     FROM preauths
     WHERE member_id = ? AND hospital_id = ? AND id != ?
       AND status NOT IN ('Rejected', 'Rejected (no response)')
       AND ABS(TIMESTAMPDIFF(DAY, admission_at, ?)) <= ?`,
    [pa.member_id, pa.hospital_id, pa.id, toMySqlUtc(pa.admission_at), dupDays]
  );

  const calc = runCalculationForContext({
    lines,
    expectedDays: pa.expected_days,
    roomType: pa.room_type,
    coverContext: refs.ctx,
    procedureSubLimit: refs.procedure.sub_limit,
    settings: refs.settings,
  });

  const slaHours = pa.kind === 'emergency'
    ? Number(refs.settings.emergency_sla_hours || 1)
    : Number(refs.settings.planned_sla_hours || 4);
  const dueAt = new Date(now.getTime() + slaHours * 3600 * 1000);
  const nextVersion = (pa.current_version_no || 0) + 1;

  await conn.query(
    `UPDATE preauths
     SET status = 'Submitted', submitted_at = ?, due_at = ?, current_version_no = ?, sla_breached = 0, warned_75_pct = 0
     WHERE id = ?`,
    [toMySqlUtc(now), toMySqlUtc(dueAt), nextVersion, pa.id]
  );

  const [vRes] = await conn.query(
    `INSERT INTO preauth_versions
     (preauth_id, version_no, stage, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
     VALUES (?, ?, 'submitted', ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      pa.id,
      nextVersion,
      calc.rawTotal,
      calc.finalApproved,
      calc.decisionOutcome,
      JSON.stringify(calc.steps),
      JSON.stringify({
        room_rent_pct: refs.ctx.policy.room_rent_pct,
        icu_rent_pct: refs.ctx.policy.icu_rent_pct,
        co_pay_pct: refs.ctx.policy.co_pay_pct,
        expected_days: pa.expected_days,
        room_type: pa.room_type,
        procedure_sub_limit: refs.procedure.sub_limit,
        ...refs.settings,
      }),
      user.id,
      toMySqlUtc(now),
    ]
  );
  const versionId = vRes.insertId;

  for (const l of lines) {
    await conn.query(
      'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
      [versionId, l.head, Number(l.amount).toFixed(2), l.non_payable_id || null, l.description || null]
    );
  }

  await conn.query(
    `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
     VALUES (?, 'Draft', 'Submitted', 'submit', ?, ?, ?)`,
    [pa.id, user.id, remark || `Submitted ${pa.kind} pre-auth`, toMySqlUtc(now)]
  );

  const moIds = await getRoleUserIds(conn, 'medical_officer');
  await notifyUsers(conn, moIds, {
    preauthId: pa.id,
    type: 'status_change',
    message: `New ${pa.kind} pre-auth ${pa.preauth_no} submitted by ${refs.hospital.name}`,
  });

  return {
    status: 200,
    body: {
      ok: true,
      preauth_id: pa.id,
      preauth_no: pa.preauth_no,
      status: 'Submitted',
      due_at: dueAt.toISOString(),
      calculation: calc,
      duplicate_warnings: dups,
    },
  };
}

// POST /api/preauths (Desk creates Draft; optionally submits immediately)
router.post('/preauths', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const parsed = preauthBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const hospitalId = req.user.hospital_id;

    const result = await withTransaction(async (conn) => {
      const refs = await loadRefEntities(conn, {
        memberId: d.member_id,
        hospitalId,
        diagnosisCode: d.diagnosis_code,
        procedureCode: d.procedure_code,
        now: req.now,
      });
      if (refs.error) return { error: refs.error, status: refs.status };

      const preauthNo = await generatePreauthNo(conn);
      const admUtc = toMySqlUtc(toDate(d.admission_at));
      const [ins] = await conn.query(
        `INSERT INTO preauths
         (preauth_no, member_id, hospital_id, diagnosis_code, procedure_code, kind, accident, admission_at, expected_days, room_type, status, draft_lines_json, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, ?, ?)`,
        [
          preauthNo,
          d.member_id,
          hospitalId,
          d.diagnosis_code,
          d.procedure_code,
          d.kind,
          d.accident ? 1 : 0,
          admUtc,
          d.expected_days,
          d.room_type,
          JSON.stringify(d.lines),
          req.user.id,
          toMySqlUtc(req.now),
        ]
      );
      const preauthId = ins.insertId;

      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, NULL, 'Draft', 'create', ?, 'Draft saved', ?)`,
        [preauthId, req.user.id, toMySqlUtc(req.now)]
      );

      if (d.submit) {
        return await executeSubmitPreauth(conn, {
          preauthId,
          user: req.user,
          now: req.now,
          remark: d.remark,
        });
      }

      const estimateTotal = sumLines(d.lines).toFixed(2);
      const eligibility = checkEligibility({
        member: refs.ctx.member,
        policy: refs.ctx.policy,
        hospital: refs.hospital,
        diagnosis: refs.diagnosis,
        procedure: refs.procedure,
        request: { ...d, estimate_total: estimateTotal },
        settings: refs.settings,
        now: req.now,
      });

      return {
        status: 201,
        body: {
          preauth_id: preauthId,
          preauth_no: preauthNo,
          status: 'Draft',
          eligibility,
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/preauths/:id (Draft only — FR-08)
router.patch('/preauths/:id', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const parsed = preauthBodySchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;

    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM preauths WHERE id = ?', [id]);
    if (rows.length === 0 || rows[0].hospital_id !== req.user.hospital_id) {
      return res.status(404).json({ error: 'Pre-authorization not found' });
    }
    if (rows[0].status !== 'Draft') {
      return res.status(409).json({ error: 'Only Draft pre-authorizations can be edited' });
    }

    const updates = [];
    const params = [];
    if (d.diagnosis_code) { updates.push('diagnosis_code = ?'); params.push(d.diagnosis_code); }
    if (d.procedure_code) { updates.push('procedure_code = ?'); params.push(d.procedure_code); }
    if (d.kind) { updates.push('kind = ?'); params.push(d.kind); }
    if (typeof d.accident === 'boolean') { updates.push('accident = ?'); params.push(d.accident ? 1 : 0); }
    if (d.admission_at) { updates.push('admission_at = ?'); params.push(toMySqlUtc(toDate(d.admission_at))); }
    if (d.expected_days) { updates.push('expected_days = ?'); params.push(d.expected_days); }
    if (d.room_type) { updates.push('room_type = ?'); params.push(d.room_type); }
    if (d.lines) { updates.push('draft_lines_json = ?'); params.push(JSON.stringify(d.lines)); }

    if (updates.length > 0) {
      params.push(id);
      await pool.query(`UPDATE preauths SET ${updates.join(', ')} WHERE id = ?`, params);
    }

    const full = await getPreauthFull(pool, id, req.user);
    return res.json(full);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/submit
router.post('/preauths/:id/submit', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await withTransaction(async (conn) => {
      return await executeSubmitPreauth(conn, {
        preauthId: id,
        user: req.user,
        now: req.now,
        remark: req.body?.remark,
      });
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/open (Medical Officer: Submitted -> Under review)
router.post('/preauths/:id/open', authenticate, requireRole('medical_officer'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0) return { error: 'Pre-authorization not found', status: 404 };
      const pa = rows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'open', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      await conn.query("UPDATE preauths SET status = 'Under review' WHERE id = ?", [id]);
      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Submitted', 'Under review', 'open', ?, ?, ?)`,
        [id, req.user.id, req.body?.remark || 'Opened for medical review', toMySqlUtc(req.now)]
      );

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      await notifyUsers(conn, deskIds, {
        preauthId: id,
        type: 'status_change',
        message: `Pre-auth ${pa.preauth_no} is now Under review`,
      });
      return { status: 200, body: { ok: true, status: 'Under review' } };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/query (Medical Officer: Under review -> Query, min 10-char remark)
router.post('/preauths/:id/query', authenticate, requireRole('medical_officer'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const remark = String(req.body?.remark || '').trim();
    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0) return { error: 'Pre-authorization not found', status: 404 };
      const pa = rows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'query', role: req.user.role, remark });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      await conn.query("UPDATE preauths SET status = 'Query' WHERE id = ?", [id]);
      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Under review', 'Query', 'query', ?, ?, ?)`,
        [id, req.user.id, remark, toMySqlUtc(req.now)]
      );
      await conn.query(
        `INSERT INTO remarks (preauth_id, visibility, body, user_id, created_at)
         VALUES (?, 'visible_to_hospital', ?, ?, ?)`,
        [id, remark, req.user.id, toMySqlUtc(req.now)]
      );

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      await notifyUsers(conn, deskIds, {
        preauthId: id,
        type: 'query',
        message: `Query raised on pre-auth ${pa.preauth_no}: ${remark}`,
      });

      return { status: 200, body: { ok: true, status: 'Query' } };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/reply (Hospital Desk: Query -> Under review)
router.post('/preauths/:id/reply', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const remark = String(req.body?.remark || '').trim();
    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0 || rows[0].hospital_id !== req.user.hospital_id) {
        return { error: 'Pre-authorization not found', status: 404 };
      }
      const pa = rows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'reply', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      await conn.query("UPDATE preauths SET status = 'Under review' WHERE id = ?", [id]);
      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Query', 'Under review', 'reply', ?, ?, ?)`,
        [id, req.user.id, remark || 'Hospital replied to query', toMySqlUtc(req.now)]
      );
      if (remark) {
        await conn.query(
          `INSERT INTO remarks (preauth_id, visibility, body, user_id, created_at)
           VALUES (?, 'visible_to_hospital', ?, ?, ?)`,
          [id, remark, req.user.id, toMySqlUtc(req.now)]
        );
      }

      const moIds = await getRoleUserIds(conn, 'medical_officer');
      await notifyUsers(conn, moIds, {
        preauthId: id,
        type: 'status_change',
        message: `Hospital replied to query on pre-auth ${pa.preauth_no}`,
      });

      return { status: 200, body: { ok: true, status: 'Under review' } };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/approve (Medical Officer: Under review -> Approved)
// Locks cover row FIRST with SELECT ... FOR UPDATE (AC-13, Section 9)
router.post('/preauths/:id/approve', authenticate, requireRole('medical_officer'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const remark = String(req.body?.remark || '').trim();
    const remarkVisibility = req.body?.visibility === 'internal' ? 'internal' : 'visible_to_hospital';

    const result = await withTransaction(async (conn) => {
      // Read member_id first so we lock covers BEFORE preauths consistently to avoid deadlocks
      const [paMeta] = await conn.query('SELECT id, member_id FROM preauths WHERE id = ?', [id]);
      if (paMeta.length === 0) return { error: 'Pre-authorization not found', status: 404 };

      const ctx = await getMemberCoverContext(conn, paMeta[0].member_id, {
        forUpdate: true,
        excludePreauthId: id,
        now: req.now,
      });

      const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      const pa = paRows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'approve', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      const [vRows] = await conn.query(
        'SELECT * FROM preauth_versions WHERE preauth_id = ? ORDER BY version_no DESC LIMIT 1',
        [id]
      );
      if (vRows.length === 0) return { error: 'No submitted estimate version found', status: 400 };
      const latestVer = vRows[0];

      const [lines] = await conn.query('SELECT * FROM estimate_lines WHERE version_id = ?', [latestVer.id]);
      const [procRows] = await conn.query('SELECT * FROM procedures WHERE code = ?', [pa.procedure_code]);
      const settings = await getActiveSettings(conn, req.now);

      const calc = runCalculationForContext({
        lines,
        expectedDays: pa.expected_days,
        roomType: pa.room_type,
        coverContext: ctx,
        procedureSubLimit: procRows[0].sub_limit,
        settings,
      });

      const approvedDec = new Decimal(calc.finalApproved);
      const nextVersion = pa.current_version_no + 1;
      const nowUtc = toMySqlUtc(req.now);
      const slaBreached = pa.due_at && req.now.getTime() > toDate(pa.due_at).getTime() ? 1 : pa.sla_breached;

      if (approvedDec.lte(0)) {
        // Zero available balance -> cannot approve positive amount; reject under FR-09
        await conn.query(
          `UPDATE preauths
           SET status = 'Rejected', decision_outcome = 'rejected', held_amount = 0.00,
               current_version_no = ?, decided_at = ?, sla_breached = ?
           WHERE id = ?`,
          [nextVersion, nowUtc, slaBreached, id]
        );
        const [vIns] = await conn.query(
          `INSERT INTO preauth_versions
           (preauth_id, version_no, stage, parent_version_no, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
           VALUES (?, ?, 'rejected', ?, ?, 0.00, 'rejected', ?, ?, 0, ?, ?)`,
          [
            id,
            nextVersion,
            latestVer.version_no,
            calc.rawTotal,
            JSON.stringify(calc.steps),
            latestVer.settings_used_json,
            req.user.id,
            nowUtc,
          ]
        );
        for (const l of lines) {
          await conn.query(
            'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
            [vIns.insertId, l.head, l.amount, l.non_payable_id, l.description]
          );
        }
        await conn.query(
          `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
           VALUES (?, 'Under review', 'Rejected', 'reject', ?, 'Rejected: zero available cover remaining', ?)`,
          [id, req.user.id, nowUtc]
        );
        return {
          status: 200,
          body: {
            ok: true,
            status: 'Rejected',
            decision_outcome: 'rejected',
            approved_amount: '0.00',
            calculation: calc,
          },
        };
      }

      const balanceAfter = new Decimal(ctx.cover.available).sub(approvedDec).toFixed(2);

      await conn.query(
        `UPDATE preauths
         SET status = 'Approved', decision_outcome = ?, held_amount = ?,
             current_version_no = ?, decided_at = ?, sla_breached = ?
         WHERE id = ?`,
        [calc.decisionOutcome, calc.finalApproved, nextVersion, nowUtc, slaBreached, id]
      );

      const [vIns] = await conn.query(
        `INSERT INTO preauth_versions
         (preauth_id, version_no, stage, parent_version_no, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
         VALUES (?, ?, 'approved', ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          id,
          nextVersion,
          latestVer.version_no,
          calc.rawTotal,
          calc.finalApproved,
          calc.decisionOutcome,
          JSON.stringify(calc.steps),
          JSON.stringify({
            room_rent_pct: ctx.policy.room_rent_pct,
            icu_rent_pct: ctx.policy.icu_rent_pct,
            co_pay_pct: ctx.policy.co_pay_pct,
            expected_days: pa.expected_days,
            room_type: pa.room_type,
            procedure_sub_limit: procRows[0].sub_limit,
            ...settings,
          }),
          req.user.id,
          nowUtc,
        ]
      );
      const versionId = vIns.insertId;

      for (const l of lines) {
        await conn.query(
          'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
          [versionId, l.head, l.amount, l.non_payable_id, l.description]
        );
      }

      await conn.query(
        `INSERT INTO cover_ledger (cover_id, preauth_id, version_id, entry, amount, balance_after, note, created_by, created_at)
         VALUES (?, ?, ?, 'hold', ?, ?, ?, ?, ?)`,
        [
          ctx.cover.id,
          id,
          versionId,
          calc.finalApproved,
          balanceAfter,
          `Initial pre-auth approval (${calc.decisionOutcome})`,
          req.user.id,
          nowUtc,
        ]
      );

      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Under review', 'Approved', 'approve', ?, ?, ?)`,
        [id, req.user.id, remark || `Approved Rs ${calc.finalApproved} (${calc.decisionOutcome})`, nowUtc]
      );

      if (remark) {
        await conn.query(
          `INSERT INTO remarks (preauth_id, visibility, body, user_id, created_at)
           VALUES (?, ?, ?, ?, ?)`,
          [id, remarkVisibility, remark, req.user.id, nowUtc]
        );
      }

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      const memberIds = await getMemberUserIds(conn, pa.member_id);
      await notifyUsers(conn, [...deskIds, ...memberIds], {
        preauthId: id,
        type: 'status_change',
        message: `Pre-auth ${pa.preauth_no} approved for Rs ${calc.finalApproved}`,
      });

      return {
        status: 200,
        body: {
          ok: true,
          status: 'Approved',
          decision_outcome: calc.decisionOutcome,
          approved_amount: calc.finalApproved,
          balance_after: balanceAfter,
          calculation: calc,
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/reject (Medical Officer: Under review -> Rejected, min 10-char remark)
router.post('/preauths/:id/reject', authenticate, requireRole('medical_officer'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const remark = String(req.body?.remark || '').trim();
    const remarkVisibility = req.body?.visibility === 'internal' ? 'internal' : 'visible_to_hospital';

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0) return { error: 'Pre-authorization not found', status: 404 };
      const pa = rows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'reject', role: req.user.role, remark });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      const [vRows] = await conn.query(
        'SELECT * FROM preauth_versions WHERE preauth_id = ? ORDER BY version_no DESC LIMIT 1',
        [id]
      );
      const latestVer = vRows[0];
      const nextVersion = pa.current_version_no + 1;
      const nowUtc = toMySqlUtc(req.now);
      const slaBreached = pa.due_at && req.now.getTime() > toDate(pa.due_at).getTime() ? 1 : pa.sla_breached;

      await conn.query(
        `UPDATE preauths
         SET status = 'Rejected', decision_outcome = 'rejected', held_amount = 0.00,
             current_version_no = ?, decided_at = ?, sla_breached = ?
         WHERE id = ?`,
        [nextVersion, nowUtc, slaBreached, id]
      );

      if (latestVer) {
        const [vIns] = await conn.query(
          `INSERT INTO preauth_versions
           (preauth_id, version_no, stage, parent_version_no, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
           VALUES (?, ?, 'rejected', ?, ?, 0.00, 'rejected', ?, ?, 0, ?, ?)`,
          [
            id,
            nextVersion,
            latestVer.version_no,
            latestVer.estimate_total,
            latestVer.steps_json,
            latestVer.settings_used_json,
            req.user.id,
            nowUtc,
          ]
        );
        const [lines] = await conn.query('SELECT * FROM estimate_lines WHERE version_id = ?', [latestVer.id]);
        for (const l of lines) {
          await conn.query(
            'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
            [vIns.insertId, l.head, l.amount, l.non_payable_id, l.description]
          );
        }
      }

      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Under review', 'Rejected', 'reject', ?, ?, ?)`,
        [id, req.user.id, remark, nowUtc]
      );
      await conn.query(
        `INSERT INTO remarks (preauth_id, visibility, body, user_id, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [id, remarkVisibility, remark, req.user.id, nowUtc]
      );

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      const memberIds = await getMemberUserIds(conn, pa.member_id);
      await notifyUsers(conn, [...deskIds, ...memberIds], {
        preauthId: id,
        type: 'status_change',
        message: `Pre-auth ${pa.preauth_no} was Rejected`,
      });

      return { status: 200, body: { ok: true, status: 'Rejected' } };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/admit (Hospital Desk: Approved -> Admitted)
router.post('/preauths/:id/admit', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const admittedAt = req.body?.admitted_at ? toDate(req.body.admitted_at) : req.now;
    const remark = String(req.body?.remark || 'Patient admitted').trim();

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0 || rows[0].hospital_id !== req.user.hospital_id) {
        return { error: 'Pre-authorization not found', status: 404 };
      }
      const pa = rows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'admit', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      const nowUtc = toMySqlUtc(req.now);
      await conn.query(
        "UPDATE preauths SET status = 'Admitted', admitted_at = ? WHERE id = ?",
        [toMySqlUtc(admittedAt), id]
      );
      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Approved', 'Admitted', 'admit', ?, ?, ?)`,
        [id, req.user.id, remark, nowUtc]
      );

      const memberIds = await getMemberUserIds(conn, pa.member_id);
      await notifyUsers(conn, memberIds, {
        preauthId: id,
        type: 'status_change',
        message: `Admission recorded for pre-auth ${pa.preauth_no}`,
      });

      return { status: 200, body: { ok: true, status: 'Admitted', admitted_at: admittedAt.toISOString() } };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/enhancements (Hospital Desk: Admitted -> Enhancement pending)
router.post('/preauths/:id/enhancements', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      reason: z.string().min(3),
      expected_days: z.coerce.number().int().min(1).optional(),
      lines: z.array(lineSchema).min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0 || rows[0].hospital_id !== req.user.hospital_id) {
        return { error: 'Pre-authorization not found', status: 404 };
      }
      const pa = rows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'request_enhancement', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      const settings = await getActiveSettings(conn, req.now);
      const maxEnh = Number(settings.enhancement_max_count || 5);
      if ((pa.enhancement_count || 0) >= maxEnh) {
        return { error: `Maximum ${maxEnh} enhancement requests allowed per pre-authorization`, status: 422 };
      }

      const [versions] = await conn.query(
        'SELECT * FROM preauth_versions WHERE preauth_id = ? ORDER BY version_no ASC',
        [id]
      );
      const firstVer = versions[0];
      const latestApprovedOrSubmitted = [...versions]
        .reverse()
        .find((v) => ['submitted', 'approved', 'enhancement_approved'].includes(v.stage)) || versions[versions.length - 1];

      const newEstimateTotal = sumLines(d.lines);
      const currentEstimate = new Decimal(latestApprovedOrSubmitted.estimate_total);
      if (newEstimateTotal.lte(currentEstimate)) {
        return {
          error: `Enhancement estimate (Rs ${newEstimateTotal.toFixed(2)}) must be higher than the current estimate (Rs ${currentEstimate.toFixed(2)})`,
          status: 400,
        };
      }

      const firstEstimate = new Decimal(firstVer.estimate_total);
      const flagPct = new Decimal(settings.enhancement_flag_pct || 150).div(100);
      const flagged = newEstimateTotal.gt(firstEstimate.mul(flagPct)) ? 1 : 0;

      const ctx = await getMemberCoverContext(conn, pa.member_id, { excludePreauthId: id, now: req.now });
      const [procRows] = await conn.query('SELECT * FROM procedures WHERE code = ?', [pa.procedure_code]);
      const enhDays = d.expected_days || pa.expected_days;

      const calc = runCalculationForContext({
        lines: d.lines,
        expectedDays: enhDays,
        roomType: pa.room_type,
        coverContext: ctx,
        procedureSubLimit: procRows[0].sub_limit,
        settings,
      });

      const nextVersion = pa.current_version_no + 1;
      const slaHours = pa.kind === 'emergency'
        ? Number(settings.emergency_sla_hours || 1)
        : Number(settings.planned_sla_hours || 4);
      const dueAt = new Date(req.now.getTime() + slaHours * 3600 * 1000);
      const nowUtc = toMySqlUtc(req.now);

      await conn.query(
        `UPDATE preauths
         SET status = 'Enhancement pending',
             current_version_no = ?,
             active_enhancement_version_no = ?,
             enhancement_count = enhancement_count + 1,
             due_at = ?,
             sla_breached = 0,
             warned_75_pct = 0
         WHERE id = ?`,
        [nextVersion, nextVersion, toMySqlUtc(dueAt), id]
      );

      const [vIns] = await conn.query(
        `INSERT INTO preauth_versions
         (preauth_id, version_no, stage, reason, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
         VALUES (?, ?, 'enhancement_requested', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          nextVersion,
          d.reason.trim(),
          calc.rawTotal,
          calc.finalApproved,
          calc.decisionOutcome,
          JSON.stringify(calc.steps),
          JSON.stringify({
            room_rent_pct: ctx.policy.room_rent_pct,
            icu_rent_pct: ctx.policy.icu_rent_pct,
            co_pay_pct: ctx.policy.co_pay_pct,
            expected_days: enhDays,
            room_type: pa.room_type,
            procedure_sub_limit: procRows[0].sub_limit,
            ...settings,
          }),
          flagged,
          req.user.id,
          nowUtc,
        ]
      );
      for (const l of d.lines) {
        await conn.query(
          'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
          [vIns.insertId, l.head, Number(l.amount).toFixed(2), l.non_payable_id || null, l.description || null]
        );
      }

      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Admitted', 'Enhancement pending', 'request_enhancement', ?, ?, ?)`,
        [
          id,
          req.user.id,
          `Enhancement requested to Rs ${calc.rawTotal}${flagged ? ' [FLAGGED >150%]' : ''}: ${d.reason.trim()}`,
          nowUtc,
        ]
      );

      const moIds = await getRoleUserIds(conn, 'medical_officer');
      await notifyUsers(conn, moIds, {
        preauthId: id,
        type: 'status_change',
        message: `Enhancement requested on ${pa.preauth_no} to Rs ${calc.rawTotal}${flagged ? ' (Manual review flagged)' : ''}`,
      });

      return {
        status: 201,
        body: {
          ok: true,
          status: 'Enhancement pending',
          version_no: nextVersion,
          flagged: Boolean(flagged),
          preview_calculation: calc,
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/enhancements/:version/decision (Medical Officer: Enhancement pending -> Admitted)
router.post('/preauths/:id/enhancements/:version/decision', authenticate, requireRole('medical_officer'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const reqVersionNo = Number(req.params.version);
    const schema = z.object({
      decision: z.enum(['approve', 'reject']),
      remark: z.string().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const { decision, remark } = parsed.data;

    const result = await withTransaction(async (conn) => {
      const [paMeta] = await conn.query('SELECT id, member_id FROM preauths WHERE id = ?', [id]);
      if (paMeta.length === 0) return { error: 'Pre-authorization not found', status: 404 };

      const ctx = await getMemberCoverContext(conn, paMeta[0].member_id, {
        forUpdate: true,
        excludePreauthId: id,
        now: req.now,
      });

      const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      const pa = paRows[0];

      const event = decision === 'approve' ? 'enhancement_approve' : 'enhancement_reject';
      const fsm = validateTransition({ currentStatus: pa.status, event, role: req.user.role, remark });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      if (pa.active_enhancement_version_no !== reqVersionNo) {
        return { error: `Enhancement version ${reqVersionNo} is not the active pending enhancement`, status: 409 };
      }

      const [enhRows] = await conn.query(
        'SELECT * FROM preauth_versions WHERE preauth_id = ? AND version_no = ?',
        [id, reqVersionNo]
      );
      if (enhRows.length === 0) return { error: 'Enhancement version not found', status: 404 };
      const enhVer = enhRows[0];
      const enhSettings = JSON.parse(enhVer.settings_used_json || '{}');
      const enhDays = Number(enhSettings.expected_days || pa.expected_days);
      const [lines] = await conn.query('SELECT * FROM estimate_lines WHERE version_id = ?', [enhVer.id]);

      const nextVersion = pa.current_version_no + 1;
      const nowUtc = toMySqlUtc(req.now);
      const slaBreached = pa.due_at && req.now.getTime() > toDate(pa.due_at).getTime() ? 1 : pa.sla_breached;

      if (decision === 'reject') {
        await conn.query(
          `UPDATE preauths
           SET status = 'Admitted', current_version_no = ?, active_enhancement_version_no = NULL, sla_breached = ?
           WHERE id = ?`,
          [nextVersion, slaBreached, id]
        );
        const [vIns] = await conn.query(
          `INSERT INTO preauth_versions
           (preauth_id, version_no, stage, parent_version_no, reason, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
           VALUES (?, ?, 'enhancement_rejected', ?, ?, ?, ?, 'rejected', ?, ?, ?, ?, ?)`,
          [
            id,
            nextVersion,
            reqVersionNo,
            enhVer.reason,
            enhVer.estimate_total,
            pa.held_amount,
            enhVer.steps_json,
            enhVer.settings_used_json,
            enhVer.flagged,
            req.user.id,
            nowUtc,
          ]
        );
        for (const l of lines) {
          await conn.query(
            'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
            [vIns.insertId, l.head, l.amount, l.non_payable_id, l.description]
          );
        }
        await conn.query(
          `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
           VALUES (?, 'Enhancement pending', 'Admitted', 'enhancement_reject', ?, ?, ?)`,
          [id, req.user.id, `Enhancement rejected (previous approval Rs ${pa.held_amount} retained): ${remark.trim()}`, nowUtc]
        );
        await conn.query(
          `INSERT INTO remarks (preauth_id, visibility, body, user_id, created_at)
           VALUES (?, 'visible_to_hospital', ?, ?, ?)`,
          [id, remark.trim(), req.user.id, nowUtc]
        );

        const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
        await notifyUsers(conn, deskIds, {
          preauthId: id,
          type: 'status_change',
          message: `Enhancement v${reqVersionNo} rejected on ${pa.preauth_no}; earlier Rs ${pa.held_amount} remains approved`,
        });

        return {
          status: 200,
          body: {
            ok: true,
            status: 'Admitted',
            decision: 'rejected',
            held_amount: Number(pa.held_amount).toFixed(2),
          },
        };
      }

      // Approve enhancement: recalculate against locked cover available (hold replaced, not added!)
      const [procRows] = await conn.query('SELECT * FROM procedures WHERE code = ?', [pa.procedure_code]);
      const settings = await getActiveSettings(conn, req.now);
      const calc = runCalculationForContext({
        lines,
        expectedDays: enhDays,
        roomType: pa.room_type,
        coverContext: ctx,
        procedureSubLimit: procRows[0].sub_limit,
        settings,
      });

      const oldHeld = new Decimal(pa.held_amount || 0);
      const newHeld = new Decimal(calc.finalApproved);
      const balanceAfter = new Decimal(ctx.cover.available).sub(newHeld).toFixed(2);

      await conn.query(
        `UPDATE preauths
         SET status = 'Admitted', held_amount = ?, expected_days = ?, decision_outcome = ?,
             current_version_no = ?, active_enhancement_version_no = NULL, sla_breached = ?
         WHERE id = ?`,
        [calc.finalApproved, enhDays, calc.decisionOutcome, nextVersion, slaBreached, id]
      );

      const [vIns] = await conn.query(
        `INSERT INTO preauth_versions
         (preauth_id, version_no, stage, parent_version_no, reason, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by, created_at)
         VALUES (?, ?, 'enhancement_approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          nextVersion,
          reqVersionNo,
          enhVer.reason,
          calc.rawTotal,
          calc.finalApproved,
          calc.decisionOutcome,
          JSON.stringify(calc.steps),
          enhVer.settings_used_json,
          enhVer.flagged,
          req.user.id,
          nowUtc,
        ]
      );
      const versionId = vIns.insertId;
      for (const l of lines) {
        await conn.query(
          'INSERT INTO estimate_lines (version_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
          [versionId, l.head, l.amount, l.non_payable_id, l.description]
        );
      }

      // Replace hold in cover_ledger
      if (oldHeld.gt(0)) {
        await conn.query(
          `INSERT INTO cover_ledger (cover_id, preauth_id, version_id, entry, amount, balance_after, note, created_by, created_at)
           VALUES (?, ?, ?, 'release', ?, ?, ?, ?, ?)`,
          [ctx.cover.id, id, versionId, oldHeld.toFixed(2), ctx.cover.available, 'Previous hold released for enhancement replacement', req.user.id, nowUtc]
        );
      }
      await conn.query(
        `INSERT INTO cover_ledger (cover_id, preauth_id, version_id, entry, amount, balance_after, note, created_by, created_at)
         VALUES (?, ?, ?, 'hold', ?, ?, ?, ?, ?)`,
        [
          ctx.cover.id,
          id,
          versionId,
          calc.finalApproved,
          balanceAfter,
          `Enhancement approved (change ${newHeld.sub(oldHeld).toFixed(2)})`,
          req.user.id,
          nowUtc,
        ]
      );

      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Enhancement pending', 'Admitted', 'enhancement_approve', ?, ?, ?)`,
        [id, req.user.id, remark.trim() || `Enhancement approved at Rs ${calc.finalApproved}`, nowUtc]
      );

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      const memberIds = await getMemberUserIds(conn, pa.member_id);
      await notifyUsers(conn, [...deskIds, ...memberIds], {
        preauthId: id,
        type: 'status_change',
        message: `Enhancement approved on ${pa.preauth_no} for Rs ${calc.finalApproved}`,
      });

      return {
        status: 200,
        body: {
          ok: true,
          status: 'Admitted',
          decision: 'approved',
          approved_amount: calc.finalApproved,
          balance_after: balanceAfter,
          flagged: Boolean(enhVer.flagged),
          calculation: calc,
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/discharge (Hospital Desk: Admitted -> Discharged)
router.post('/preauths/:id/discharge', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      discharged_at: z.string().min(1),
      discharge_type: z.enum(['normal', 'dama', 'lama', 'death', 'transfer']).default('normal'),
      remark: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0 || rows[0].hospital_id !== req.user.hospital_id) {
        return { error: 'Pre-authorization not found', status: 404 };
      }
      const pa = rows[0];

      // FR-17 explicit guard: Discharge blocked while enhancement is pending
      if (pa.status === 'Enhancement pending') {
        return { error: 'Discharge is blocked while an enhancement is pending', status: 409 };
      }

      const fsm = validateTransition({ currentStatus: pa.status, event: 'discharge', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      const admissionTime = pa.admitted_at || pa.admission_at;
      const dischargedDate = toDate(d.discharged_at);
      const daysInfo = calculateActualDays(admissionTime, dischargedDate);
      if (!daysInfo.valid) {
        return { error: 'Discharge time must be after admission time (BR-13)', status: 400 };
      }

      const settings = await getActiveSettings(conn, req.now);
      const warnPct = Number(settings.stay_overrun_warn_pct || 20);
      const stayWarning = daysInfo.actualDays > pa.expected_days * (1 + warnPct / 100) ? 1 : 0;

      const [procRows] = await conn.query('SELECT is_day_care FROM procedures WHERE code = ?', [pa.procedure_code]);
      const under24hFlag = !procRows[0].is_day_care && daysInfo.under24h ? 1 : 0;

      await conn.query(
        `INSERT INTO discharges (preauth_id, discharged_at, discharge_type, actual_days, stay_warning, under_24h_flag, entered_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, toMySqlUtc(dischargedDate), d.discharge_type, daysInfo.actualDays, stayWarning, under24hFlag, req.user.id, toMySqlUtc(req.now)]
      );
      await conn.query("UPDATE preauths SET status = 'Discharged' WHERE id = ?", [id]);
      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Admitted', 'Discharged', 'discharge', ?, ?, ?)`,
        [
          id,
          req.user.id,
          d.remark || `Discharged (${d.discharge_type}), actual stay ${daysInfo.actualDays} day(s)`,
          toMySqlUtc(req.now),
        ]
      );

      const cmIds = await getRoleUserIds(conn, 'claims_manager');
      await notifyUsers(conn, cmIds, {
        preauthId: id,
        type: 'status_change',
        message: `Pre-auth ${pa.preauth_no} discharged (${daysInfo.actualDays} day(s)); awaiting final bill`,
      });

      return {
        status: 200,
        body: {
          ok: true,
          status: 'Discharged',
          actual_days: daysInfo.actualDays,
          stay_warning: Boolean(stayWarning),
          stay_warning_message: stayWarning
            ? `Stay exceeded expected ${pa.expected_days} day(s) by >${warnPct}% (actual ${daysInfo.actualDays} days) — consider raising an enhancement before billing`
            : null,
          under_24h_flag: Boolean(under24hFlag),
        },
      };
    });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/final-bill (Hospital Desk: submits final bill while Discharged)
router.post('/preauths/:id/final-bill', authenticate, requireRole('hospital_desk'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      lines: z.array(lineSchema).min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0 || rows[0].hospital_id !== req.user.hospital_id) {
        return { error: 'Pre-authorization not found', status: 404 };
      }
      const pa = rows[0];
      if (pa.status !== 'Discharged') {
        return { error: 'Final bill can only be submitted when status is Discharged', status: 409 };
      }
      const [existing] = await conn.query('SELECT id FROM final_bills WHERE preauth_id = ?', [id]);
      if (existing.length > 0) {
        return { error: 'Final bill has already been submitted for this pre-authorization', status: 409 };
      }

      const [hospRows] = await conn.query('SELECT * FROM hospitals WHERE id = ?', [pa.hospital_id]);
      const [disRows] = await conn.query('SELECT * FROM discharges WHERE preauth_id = ?', [id]);
      const [procRows] = await conn.query('SELECT * FROM procedures WHERE code = ?', [pa.procedure_code]);
      const ctx = await getMemberCoverContext(conn, pa.member_id, { excludePreauthId: id, now: req.now });
      const settings = await getActiveSettings(conn, req.now);

      const calc = runCalculationForContext({
        lines: parsed.data.lines,
        expectedDays: disRows[0].actual_days,
        roomType: pa.room_type,
        coverContext: ctx,
        procedureSubLimit: procRows[0].sub_limit,
        settings,
        hospitalDiscountPct: hospRows[0].discount_pct,
        taxPct: hospRows[0].tax_pct,
        lastApprovedAmount: pa.held_amount,
        isFinalBill: true,
      });

      const [fbIns] = await conn.query(
        `INSERT INTO final_bills (preauth_id, billed_total, discounted_total, discount_pct_applied, entered_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, calc.rawTotal, calc.discountedTotal, hospRows[0].discount_pct, req.user.id, toMySqlUtc(req.now)]
      );
      for (const l of parsed.data.lines) {
        await conn.query(
          'INSERT INTO bill_lines (final_bill_id, head, amount, non_payable_id, description) VALUES (?, ?, ?, ?, ?)',
          [fbIns.insertId, l.head, Number(l.amount).toFixed(2), l.non_payable_id || null, l.description || null]
        );
      }

      const cmIds = await getRoleUserIds(conn, 'claims_manager');
      await notifyUsers(conn, cmIds, {
        preauthId: id,
        type: 'final_bill',
        message: `Final bill of Rs ${calc.rawTotal} submitted for ${pa.preauth_no}; ready for settlement preparation`,
      });

      return {
        status: 201,
        body: {
          ok: true,
          final_bill_id: fbIns.insertId,
          billed_total: calc.rawTotal,
          settlement_preview: calc,
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/remarks (Desk and back office — insert-only, FR-13, BR-17)
router.post('/preauths/:id/remarks', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      body: z.string().min(1),
      visibility: z.enum(['internal', 'visible_to_hospital']).default('visible_to_hospital'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const pool = getPool();
    const [rows] = await pool.query('SELECT * FROM preauths WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Pre-authorization not found' });
    const pa = rows[0];

    if (req.user.role === 'hospital_desk' && pa.hospital_id !== req.user.hospital_id) {
      return res.status(404).json({ error: 'Pre-authorization not found' });
    }

    // Hospital desk cannot create internal remarks
    const visibility = req.user.role === 'hospital_desk' ? 'visible_to_hospital' : parsed.data.visibility;

    const [ins] = await pool.query(
      'INSERT INTO remarks (preauth_id, visibility, body, user_id, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, visibility, parsed.data.body.trim(), req.user.id, toMySqlUtc(req.now)]
    );

    // AC-15: Internal remark added with notifications on -> Hospital user receives NO remark text (in fact no notification to hospital for internal remarks!)
    if (visibility === 'visible_to_hospital') {
      if (req.user.role === 'hospital_desk') {
        const moIds = await getRoleUserIds(pool, 'medical_officer');
        await notifyUsers(pool, moIds, {
          preauthId: id,
          type: 'remark',
          message: `Hospital added a remark on ${pa.preauth_no}`,
        });
      } else {
        const deskIds = await getHospitalDeskUserIds(pool, pa.hospital_id);
        await notifyUsers(pool, deskIds, {
          preauthId: id,
          type: 'remark',
          message: `New remark on pre-auth ${pa.preauth_no}: ${parsed.data.body.trim().slice(0, 120)}`,
        });
      }
    }

    return res.status(201).json({ id: ins.insertId, visibility, body: parsed.data.body.trim() });
  } catch (err) {
    return next(err);
  }
});

// POST /api/preauths/:id/attachments (X-07: never deleted; hospital restricted)
router.post('/preauths/:id/attachments', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), upload.single('file'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!req.file) return res.status(400).json({ error: 'File is required' });
    const stage = ['preauth', 'query_reply', 'enhancement', 'discharge', 'final_bill'].includes(req.body?.stage)
      ? req.body.stage
      : 'preauth';

    const pool = getPool();
    const [rows] = await pool.query('SELECT id, hospital_id FROM preauths WHERE id = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Pre-authorization not found' });
    if (req.user.role === 'hospital_desk' && rows[0].hospital_id !== req.user.hospital_id) {
      return res.status(404).json({ error: 'Pre-authorization not found' });
    }

    const [ins] = await pool.query(
      `INSERT INTO attachments (preauth_id, stage, original_name, stored_name, file_path, mime_type, size_bytes, uploaded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        stage,
        req.file.originalname,
        req.file.filename,
        req.file.filename,
        req.file.mimetype,
        req.file.size,
        req.user.id,
        toMySqlUtc(req.now),
      ]
    );

    return res.status(201).json({
      attachment: {
        id: ins.insertId,
        preauth_id: id,
        stage,
        original_name: req.file.originalname,
        mime_type: req.file.mimetype,
        size_bytes: req.file.size,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/preauths/:id/attachments/:attId
router.get('/preauths/:id/attachments/:attId', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const attId = Number(req.params.attId);
    const pool = getPool();
    const [rows] = await pool.query(
      `SELECT a.*, pa.hospital_id
       FROM attachments a
       JOIN preauths pa ON pa.id = a.preauth_id
       WHERE a.id = ? AND a.preauth_id = ?`,
      [attId, id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Attachment not found' });
    if (req.user.role === 'hospital_desk' && rows[0].hospital_id !== req.user.hospital_id) {
      return res.status(404).json({ error: 'Attachment not found' });
    }

    const fullPath = path.join(uploadDir, path.basename(rows[0].file_path));
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'File missing on disk' });
    res.setHeader('Content-Disposition', `inline; filename="${rows[0].original_name.replace(/"/g, '')}"`);
    res.setHeader('Content-Type', rows[0].mime_type || 'application/octet-stream');
    return res.sendFile(fullPath);
  } catch (err) {
    return next(err);
  }
});

// GET /api/preauths/:id/approval-letter.pdf (X-10)
router.get('/preauths/:id/approval-letter.pdf', authenticate, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const full = await getPreauthFull(getPool(), id, req.user);
    if (!full) return res.status(404).json({ error: 'Pre-authorization not found' });

    const approvedVer = [...full.versions]
      .reverse()
      .find((v) => ['approved', 'enhancement_approved'].includes(v.stage));
    if (!approvedVer) {
      return res.status(400).json({ error: 'No approved authorization version exists yet' });
    }

    const pdfBuffer = await renderApprovalLetterPdf(full.preauth, approvedVer, approvedVer.lines || []);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="approval-${full.preauth.preauth_no}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
