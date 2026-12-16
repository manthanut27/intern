const express = require('express');
const Decimal = require('decimal.js');
const { z } = require('zod');
const { getPool, withTransaction } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { getActiveSettings } = require('../services/settingsService');
const { getMemberCoverContext } = require('../services/coverService');
const { runCalculationForContext, getPreauthFull } = require('../services/preauthService');
const { renderSettlementSheetPdf } = require('../services/pdfService');
const { validateTransition } = require('../rules/fsm');
const { toMySqlUtc, toIstDateString } = require('../rules/time');
const {
  notifyUsers,
  getHospitalDeskUserIds,
  getMemberUserIds,
} = require('../services/notificationService');

const router = express.Router();

async function resolvePreauthForSettlement(conn, idParam) {
  const numId = Number(idParam);
  // Treat :id as preauth_id primarily (matching POST /settlements/:id/prepare)
  const [byPa] = await conn.query('SELECT * FROM preauths WHERE id = ?', [numId]);
  if (byPa.length > 0) return byPa[0];
  // Fallback if caller passed settlement.id
  const [bySet] = await conn.query(
    'SELECT pa.* FROM settlements s JOIN preauths pa ON pa.id = s.preauth_id WHERE s.id = ?',
    [numId]
  );
  return bySet[0] || null;
}

