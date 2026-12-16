const Decimal = require('decimal.js');
const { getPool } = require('../db/pool');
const {
  toIstDateString,
  toDateOnlyString,
  addDaysDateOnly,
  addMonthsDateOnly,
  diffDaysDateOnly,
  diffCompleteMonthsDateOnly,
} = require('../rules/time');
const { getActiveSettings } = require('./settingsService');

/**
 * Fetch member + policy + cover + declared diseases + held across ALL hospitals.
 * Optionally locks the cover row with FOR UPDATE inside a transaction.
 */
async function getMemberCoverContext(conn, memberId, { forUpdate = false, excludePreauthId = null, now = new Date() } = {}) {
  const db = conn || getPool();

  const [mRows] = await db.query(
    `SELECT m.id, m.member_no, m.cover_id, m.name, m.mobile, m.continuity_date,
            c.policy_id, c.label AS cover_label, c.sum_insured, c.amount_used,
            p.policy_no, p.type AS policy_type, p.start_date, p.end_date,
            p.premium_paid, p.room_rent_pct, p.icu_rent_pct, p.co_pay_pct
     FROM members m
     JOIN covers c ON c.id = m.cover_id
     JOIN policies p ON p.id = c.policy_id
     WHERE m.id = ?`,
    [memberId]
  );

  if (mRows.length === 0) return null;
  const row = mRows[0];

  if (forUpdate) {
    // Lock the cover row first to serialize concurrent approvals on a floater cover (AC-13)
    const [lockedCover] = await db.query(
      'SELECT id, sum_insured, amount_used FROM covers WHERE id = ? FOR UPDATE',
      [row.cover_id]
    );
    row.sum_insured = lockedCover[0].sum_insured;
    row.amount_used = lockedCover[0].amount_used;
  }

  const [disRows] = await db.query(
    'SELECT diagnosis_code FROM member_diseases WHERE member_id = ?',
    [memberId]
  );
  const declaredDiseases = disRows.map((d) => d.diagnosis_code);

  // Held amount counts ALL hospitals for this cover (FR-04, BR-10).
  // When forUpdate is true, use FOR UPDATE so InnoDB performs a locking current read
  // instead of a stale REPEATABLE READ snapshot (prevents double-hold AC-13).
  const heldParams = [row.cover_id];
  let excludeSql = '';
  if (excludePreauthId) {
    excludeSql = ' AND p.id != ?';
    heldParams.push(excludePreauthId);
  }
  const lockClause = forUpdate ? ' FOR UPDATE' : '';
  const [heldRows] = await db.query(
    `SELECT COALESCE(SUM(p.held_amount), 0) AS total_held
     FROM preauths p
     JOIN members m ON m.id = p.member_id
     WHERE m.cover_id = ? AND p.held_amount > 0 ${excludeSql}${lockClause}`,
    heldParams
  );

  const sumInsured = new Decimal(row.sum_insured);
  const amountUsed = new Decimal(row.amount_used);
  const heldAmount = new Decimal(heldRows[0].total_held || 0);
  const available = Decimal.max(sumInsured.sub(amountUsed).sub(heldAmount), 0);

  const settings = await getActiveSettings(db, now);
  const todayIst = toIstDateString(now);
  const policyStart = toDateOnlyString(row.start_date);
  const policyEnd = toDateOnlyString(row.end_date);
  const policyActive = Boolean(row.premium_paid) && todayIst >= policyStart && todayIst <= policyEnd;

  const continuityYmd = toDateOnlyString(row.continuity_date);
  const initWaitDays = Number(settings.initial_wait_days || 30);
  const specWaitMonths = Number(settings.specific_wait_months || 24);
  const initialEnds = addDaysDateOnly(continuityYmd, initWaitDays);
  const specificEnds = addMonthsDateOnly(continuityYmd, specWaitMonths);

  const wardLimitPerDay = sumInsured.mul(new Decimal(row.room_rent_pct)).div(100).toFixed(2);
  const icuLimitPerDay = sumInsured.mul(new Decimal(row.icu_rent_pct)).div(100).toFixed(2);

  return {
    member: {
      id: row.id,
      member_no: row.member_no,
      cover_id: row.cover_id,
      name: row.name,
      mobile: row.mobile,
      continuity_date: continuityYmd,
      declared_diseases: declaredDiseases,
    },
    policy: {
      id: row.policy_id,
      policy_no: row.policy_no,
      type: row.policy_type,
      start_date: policyStart,
      end_date: policyEnd,
      premium_paid: Boolean(row.premium_paid),
      room_rent_pct: Number(row.room_rent_pct),
      icu_rent_pct: Number(row.icu_rent_pct),
      co_pay_pct: Number(row.co_pay_pct),
      status: policyActive ? 'Active' : 'Inactive',
    },
    cover: {
      id: row.cover_id,
      label: row.cover_label,
      sum_insured: sumInsured.toFixed(2),
      amount_used: amountUsed.toFixed(2),
      held_amount: heldAmount.toFixed(2),
      available: available.toFixed(2),
      ward_room_limit: wardLimitPerDay,
      icu_room_limit: icuLimitPerDay,
    },
    waiting_periods: {
      initial_wait: {
        ends_on: initialEnds,
        days_elapsed: Math.max(0, diffDaysDateOnly(continuityYmd, todayIst)),
        required_days: initWaitDays,
        completed: todayIst >= initialEnds,
      },
      specific_wait: {
        ends_on: specificEnds,
        months_elapsed: Math.max(0, diffCompleteMonthsDateOnly(continuityYmd, todayIst)),
        required_months: specWaitMonths,
        completed: todayIst >= specificEnds,
      },
    },
  };
}

module.exports = { getMemberCoverContext };
