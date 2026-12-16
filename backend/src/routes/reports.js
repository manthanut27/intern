const express = require('express');
const Decimal = require('decimal.js');
const { getPool } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

function buildFilterWhere(req) {
  const { from, to, hospital_id, status } = req.query;
  const where = ['1=1'];
  const params = [];

  if (req.user.role === 'hospital_desk') {
    where.push('pa.hospital_id = ?');
    params.push(req.user.hospital_id);
  } else if (hospital_id) {
    where.push('pa.hospital_id = ?');
    params.push(Number(hospital_id));
  }

  if (from) {
    where.push('DATE(CONVERT_TZ(COALESCE(pa.submitted_at, pa.created_at), "+00:00", "+05:30")) >= ?');
    params.push(from);
  }
  if (to) {
    where.push('DATE(CONVERT_TZ(COALESCE(pa.submitted_at, pa.created_at), "+00:00", "+05:30")) <= ?');
    params.push(to);
  }
  if (status) {
    where.push('pa.status = ?');
    params.push(status);
  }

  return { whereSql: where.join(' AND '), params };
}

function toCsv(headers, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map((h) => esc(h.label)).join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => esc(r[h.key])).join(','));
  }
  return lines.join('\r\n');
}

// GET /api/dashboard (FR-24, NFR-3: matches reports for same filter)
router.get('/dashboard', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const pool = getPool();
    const { whereSql, params } = buildFilterWhere(req);

    // Received excludes Draft so dashboard matches Pre-auth Register
    const [summaryRows] = await pool.query(
      `SELECT
         COUNT(CASE WHEN pa.status != 'Draft' THEN 1 END) AS preauths_received,
         COUNT(CASE WHEN pa.decision_outcome IN ('approved_in_full', 'approved_in_part') THEN 1 END) AS approved_count,
         COUNT(CASE WHEN pa.decision_outcome IS NOT NULL THEN 1 END) AS decided_count,
         AVG(CASE WHEN pa.submitted_at IS NOT NULL AND pa.decided_at IS NOT NULL
                  THEN TIMESTAMPDIFF(MINUTE, pa.submitted_at, pa.decided_at) END) AS avg_decision_minutes,
         COALESCE(SUM(CASE WHEN pa.decision_outcome IN ('approved_in_full', 'approved_in_part') THEN
           COALESCE(
             (SELECT v.approved_amount FROM preauth_versions v
              WHERE v.preauth_id = pa.id AND v.stage IN ('approved', 'enhancement_approved')
              ORDER BY v.version_no DESC LIMIT 1),
             pa.held_amount
           )
         ELSE 0 END), 0) AS amount_approved,
         COALESCE(SUM(CASE WHEN st.status = 'approved' THEN st.insurer_pays ELSE 0 END), 0) AS amount_settled,
         COUNT(CASE WHEN pa.sla_breached = 1 THEN 1 END) AS past_limit_count
       FROM preauths pa
       LEFT JOIN settlements st ON st.preauth_id = pa.id
       WHERE ${whereSql}`,
      params
    );

    const s = summaryRows[0];
    const received = Number(s.preauths_received || 0);
    const approvedCount = Number(s.approved_count || 0);
    const decidedCount = Number(s.decided_count || 0);
    const approvalRate = decidedCount > 0 ? Number(((approvedCount / decidedCount) * 100).toFixed(2)) : 0;

    // Pending items oldest first for approvers (FR-24, X-06)
    const pendingWhere = req.user.role === 'hospital_desk'
      ? `AND pa.hospital_id = ${Number(req.user.hospital_id)}`
      : '';
    const [pendingQueue] = await pool.query(
      `SELECT pa.id, pa.preauth_no, pa.kind, pa.status, pa.submitted_at, pa.due_at, pa.sla_breached,
              h.name AS hospital_name, m.name AS member_name, m.member_no, d.name AS diagnosis_name,
              (SELECT v.estimate_total FROM preauth_versions v WHERE v.preauth_id = pa.id ORDER BY v.version_no DESC LIMIT 1) AS estimate_total,
              (SELECT v.flagged FROM preauth_versions v WHERE v.preauth_id = pa.id ORDER BY v.version_no DESC LIMIT 1) AS flagged
       FROM preauths pa
       JOIN hospitals h ON h.id = pa.hospital_id
       JOIN members m ON m.id = pa.member_id
       JOIN diagnosis_codes d ON d.code = pa.diagnosis_code
       WHERE pa.status IN ('Submitted', 'Under review', 'Enhancement pending') ${pendingWhere}
       ORDER BY COALESCE(pa.submitted_at, pa.created_at) ASC, pa.id ASC
       LIMIT 25`
    );

    return res.json({
      metrics: {
        preauths_received: received,
        approved_count: approvedCount,
        decided_count: decidedCount,
        approval_rate_pct: approvalRate,
        avg_decision_minutes: s.avg_decision_minutes != null ? Number(Number(s.avg_decision_minutes).toFixed(1)) : 0,
        amount_approved: new Decimal(s.amount_approved || 0).toFixed(2),
        amount_settled: new Decimal(s.amount_settled || 0).toFixed(2),
        past_limit_count: Number(s.past_limit_count || 0),
      },
      pending_oldest_first: pendingQueue,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/reports/:name?format=csv (FR-25, NFR-3)
router.get('/reports/:name', authenticate, requireRole('hospital_desk', 'medical_officer', 'claims_manager', 'admin'), async (req, res, next) => {
  try {
    const pool = getPool();
    const { name } = req.params;
    const { format } = req.query;
    const { whereSql, params } = buildFilterWhere(req);

    let headers = [];
    let rows = [];
    let totals = {};

    if (name === 'preauth-register') {
      headers = [
        { key: 'preauth_no', label: 'Pre-Auth No' },
        { key: 'hospital_name', label: 'Hospital' },
        { key: 'member_no', label: 'Member No' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'diagnosis_code', label: 'Diagnosis' },
        { key: 'kind', label: 'Type' },
        { key: 'status', label: 'Status' },
        { key: 'estimate_total', label: 'Estimate Total' },
        { key: 'approved_amount', label: 'Approved Amount' },
        { key: 'sla_breached', label: 'Past Limit' },
      ];
      const [dbRows] = await pool.query(
        `SELECT pa.id, pa.preauth_no, h.name AS hospital_name, m.member_no, m.name AS member_name,
                pa.diagnosis_code, pa.kind, pa.status, pa.sla_breached,
                COALESCE((SELECT v.estimate_total FROM preauth_versions v WHERE v.preauth_id = pa.id ORDER BY v.version_no DESC LIMIT 1), 0) AS estimate_total,
                CASE WHEN pa.decision_outcome IN ('approved_in_full', 'approved_in_part') THEN
                  COALESCE(
                    (SELECT v.approved_amount FROM preauth_versions v WHERE v.preauth_id = pa.id AND v.stage IN ('approved', 'enhancement_approved') ORDER BY v.version_no DESC LIMIT 1),
                    pa.held_amount
                  )
                ELSE 0 END AS approved_amount
         FROM preauths pa
         JOIN hospitals h ON h.id = pa.hospital_id
         JOIN members m ON m.id = pa.member_id
         WHERE pa.status != 'Draft' AND ${whereSql}
         ORDER BY pa.created_at DESC`,
        params
      );
      rows = dbRows.map((r) => ({
        ...r,
        estimate_total: new Decimal(r.estimate_total || 0).toFixed(2),
        approved_amount: new Decimal(r.approved_amount || 0).toFixed(2),
        sla_breached: r.sla_breached ? 'Yes' : 'No',
      }));
      totals = {
        count: rows.length,
        estimate_total: rows.reduce((a, r) => a.add(r.estimate_total), new Decimal(0)).toFixed(2),
        approved_amount: rows.reduce((a, r) => a.add(r.approved_amount), new Decimal(0)).toFixed(2),
      };
    } else if (name === 'queries-pending') {
      headers = [
        { key: 'preauth_no', label: 'Pre-Auth No' },
        { key: 'hospital_name', label: 'Hospital' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'submitted_at', label: 'Submitted At' },
        { key: 'due_at', label: 'SLA Due' },
        { key: 'latest_query', label: 'Latest Query' },
      ];
      const [dbRows] = await pool.query(
        `SELECT pa.id, pa.preauth_no, h.name AS hospital_name, m.name AS member_name,
                pa.submitted_at, pa.due_at,
                (SELECT r.body FROM remarks r WHERE r.preauth_id = pa.id AND r.visibility = 'visible_to_hospital' ORDER BY r.id DESC LIMIT 1) AS latest_query
         FROM preauths pa
         JOIN hospitals h ON h.id = pa.hospital_id
         JOIN members m ON m.id = pa.member_id
         WHERE pa.status = 'Query' AND ${whereSql}
         ORDER BY pa.submitted_at ASC`,
        params
      );
      rows = dbRows;
      totals = { count: rows.length };
    } else if (name === 'settlement-register') {
      headers = [
        { key: 'preauth_no', label: 'Pre-Auth No' },
        { key: 'hospital_name', label: 'Hospital' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'status', label: 'Settlement Status' },
        { key: 'billed_total', label: 'Billed Total' },
        { key: 'insurer_pays', label: 'Insurer Pays' },
        { key: 'tax_deducted', label: 'Tax Deducted' },
        { key: 'net_payment', label: 'Net Payment' },
        { key: 'patient_pays', label: 'Patient Pays' },
        { key: 'hold_released', label: 'Hold Released' },
      ];
      const [dbRows] = await pool.query(
        `SELECT pa.preauth_no, h.name AS hospital_name, m.name AS member_name,
                st.status, st.billed_total, st.insurer_pays, st.tax_deducted, st.net_payment,
                st.patient_pays, st.hold_released
         FROM settlements st
         JOIN preauths pa ON pa.id = st.preauth_id
         JOIN hospitals h ON h.id = pa.hospital_id
         JOIN members m ON m.id = pa.member_id
         WHERE ${whereSql}
         ORDER BY st.prepared_at DESC`,
        params
      );
      rows = dbRows;
      totals = {
        count: rows.length,
        billed_total: rows.reduce((a, r) => a.add(r.billed_total || 0), new Decimal(0)).toFixed(2),
        insurer_pays: rows.reduce((a, r) => a.add(r.insurer_pays || 0), new Decimal(0)).toFixed(2),
        tax_deducted: rows.reduce((a, r) => a.add(r.tax_deducted || 0), new Decimal(0)).toFixed(2),
        net_payment: rows.reduce((a, r) => a.add(r.net_payment || 0), new Decimal(0)).toFixed(2),
        patient_pays: rows.reduce((a, r) => a.add(r.patient_pays || 0), new Decimal(0)).toFixed(2),
        hold_released: rows.reduce((a, r) => a.add(r.hold_released || 0), new Decimal(0)).toFixed(2),
      };
    } else if (name === 'hospital-summary') {
      headers = [
        { key: 'hospital_code', label: 'Code' },
        { key: 'hospital_name', label: 'Hospital' },
        { key: 'city', label: 'City' },
        { key: 'preauth_count', label: 'Pre-Auths' },
        { key: 'amount_approved', label: 'Approved Amount' },
        { key: 'amount_settled', label: 'Settled Amount' },
      ];
      const filterHospId = req.user.role === 'hospital_desk'
        ? req.user.hospital_id
        : req.query.hospital_id
          ? Number(req.query.hospital_id)
          : null;
      const hospWhere = filterHospId ? 'WHERE h.id = ?' : '';
      const hospParams = filterHospId ? [...params, filterHospId] : params;
      const [dbRows] = await pool.query(
        `SELECT h.code AS hospital_code, h.name AS hospital_name, h.city,
                COUNT(CASE WHEN pa.status != 'Draft' THEN 1 END) AS preauth_count,
                COALESCE(SUM(CASE WHEN pa.decision_outcome IN ('approved_in_full', 'approved_in_part') THEN
                  COALESCE(
                    (SELECT v.approved_amount FROM preauth_versions v WHERE v.preauth_id = pa.id AND v.stage IN ('approved', 'enhancement_approved') ORDER BY v.version_no DESC LIMIT 1),
                    pa.held_amount
                  )
                ELSE 0 END), 0) AS amount_approved,
                COALESCE(SUM(CASE WHEN st.status = 'approved' THEN st.insurer_pays ELSE 0 END), 0) AS amount_settled
         FROM hospitals h
         LEFT JOIN preauths pa ON pa.hospital_id = h.id AND ${whereSql}
         LEFT JOIN settlements st ON st.preauth_id = pa.id
         ${hospWhere}
         GROUP BY h.id, h.code, h.name, h.city
         ORDER BY h.name ASC`,
        hospParams
      );
      rows = dbRows.map((r) => ({
        ...r,
        amount_approved: new Decimal(r.amount_approved || 0).toFixed(2),
        amount_settled: new Decimal(r.amount_settled || 0).toFixed(2),
      }));
      totals = {
        preauth_count: rows.reduce((a, r) => a + Number(r.preauth_count || 0), 0),
        amount_approved: rows.reduce((a, r) => a.add(r.amount_approved), new Decimal(0)).toFixed(2),
        amount_settled: rows.reduce((a, r) => a.add(r.amount_settled), new Decimal(0)).toFixed(2),
      };
    } else if (name === 'policy-usage') {
      headers = [
        { key: 'policy_no', label: 'Policy No' },
        { key: 'policy_type', label: 'Type' },
        { key: 'cover_label', label: 'Cover' },
        { key: 'sum_insured', label: 'Sum Insured' },
        { key: 'amount_used', label: 'Used' },
        { key: 'held_amount', label: 'Held' },
        { key: 'available', label: 'Available' },
      ];
      const deskFilter = req.user.role === 'hospital_desk'
        ? 'WHERE EXISTS (SELECT 1 FROM preauths pa JOIN members m ON m.id = pa.member_id WHERE m.cover_id = c.id AND pa.hospital_id = ?)'
        : '';
      const deskParams = req.user.role === 'hospital_desk' ? [req.user.hospital_id] : [];
      const [dbRows] = await pool.query(
        `SELECT p.policy_no, p.type AS policy_type, c.label AS cover_label,
                c.sum_insured, c.amount_used,
                COALESCE((SELECT SUM(pa.held_amount) FROM preauths pa JOIN members m ON m.id = pa.member_id WHERE m.cover_id = c.id), 0) AS held_amount
         FROM covers c
         JOIN policies p ON p.id = c.policy_id
         ${deskFilter}
         ORDER BY p.policy_no ASC`,
        deskParams
      );
      rows = dbRows.map((r) => {
        const si = new Decimal(r.sum_insured);
        const used = new Decimal(r.amount_used);
        const held = new Decimal(r.held_amount);
        const avail = Decimal.max(si.sub(used).sub(held), 0);
        return {
          ...r,
          sum_insured: si.toFixed(2),
          amount_used: used.toFixed(2),
          held_amount: held.toFixed(2),
          available: avail.toFixed(2),
        };
      });
      totals = {
        sum_insured: rows.reduce((a, r) => a.add(r.sum_insured), new Decimal(0)).toFixed(2),
        amount_used: rows.reduce((a, r) => a.add(r.amount_used), new Decimal(0)).toFixed(2),
        held_amount: rows.reduce((a, r) => a.add(r.held_amount), new Decimal(0)).toFixed(2),
        available: rows.reduce((a, r) => a.add(r.available), new Decimal(0)).toFixed(2),
      };
    } else {
      return res.status(404).json({ error: `Unknown report '${name}'` });
    }

    if (format === 'csv') {
      const csv = toCsv(headers, rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${name}.csv"`);
      return res.send(csv);
    }

    return res.json({ report: name, headers, rows, totals });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