// POST /api/settlements/:id/prepare (Claims Manager)
router.post('/settlements/:id/prepare', authenticate, requireRole('claims_manager'), async (req, res, next) => {
  try {
    const preauthId = Number(req.params.id);
    const result = await withTransaction(async (conn) => {
      const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [preauthId]);
      if (paRows.length === 0) return { error: 'Pre-authorization not found', status: 404 };
      const pa = paRows[0];

      if (pa.status !== 'Discharged') {
        return { error: `Cannot prepare settlement when status is '${pa.status}' (must be Discharged)`, status: 409 };
      }

      const [existing] = await conn.query('SELECT id FROM settlements WHERE preauth_id = ?', [preauthId]);
      if (existing.length > 0) {
        return { error: 'Settlement sheet already prepared for this pre-authorization', status: 409 };
      }

      const [fbRows] = await conn.query('SELECT * FROM final_bills WHERE preauth_id = ?', [preauthId]);
      if (fbRows.length === 0) {
        return { error: 'Hospital must submit the final bill before preparing settlement', status: 400 };
      }
      const fb = fbRows[0];
      const [billLines] = await conn.query('SELECT * FROM bill_lines WHERE final_bill_id = ?', [fb.id]);
      const [disRows] = await conn.query('SELECT * FROM discharges WHERE preauth_id = ?', [preauthId]);
      const [hospRows] = await conn.query('SELECT * FROM hospitals WHERE id = ?', [pa.hospital_id]);
      const [procRows] = await conn.query('SELECT * FROM procedures WHERE code = ?', [pa.procedure_code]);

      const ctx = await getMemberCoverContext(conn, pa.member_id, { excludePreauthId: preauthId, now: req.now });
      const settings = await getActiveSettings(conn, req.now);

      const calc = runCalculationForContext({
        lines: billLines,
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

      const insurerPaysDec = new Decimal(calc.insurerPays);
      const holdReleasedDec = Decimal.max(new Decimal(pa.held_amount).sub(insurerPaysDec), 0);
      const threshold = new Decimal(settings.dual_approval_threshold || 100000);
      const requiresSecondApprover = insurerPaysDec.gt(threshold) ? 1 : 0;
      const shortStayFlag = disRows[0].under_24h_flag ? 1 : 0;
      const nowUtc = toMySqlUtc(req.now);

      const [ins] = await conn.query(
        `INSERT INTO settlements
         (preauth_id, final_bill_id, billed_total, admissible_amount, insurer_pays, tax_pct_applied,
          tax_deducted, net_payment, patient_pays, hold_released, steps_json, settings_used_json,
          short_stay_flag, requires_second_approver, status, prepared_by, prepared_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'prepared', ?, ?)`,
        [
          preauthId,
          fb.id,
          calc.rawTotal,
          calc.admissibleBeforeCap,
          calc.insurerPays,
          hospRows[0].tax_pct,
          calc.taxDeducted,
          calc.netPayment,
          calc.patientPays,
          holdReleasedDec.toFixed(2),
          JSON.stringify(calc.steps),
          JSON.stringify({
            discount_pct: hospRows[0].discount_pct,
            tax_pct: hospRows[0].tax_pct,
            actual_days: disRows[0].actual_days,
            last_approved_amount: pa.held_amount,
            ...settings,
          }),
          shortStayFlag,
          requiresSecondApprover,
          req.user.id,
          nowUtc,
        ]
      );

      const [setRows] = await conn.query('SELECT * FROM settlements WHERE id = ?', [ins.insertId]);
      return {
        status: 201,
        body: {
          ok: true,
          settlement: {
            ...setRows[0],
            steps: calc.steps,
          },
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/settlements/:id/approve (Claims Manager — FR-19 dual approval > Rs 1,00,000 before tax)
router.post('/settlements/:id/approve', authenticate, requireRole('claims_manager'), async (req, res, next) => {
  try {
    const result = await withTransaction(async (conn) => {
      const metaPa = await resolvePreauthForSettlement(conn, req.params.id);
      if (!metaPa) return { error: 'Settlement / Pre-authorization not found', status: 404 };

      // Lock cover first
      const ctx = await getMemberCoverContext(conn, metaPa.member_id, {
        forUpdate: true,
        excludePreauthId: metaPa.id,
        now: req.now,
      });

      const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [metaPa.id]);
      const pa = paRows[0];

      const fsm = validateTransition({ currentStatus: pa.status, event: 'settle', role: req.user.role });
      if (!fsm.ok) return { error: fsm.error, status: fsm.status };

      const [setRows] = await conn.query('SELECT * FROM settlements WHERE preauth_id = ? FOR UPDATE', [pa.id]);
      if (setRows.length === 0) return { error: 'Settlement sheet has not been prepared yet', status: 400 };
      const settlement = setRows[0];

      if (settlement.status === 'approved') {
        return { error: 'Settlement is already approved', status: 409 };
      }

      // FR-19: Above Rs 1,00,000 (insurer payment before tax) needs a second Claims Manager
      if (settlement.requires_second_approver && settlement.prepared_by === req.user.id) {
        return {
          error: 'Second approver required: a different Claims Manager must approve settlements above Rs 1,00,000',
          status: 403,
        };
      }

      const insurerPaysDec = new Decimal(settlement.insurer_pays);
      const newUsed = new Decimal(ctx.cover.amount_used).add(insurerPaysDec);
      const newAvailable = Decimal.max(
        new Decimal(ctx.cover.available).sub(insurerPaysDec),
        0
      );
      const nowUtc = toMySqlUtc(req.now);

      await conn.query('UPDATE covers SET amount_used = ? WHERE id = ?', [newUsed.toFixed(2), ctx.cover.id]);
      await conn.query("UPDATE preauths SET status = 'Settled', held_amount = 0.00 WHERE id = ?", [pa.id]);
      await conn.query(
        "UPDATE settlements SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?",
        [req.user.id, nowUtc, settlement.id]
      );

      // BR-15: Release unused hold and record actual use in cover_ledger
      if (new Decimal(settlement.hold_released).gt(0)) {
        await conn.query(
          `INSERT INTO cover_ledger (cover_id, preauth_id, entry, amount, balance_after, note, created_by, created_at)
           VALUES (?, ?, 'release', ?, ?, ?, ?, ?)`,
          [
            ctx.cover.id,
            pa.id,
            settlement.hold_released,
            newAvailable.toFixed(2),
            'Unused hold released at settlement approval',
            req.user.id,
            nowUtc,
          ]
        );
      }
      await conn.query(
        `INSERT INTO cover_ledger (cover_id, preauth_id, entry, amount, balance_after, note, created_by, created_at)
         VALUES (?, ?, 'use', ?, ?, ?, ?, ?)`,
        [
          ctx.cover.id,
          pa.id,
          insurerPaysDec.toFixed(2),
          newAvailable.toFixed(2),
          'Final settled insurer share added to amount used',
          req.user.id,
          nowUtc,
        ]
      );

      await conn.query(
        `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
         VALUES (?, 'Discharged', 'Settled', 'settle', ?, ?, ?)`,
        [
          pa.id,
          req.user.id,
          req.body?.remark || `Settlement approved: Insurer Rs ${settlement.insurer_pays}, Patient Rs ${settlement.patient_pays}, Released Rs ${settlement.hold_released}`,
          nowUtc,
        ]
      );

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      const memberIds = await getMemberUserIds(conn, pa.member_id);
      await notifyUsers(conn, [...deskIds, ...memberIds], {
        preauthId: pa.id,
        type: 'settlement',
        message: `Settlement approved for ${pa.preauth_no}: Insurer Rs ${settlement.insurer_pays}, Patient Rs ${settlement.patient_pays}`,
      });

      return {
        status: 200,
        body: {
          ok: true,
          status: 'Settled',
          settlement_status: 'approved',
          insurer_pays: settlement.insurer_pays,
          patient_pays: settlement.patient_pays,
          hold_released: settlement.hold_released,
          net_payment: settlement.net_payment,
          tax_deducted: settlement.tax_deducted,
          cover_amount_used: newUsed.toFixed(2),
          cover_available_after: newAvailable.toFixed(2),
        },
      };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result.body);
  } catch (err) {
    return next(err);
  }
});

// POST /api/settlements/:id/payments (Claims Manager — BR-16, AC-10)
router.post('/settlements/:id/payments', authenticate, requireRole('claims_manager'), async (req, res, next) => {
  try {
    const schema = z.object({
      mode: z.enum(['NEFT', 'RTGS', 'IMPS', 'Cheque', 'UPI']),
      reference_no: z.string().min(3).max(100),
      paid_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
    const d = parsed.data;
    const refNo = d.reference_no.trim();
    const paidOn = d.paid_on || toIstDateString(req.now);

    const result = await withTransaction(async (conn) => {
      const metaPa = await resolvePreauthForSettlement(conn, req.params.id);
      if (!metaPa) return { error: 'Settlement / Pre-authorization not found', status: 404 };

      const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ? FOR UPDATE', [metaPa.id]);
      const pa = paRows[0];

      const [setRows] = await conn.query('SELECT * FROM settlements WHERE preauth_id = ? FOR UPDATE', [pa.id]);
      if (setRows.length === 0) return { error: 'Settlement not found', status: 404 };
      const settlement = setRows[0];

      if (settlement.status !== 'approved') {
        return { error: 'Settlement must be approved before recording payment', status: 409 };
      }
      if (!['Settled', 'Paid'].includes(pa.status)) {
        return { error: `Cannot record payment from status '${pa.status}'`, status: 409 };
      }

      // BR-16: Only one active (un-reversed) payment per settlement
      const [activePay] = await conn.query(
        `SELECT p.id FROM payments p
         WHERE p.settlement_id = ? AND p.kind = 'payment'
           AND NOT EXISTS (SELECT 1 FROM payments r WHERE r.reverses_id = p.id)`,
        [settlement.id]
      );
      if (activePay.length > 0) {
        return {
          error: 'Refused: Only one active payment is allowed per approved settlement (BR-16). Reverse the wrong payment first.',
          status: 409,
        };
      }

      // BR-16: No reused reference number across any payment/reversal
      const [dupRef] = await conn.query('SELECT id FROM payments WHERE reference_no = ?', [refNo]);
      if (dupRef.length > 0) {
        return { error: `Refused: Reference number '${refNo}' has already been used (BR-16)`, status: 409 };
      }

      const nowUtc = toMySqlUtc(req.now);
      const [pIns] = await conn.query(
        `INSERT INTO payments (settlement_id, kind, mode, reference_no, amount, paid_on, recorded_by, created_at)
         VALUES (?, 'payment', ?, ?, ?, ?, ?, ?)`,
        [settlement.id, d.mode, refNo, settlement.net_payment, paidOn, req.user.id, nowUtc]
      );

      if (pa.status === 'Settled') {
        await conn.query("UPDATE preauths SET status = 'Paid' WHERE id = ?", [pa.id]);
        await conn.query(
          `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
           VALUES (?, 'Settled', 'Paid', 'record_payment', ?, ?, ?)`,
          [pa.id, req.user.id, `Payment recorded: ${d.mode} ${refNo} (Rs ${settlement.net_payment})`, nowUtc]
        );
      } else {
        await conn.query(
          `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark, created_at)
           VALUES (?, 'Paid', 'Paid', 'record_payment_replacement', ?, ?, ?)`,
          [pa.id, req.user.id, `Replacement payment recorded: ${d.mode} ${refNo} (Rs ${settlement.net_payment})`, nowUtc]
        );
      }

      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      await notifyUsers(conn, deskIds, {
        preauthId: pa.id,
        type: 'payment',
        message: `Payment of Rs ${settlement.net_payment} recorded for ${pa.preauth_no} (${d.mode} ${refNo})`,
      });

      const [pRow] = await conn.query('SELECT * FROM payments WHERE id = ?', [pIns.insertId]);
      return { status: 201, body: { ok: true, status: 'Paid', payment: pRow[0] } };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Refused: Reference number cannot be reused (BR-16)' });
    }
    return next(err);
  }
});

// POST /api/payments/:id/reverse (Claims Manager — FR-20, BR-16, Open Question 5)
router.post('/payments/:id/reverse', authenticate, requireRole('claims_manager'), async (req, res, next) => {
  try {
    const paymentId = Number(req.params.id);
    const schema = z.object({
      reason: z.string().min(5),
      reference_no: z.string().min(3).max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });

    const result = await withTransaction(async (conn) => {
      const [rows] = await conn.query('SELECT * FROM payments WHERE id = ?', [paymentId]);
      if (rows.length === 0) return { error: 'Payment not found', status: 404 };
      const orig = rows[0];

      // Lock parent settlement row instead of insert-only payments table (MySQL 8.0 requires UPDATE/LOCK TABLES for FOR UPDATE)
      const [setRows] = await conn.query('SELECT * FROM settlements WHERE id = ? FOR UPDATE', [orig.settlement_id]);

      if (orig.kind !== 'payment') {
        return { error: 'Cannot reverse a reversal entry', status: 400 };
      }
      const [already] = await conn.query('SELECT id FROM payments WHERE reverses_id = ?', [orig.id]);
      if (already.length > 0) {
        return { error: 'This payment has already been reversed', status: 409 };
      }

      const revRef = (parsed.data.reference_no || `REV-${orig.reference_no}-${Date.now()}`).trim();
      const [dupRef] = await conn.query('SELECT id FROM payments WHERE reference_no = ?', [revRef]);
      if (dupRef.length > 0) {
        return { error: `Reversal reference '${revRef}' already exists`, status: 409 };
      }

      const [paRows] = await conn.query('SELECT * FROM preauths WHERE id = ?', [setRows[0].preauth_id]);
      const pa = paRows[0];
      const nowUtc = toMySqlUtc(req.now);
      const paidOn = toIstDateString(req.now);

      const [revIns] = await conn.query(
        `INSERT INTO payments (settlement_id, kind, mode, reference_no, amount, paid_on, reverses_id, reason, recorded_by, created_at)
         VALUES (?, 'reversal', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orig.settlement_id, orig.mode, revRef, orig.amount, paidOn, orig.id, parsed.data.reason.trim(), req.user.id, nowUtc]
      );

      // Open Question 5: Status stays Paid, shows Reversed, and a new payment may be recorded
      const deskIds = await getHospitalDeskUserIds(conn, pa.hospital_id);
      await notifyUsers(conn, deskIds, {
        preauthId: pa.id,
        type: 'payment',
        message: `Payment ${orig.reference_no} for ${pa.preauth_no} was Reversed (${parsed.data.reason.trim()})`,
      });

      const [revRow] = await conn.query('SELECT * FROM payments WHERE id = ?', [revIns.insertId]);
      return { status: 201, body: { ok: true, status: pa.status, reversal: revRow[0] } };
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json(result.body);
  } catch (err) {
    return next(err);
  }
});

// GET /api/settlements/:id/sheet.pdf (X-10)
router.get('/settlements/:id/sheet.pdf', authenticate, async (req, res, next) => {
  try {
    const pool = getPool();
    const metaPa = await resolvePreauthForSettlement(pool, req.params.id);
    if (!metaPa) return res.status(404).json({ error: 'Settlement not found' });

    const full = await getPreauthFull(pool, metaPa.id, req.user);
    if (!full || !full.settlement) return res.status(404).json({ error: 'Settlement not found' });

    const pdfBuffer = await renderSettlementSheetPdf(
      full.preauth,
      full.settlement,
      full.final_bill ? full.final_bill.lines : [],
      full.payments
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="settlement-${full.preauth.preauth_no}.pdf"`);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
