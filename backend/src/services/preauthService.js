const Decimal = require('decimal.js');
const { getPool } = require('../db/pool');
const { getMemberCoverContext } = require('./coverService');
const { calculateApproval } = require('../rules/calculation');
const { toMySqlUtc } = require('../rules/time');

async function generatePreauthNo(conn) {
  const year = new Date().getUTCFullYear();
  const [rows] = await conn.query('SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM preauths');
  const seq = String(rows[0].next_id).padStart(4, '0');
  return `PA-${year}-${seq}`;
}

async function getPreauthFull(conn, preauthId, user) {
  const db = conn || getPool();
  const [rows] = await db.query(
    `SELECT pa.*,
            h.code AS hospital_code, h.name AS hospital_name, h.city AS hospital_city,
            h.discount_pct AS hospital_discount_pct, h.tax_pct AS hospital_tax_pct,
            m.member_no, m.name AS member_name, m.mobile AS member_mobile, m.continuity_date, m.cover_id,
            p.policy_no, p.type AS policy_type, p.room_rent_pct, p.icu_rent_pct, p.co_pay_pct,
            c.sum_insured, c.amount_used,
            d.name AS diagnosis_name, d.is_specific_disease,
            pr.name AS procedure_name, pr.sub_limit AS procedure_sub_limit, pr.is_day_care,
            u.name AS created_by_name
     FROM preauths pa
     JOIN hospitals h ON h.id = pa.hospital_id
     JOIN members m ON m.id = pa.member_id
     JOIN covers c ON c.id = m.cover_id
     JOIN policies p ON p.id = c.policy_id
     JOIN diagnosis_codes d ON d.code = pa.diagnosis_code
     JOIN procedures pr ON pr.code = pa.procedure_code
     LEFT JOIN users u ON u.id = pa.created_by
     WHERE pa.id = ?`,
    [preauthId]
  );

  if (rows.length === 0) return null;
  const pa = rows[0];

  // FR-23 & Section 9: Hospital desk gets 404 Not Found for any other hospital's record
  if (user.role === 'hospital_desk' && pa.hospital_id !== user.hospital_id) {
    return null;
  }
  if (user.role === 'member' && pa.member_id !== user.member_id) {
    return null;
  }

  const [versions] = await db.query(
    `SELECT v.*, u.name AS created_by_name
     FROM preauth_versions v
     LEFT JOIN users u ON u.id = v.created_by
     WHERE v.preauth_id = ?
     ORDER BY v.version_no ASC`,
    [preauthId]
  );

  for (const v of versions) {
    const [vLines] = await db.query(
      `SELECT el.*, np.item_name AS non_payable_name
       FROM estimate_lines el
       LEFT JOIN non_payables np ON np.id = el.non_payable_id
       WHERE el.version_id = ?
       ORDER BY el.id ASC`,
      [v.id]
    );
    v.lines = vLines;
    v.steps = JSON.parse(v.steps_json || '[]');
    v.settings_used = JSON.parse(v.settings_used_json || '{}');
  }

  const [historyRows] = await db.query(
    `SELECT sh.*, u.name AS user_name, u.role AS user_role
     FROM status_history sh
     LEFT JOIN users u ON u.id = sh.user_id
     WHERE sh.preauth_id = ?
     ORDER BY sh.created_at ASC, sh.id ASC`,
    [preauthId]
  );
  const history = user.role === 'member'
    ? historyRows.map((sh) => ({ ...sh, remark: null }))
    : historyRows;

  // FR-13: Remarks visibility
  let remarks = [];
  if (user.role !== 'member') {
    const remFilter = user.role === 'hospital_desk' ? " AND r.visibility = 'visible_to_hospital'" : '';
    const [remRows] = await db.query(
      `SELECT r.*, u.name AS user_name, u.role AS user_role
       FROM remarks r
       JOIN users u ON u.id = r.user_id
       WHERE r.preauth_id = ? ${remFilter}
       ORDER BY r.created_at ASC, r.id ASC`,
      [preauthId]
    );
    remarks = remRows;
  }

  const [ledger] = await db.query(
    `SELECT cl.*, u.name AS user_name
     FROM cover_ledger cl
     LEFT JOIN users u ON u.id = cl.created_by
     WHERE cl.preauth_id = ?
     ORDER BY cl.created_at ASC, cl.id ASC`,
    [preauthId]
  );

  const [discharges] = await db.query(
    `SELECT d.*, u.name AS entered_by_name
     FROM discharges d
     LEFT JOIN users u ON u.id = d.entered_by
     WHERE d.preauth_id = ?`,
    [preauthId]
  );

  const [finalBills] = await db.query(
    `SELECT fb.*, u.name AS entered_by_name
     FROM final_bills fb
     LEFT JOIN users u ON u.id = fb.entered_by
     WHERE fb.preauth_id = ?`,
    [preauthId]
  );
  let finalBill = finalBills[0] || null;
  if (finalBill) {
    const [billLines] = await db.query(
      `SELECT bl.*, np.item_name AS non_payable_name
       FROM bill_lines bl
       LEFT JOIN non_payables np ON np.id = bl.non_payable_id
       WHERE bl.final_bill_id = ?
       ORDER BY bl.id ASC`,
      [finalBill.id]
    );
    finalBill.lines = billLines;
  }

  const [settlements] = await db.query(
    `SELECT s.*, prep.name AS prepared_by_name, app.name AS approved_by_name
     FROM settlements s
     LEFT JOIN users prep ON prep.id = s.prepared_by
     LEFT JOIN users app ON app.id = s.approved_by
     WHERE s.preauth_id = ?`,
    [preauthId]
  );
  let settlement = settlements[0] || null;
  let payments = [];
  if (settlement) {
    settlement.steps = JSON.parse(settlement.steps_json || '[]');
    settlement.settings_used = JSON.parse(settlement.settings_used_json || '{}');
    const [payRows] = await db.query(
      `SELECT p.*, u.name AS recorded_by_name
       FROM payments p
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE p.settlement_id = ?
       ORDER BY p.created_at ASC, p.id ASC`,
      [settlement.id]
    );
    payments = payRows;
  }

  const [attachments] = user.role === 'member'
    ? [[]]
    : await db.query(
        `SELECT a.id, a.preauth_id, a.stage, a.original_name, a.mime_type, a.size_bytes, a.created_at,
                u.name AS uploaded_by_name
         FROM attachments a
         JOIN users u ON u.id = a.uploaded_by
         WHERE a.preauth_id = ?
         ORDER BY a.created_at ASC, a.id ASC`,
        [preauthId]
      );

  // X-13: Overlapping requests across OTHER hospitals (visible to MO / Claims Manager / Admin ONLY, hidden from hospitals)
  let overlappingAlerts = [];
  if (['medical_officer', 'claims_manager', 'admin'].includes(user.role)) {
    const [overlaps] = await db.query(
      `SELECT p2.id, p2.preauth_no, p2.hospital_id, h2.name AS hospital_name, p2.admission_at, p2.status, p2.held_amount
       FROM preauths p2
       JOIN hospitals h2 ON h2.id = p2.hospital_id
       WHERE p2.member_id = ?
         AND p2.id != ?
         AND p2.hospital_id != ?
         AND p2.status NOT IN ('Rejected', 'Rejected (no response)')
         AND ABS(TIMESTAMPDIFF(DAY, p2.admission_at, ?)) <= 14`,
      [pa.member_id, pa.id, pa.hospital_id, toMySqlUtc(pa.admission_at)]
    );
    overlappingAlerts = overlaps;
  }

  // X-11: Unified timeline
  const timeline = [];
  for (const sh of history) {
    timeline.push({
      kind: 'status',
      at: sh.created_at,
      title: `${sh.from_status ? `${sh.from_status} -> ` : ''}${sh.to_status}`,
      actor: sh.user_name || 'System',
      detail: sh.remark || sh.event,
    });
  }
  for (const rem of remarks) {
    timeline.push({
      kind: 'remark',
      visibility: rem.visibility,
      at: rem.created_at,
      title: rem.visibility === 'internal' ? 'Internal Remark' : 'Remark (Visible to Hospital)',
      actor: rem.user_name,
      detail: rem.body,
    });
  }
  for (const v of versions) {
    timeline.push({
      kind: 'version',
      at: v.created_at,
      title: `Version #${v.version_no} (${v.stage.replace('_', ' ')})`,
      actor: v.created_by_name || 'System',
      detail: `Estimate Rs ${Number(v.estimate_total).toFixed(2)} | Approved Rs ${Number(v.approved_amount).toFixed(2)}${v.flagged ? ' [FLAGGED >150%]' : ''}`,
    });
  }
  for (const pay of payments) {
    timeline.push({
      kind: 'payment',
      at: pay.created_at,
      title: pay.kind === 'reversal' ? `Payment Reversed (${pay.reference_no})` : `Payment Recorded (${pay.mode} ${pay.reference_no})`,
      actor: pay.recorded_by_name || 'Claims Manager',
      detail: `Rs ${Number(pay.amount).toFixed(2)} on ${String(pay.paid_on).slice(0, 10)}${pay.reason ? ` — ${pay.reason}` : ''}`,
    });
  }
  timeline.sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  const coverContext = await getMemberCoverContext(db, pa.member_id);
  const availableForEnhancement = new Decimal(coverContext.cover.available)
    .add(new Decimal(pa.held_amount || 0))
    .toFixed(2);

  return {
    preauth: {
      ...pa,
      draft_lines: pa.draft_lines_json ? JSON.parse(pa.draft_lines_json) : null,
      available_for_enhancement: availableForEnhancement,
    },
    cover_context: coverContext,
    versions,
    status_history: history,
    remarks,
    cover_ledger: ledger,
    discharge: discharges[0] || null,
    final_bill: finalBill,
    settlement,
    payments,
    attachments,
    overlapping_alerts: overlappingAlerts,
    timeline,
  };
}

function sumLines(lines) {
  return lines.reduce((acc, l) => acc.add(new Decimal(l.amount || 0)), new Decimal(0));
}

function runCalculationForContext({ lines, expectedDays, roomType, coverContext, procedureSubLimit, settings, hospitalDiscountPct = 0, taxPct = 0, lastApprovedAmount = null, isFinalBill = false }) {
  return calculateApproval({
    lines,
    expectedDays,
    roomType,
    sumInsured: coverContext.cover.sum_insured,
    roomRentPct: coverContext.policy.room_rent_pct ?? settings.default_room_rent_pct ?? 1,
    icuRentPct: coverContext.policy.icu_rent_pct ?? settings.default_icu_rent_pct ?? 2,
    coPayPct: coverContext.policy.co_pay_pct ?? 10,
    availableSumInsured: coverContext.cover.available,
    procedureSubLimit,
    hospitalDiscountPct,
    taxPct,
    lastApprovedAmount,
    isFinalBill,
  });
}

module.exports = {
  generatePreauthNo,
  getPreauthFull,
  sumLines,
  runCalculationForContext,
};
