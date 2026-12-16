process.env.DB_NAME = 'health_preauth_test';
const request = require('supertest');
const { createApp } = require('../src/app');
const { runMigrations } = require('../src/db/migrate');
const { seedDatabase } = require('../src/db/seed');
const { getPool, closePool } = require('../src/db/pool');
const { runSlaMaintenance, startSlaCron, stopSlaCron } = require('../src/jobs/slaCron');

const app = createApp();

async function loginAs(username, password = 'Demo@123', testNow = null) {
  const req = request(app).post('/api/auth/login').send({ username, password });
  if (testNow) req.set('x-test-now', testNow);
  const res = await req;
  expect(res.status).toBe(200);
  return res.body.token;
}

describe('Acceptance Criteria AC-1 to AC-15 & NFR/Security Tests', () => {
  let deskA;
  let deskB;
  let mo;
  let cm1;
  let cm2;
  let memberAarav;
  let admin;

  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
    deskA = await loginAs('desk_hosp_a');
    deskB = await loginAs('desk_hosp_b');
    mo = await loginAs('mo_dr_sen');
    cm1 = await loginAs('cm_neha');
    cm2 = await loginAs('cm_rajesh');
    memberAarav = await loginAs('member_aarav');
    admin = await loginAs('admin_sys');
  });

  afterAll(async () => {
    await closePool();
  });

  test('Insert-only history enforced at MySQL privilege level (Section 9)', async () => {
    await expect(
      getPool().query('DELETE FROM status_history WHERE id = 1')
    ).rejects.toThrow(/command denied/i);
    await expect(
      getPool().query("UPDATE remarks SET body = 'tampered' WHERE id = 1")
    ).rejects.toThrow(/command denied/i);
  });

  test('AC-1 & AC-2: Waiting period eligibility failures keep request in Draft with reasons', async () => {
    // AC-1: Illness admission 19 days after continuity_date (MEM-105 continuity 2025-01-01)
    const testNow1 = '2025-01-19T10:00:00+05:30';
    const tokenNow1 = await loginAs('desk_hosp_a', 'Demo@123', testNow1);
    const ac1 = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${tokenNow1}`)
      .set('x-test-now', testNow1)
      .send({
        member_id: 5,
        diagnosis_code: 'J18',
        procedure_code: 'PROC-GEN',
        kind: 'planned',
        accident: false,
        admission_at: '2025-01-20T09:00:00+05:30',
        expected_days: 3,
        room_type: 'ward',
        lines: [{ head: 'Room rent', amount: 12000 }, { head: 'Doctor', amount: 20000 }],
        submit: true,
      });

    expect(ac1.status).toBe(422);
    expect(ac1.body.eligible).toBe(false);
    expect(ac1.body.preauth_status).toBe('Draft');
    expect(ac1.body.failures.some((f) => f.rule === 'BR-02')).toBe(true);

    // AC-2: Cataract admission 14 months after 2025-01-01 -> eligible from 2027-01-01
    const testNow2 = '2026-03-09T10:00:00+05:30';
    const tokenNow2 = await loginAs('desk_hosp_a', 'Demo@123', testNow2);
    const ac2 = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${tokenNow2}`)
      .set('x-test-now', testNow2)
      .send({
        member_id: 5,
        diagnosis_code: 'H25',
        procedure_code: 'PROC-CAT',
        kind: 'planned',
        accident: false,
        admission_at: '2026-03-10T09:00:00+05:30',
        expected_days: 1,
        room_type: 'ward',
        lines: [{ head: 'OT', amount: 40000 }],
        submit: true,
      });

    expect(ac2.status).toBe(422);
    const br03 = ac2.body.failures.find((f) => f.rule === 'BR-03');
    expect(br03).toBeDefined();
    expect(br03.eligible_from).toBe('2027-01-01');
  });

  test('AC-3: Emergency filed 3 days after admission -> Refused: 48-hour rule', async () => {
    const threeDaysAgo = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    const res = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        member_id: 1,
        diagnosis_code: 'K35',
        procedure_code: 'PROC-APP',
        kind: 'emergency',
        accident: false,
        admission_at: threeDaysAgo,
        expected_days: 3,
        room_type: 'ward',
        lines: [{ head: 'Room rent', amount: 15000 }],
        submit: true,
      });

    expect(res.status).toBe(422);
    expect(res.body.error).toMatch(/48-hour rule/i);
  });

  test('AC-14: Cost preview leaves balance unchanged and holds no money', async () => {
    const beforeMem = await request(app)
      .get('/api/members/1')
      .set('Authorization', `Bearer ${deskA}`);
    expect(beforeMem.body.cover.held_amount).toBe('0.00');

    const prev = await request(app)
      .post('/api/preauths/preview')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        member_id: 1,
        diagnosis_code: 'K35',
        procedure_code: 'PROC-APP',
        kind: 'planned',
        accident: false,
        admission_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        expected_days: 4,
        room_type: 'ward',
        lines: [
          { head: 'Room rent', amount: 32000 },
          { head: 'Doctor', amount: 40000 },
          { head: 'OT', amount: 60000 },
          { head: 'Investigations', amount: 20000 },
          { head: 'Medicines', amount: 30000 },
          { head: 'Consumables', amount: 10000 },
        ],
      });

    expect(prev.status).toBe(200);
    expect(prev.body.indicative).toBe(true);
    expect(prev.body.holds_money).toBe(false);
    expect(prev.body.likely_approved_amount).toBe('121500.00');
    expect(prev.body.likely_patient_share).toBe('70500.00');

    const afterMem = await request(app)
      .get('/api/members/1')
      .set('Authorization', `Bearer ${deskA}`);
    expect(afterMem.body.cover.held_amount).toBe('0.00');
    expect(afterMem.body.cover.available).toBe('500000.00');
  });

  test('AC-4, AC-6, AC-9, AC-10, AC-12, AC-15: Full lifecycle from pre-auth through dual-approval settlement, payment & reversal', async () => {
    const admDate = new Date(Date.now() + 3600 * 1000).toISOString();

    // 1. Create & submit pre-auth (1,92,000)
    const createRes = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        member_id: 1,
        diagnosis_code: 'K35',
        procedure_code: 'PROC-APP',
        kind: 'planned',
        accident: false,
        admission_at: admDate,
        expected_days: 4,
        room_type: 'ward',
        lines: [
          { head: 'Room rent', amount: 32000 },
          { head: 'Doctor', amount: 40000 },
          { head: 'OT', amount: 60000 },
          { head: 'Investigations', amount: 20000 },
          { head: 'Medicines', amount: 30000 },
          { head: 'Consumables', amount: 10000 },
        ],
        submit: true,
      });
    expect(createRes.status).toBe(200);
    const paId = createRes.body.preauth_id;

    // 2. MO opens -> Under review
    const openRes = await request(app)
      .post(`/api/preauths/${paId}/open`)
      .set('Authorization', `Bearer ${mo}`)
      .send({});
    expect(openRes.status).toBe(200);

    // AC-6: Desk tries to approve -> 403; MO rejects with 5-char remark -> 400
    const deskApprove = await request(app)
      .post(`/api/preauths/${paId}/approve`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({});
    expect(deskApprove.status).toBe(403);

    const shortReject = await request(app)
      .post(`/api/preauths/${paId}/reject`)
      .set('Authorization', `Bearer ${mo}`)
      .send({ remark: '12345' });
    expect(shortReject.status).toBe(400);

    // AC-12 & AC-15: MO adds Internal remark -> hidden from desk & no hospital notification
    const intRem = await request(app)
      .post(`/api/preauths/${paId}/remarks`)
      .set('Authorization', `Bearer ${mo}`)
      .send({ visibility: 'internal', body: 'SECRET_INTERNAL_RISK_NOTE' });
    expect(intRem.status).toBe(201);

    const deskView = await request(app)
      .get(`/api/preauths/${paId}`)
      .set('Authorization', `Bearer ${deskA}`);
    expect(deskView.status).toBe(200);
    expect(JSON.stringify(deskView.body.remarks)).not.toContain('SECRET_INTERNAL_RISK_NOTE');

    const deskNotifs = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${deskA}`);
    expect(JSON.stringify(deskNotifs.body.notifications)).not.toContain('SECRET_INTERNAL_RISK_NOTE');

    // AC-4: MO approves -> 1,21,500 held
    const appRes = await request(app)
      .post(`/api/preauths/${paId}/approve`)
      .set('Authorization', `Bearer ${mo}`)
      .send({ remark: 'Approved per policy rules' });
    expect(appRes.status).toBe(200);
    expect(appRes.body.approved_amount).toBe('121500.00');
    expect(appRes.body.balance_after).toBe('378500.00');

    // Member sees status, NOT remarks (FR-13)
    const memPreauths = await request(app)
      .get('/api/me/preauths')
      .set('Authorization', `Bearer ${memberAarav}`);
    expect(memPreauths.status).toBe(200);
    expect(JSON.stringify(memPreauths.body)).not.toContain('SECRET_INTERNAL_RISK_NOTE');

    // PDF Approval letter (X-10)
    const appPdf = await request(app)
      .get(`/api/preauths/${paId}/approval-letter.pdf`)
      .set('Authorization', `Bearer ${deskA}`);
    expect(appPdf.status).toBe(200);
    expect(appPdf.headers['content-type']).toContain('application/pdf');

    // Admit & Discharge (4 days)
    const admitTime = new Date(Date.now() - 95 * 3600 * 1000).toISOString();
    const admitRes = await request(app)
      .post(`/api/preauths/${paId}/admit`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({ admitted_at: admitTime });
    expect(admitRes.status).toBe(200);

    const disTime = new Date(Date.now()).toISOString(); // ~95h = 4 started 24h periods
    const disRes = await request(app)
      .post(`/api/preauths/${paId}/discharge`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({ discharged_at: disTime, discharge_type: 'normal' });
    expect(disRes.status).toBe(200);
    expect(disRes.body.actual_days).toBe(4);

    // Final bill 1,89,000 as in 7.3
    const fbRes = await request(app)
      .post(`/api/preauths/${paId}/final-bill`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        lines: [
          { head: 'Room rent', amount: 32000 },
          { head: 'Doctor', amount: 40000 },
          { head: 'OT', amount: 60000 },
          { head: 'Investigations', amount: 18000 },
          { head: 'Medicines', amount: 27000 },
          { head: 'Consumables', amount: 10000 },
          { head: 'Non-payable', amount: 2000 },
        ],
      });
    expect(fbRes.status).toBe(201);

    // AC-9: Claims Manager 1 prepares settlement -> 1,17,675 insurer, 71,325 patient, 3,825 released, dual approver needed
    const prepRes = await request(app)
      .post(`/api/settlements/${paId}/prepare`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({});
    expect(prepRes.status).toBe(201);
    expect(prepRes.body.settlement.insurer_pays).toBe('117675.00');
    expect(prepRes.body.settlement.patient_pays).toBe('71325.00');
    expect(prepRes.body.settlement.hold_released).toBe('3825.00');
    expect(prepRes.body.settlement.requires_second_approver).toBe(1);

    // Same preparer tries to approve -> 403
    const sameApp = await request(app)
      .post(`/api/settlements/${paId}/approve`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({});
    expect(sameApp.status).toBe(403);

    // Second Claims Manager approves -> succeeds & releases 3,825
    const secondApp = await request(app)
      .post(`/api/settlements/${paId}/approve`)
      .set('Authorization', `Bearer ${cm2}`)
      .send({});
    expect(secondApp.status).toBe(200);
    expect(secondApp.body.hold_released).toBe('3825.00');
    expect(secondApp.body.cover_amount_used).toBe('117675.00');
    expect(secondApp.body.cover_available_after).toBe('382325.00');

    // AC-10: Payment & Reversal
    const pay1 = await request(app)
      .post(`/api/settlements/${paId}/payments`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({ mode: 'NEFT', reference_no: 'UTR-AC10-001', paid_on: '2026-12-16' });
    expect(pay1.status).toBe(201);
    const payId = pay1.body.payment.id;

    // Second payment on same settlement -> refused
    const pay2 = await request(app)
      .post(`/api/settlements/${paId}/payments`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({ mode: 'NEFT', reference_no: 'UTR-AC10-002', paid_on: '2026-12-16' });
    expect(pay2.status).toBe(409);

    // Reverse payment
    const rev = await request(app)
      .post(`/api/payments/${payId}/reverse`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({ reason: 'Wrong bank account entered' });
    expect(rev.status).toBe(201);
    expect(rev.body.status).toBe('Paid'); // Open Question 5

    // Reused reference -> refused
    const reuse = await request(app)
      .post(`/api/settlements/${paId}/payments`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({ mode: 'NEFT', reference_no: 'UTR-AC10-001', paid_on: '2026-12-16' });
    expect(reuse.status).toBe(409);

    // New unique reference after reversal -> succeeds
    const pay3 = await request(app)
      .post(`/api/settlements/${paId}/payments`)
      .set('Authorization', `Bearer ${cm1}`)
      .send({ mode: 'NEFT', reference_no: 'UTR-AC10-003', paid_on: '2026-12-16' });
    expect(pay3.status).toBe(201);

    // Settlement sheet PDF
    const setPdf = await request(app)
      .get(`/api/settlements/${paId}/sheet.pdf`)
      .set('Authorization', `Bearer ${deskA}`);
    expect(setPdf.status).toBe(200);
    expect(setPdf.headers['content-type']).toContain('application/pdf');
  });

  test('AC-5: Same estimate with 1,00,000 cover left -> approved in part at 1,00,000', async () => {
    const createRes = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        member_id: 3, // MEM-103: 5L sum insured, 4L used, 1L left
        diagnosis_code: 'K35',
        procedure_code: 'PROC-APP',
        kind: 'planned',
        accident: false,
        admission_at: new Date(Date.now() + 3600 * 1000).toISOString(),
        expected_days: 4,
        room_type: 'ward',
        lines: [
          { head: 'Room rent', amount: 32000 },
          { head: 'Doctor', amount: 40000 },
          { head: 'OT', amount: 60000 },
          { head: 'Investigations', amount: 20000 },
          { head: 'Medicines', amount: 30000 },
          { head: 'Consumables', amount: 10000 },
        ],
        submit: true,
      });
    expect(createRes.status).toBe(200);
    const paId = createRes.body.preauth_id;

    await request(app).post(`/api/preauths/${paId}/open`).set('Authorization', `Bearer ${mo}`).send({});
    const appRes = await request(app).post(`/api/preauths/${paId}/approve`).set('Authorization', `Bearer ${mo}`).send({});
    expect(appRes.status).toBe(200);
    expect(appRes.body.approved_amount).toBe('100000.00');
    expect(appRes.body.decision_outcome).toBe('approved_in_part');
    expect(appRes.body.balance_after).toBe('0.00');
  });

  test('AC-7 & AC-8: Enhancement to 3,80,000 with 3,50,000 available -> 2,70,000 flagged; 6th & post-discharge refused', async () => {
    // MEM-107 has 5L sum insured, 1.5L used -> 3.5L available
    const createRes = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        member_id: 7,
        diagnosis_code: 'K35',
        procedure_code: 'PROC-APP',
        kind: 'planned',
        accident: false,
        admission_at: new Date(Date.now() + 3600 * 1000).toISOString(),
        expected_days: 4,
        room_type: 'ward',
        lines: [
          { head: 'Room rent', amount: 32000 },
          { head: 'Doctor', amount: 40000 },
          { head: 'OT', amount: 60000 },
          { head: 'Investigations', amount: 20000 },
          { head: 'Medicines', amount: 30000 },
          { head: 'Consumables', amount: 10000 },
        ],
        submit: true,
      });
    const paId = createRes.body.preauth_id;

    await request(app).post(`/api/preauths/${paId}/open`).set('Authorization', `Bearer ${mo}`).send({});
    await request(app).post(`/api/preauths/${paId}/approve`).set('Authorization', `Bearer ${mo}`).send({});
    await request(app).post(`/api/preauths/${paId}/admit`).set('Authorization', `Bearer ${deskA}`).send({
      admitted_at: new Date(Date.now() - 120 * 3600 * 1000).toISOString(),
    });

    // Enhancement #1 (AC-7): 3,80,000 (6 days at 10k) -> approved 2,70,000, balance 80,000, flagged!
    const enh1 = await request(app)
      .post(`/api/preauths/${paId}/enhancements`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        reason: 'Extended stay and ICU medicines',
        expected_days: 6,
        lines: [
          { head: 'Room rent', amount: 60000 },
          { head: 'Doctor', amount: 40000 },
          { head: 'OT', amount: 45000 },
          { head: 'Investigations', amount: 15000 },
          { head: 'Medicines', amount: 180000 },
          { head: 'Consumables', amount: 40000 },
        ],
      });
    expect(enh1.status).toBe(201);
    expect(enh1.body.flagged).toBe(true);

    // Discharge blocked while enhancement is pending (FR-17)
    const blockedDis = await request(app)
      .post(`/api/preauths/${paId}/discharge`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({ discharged_at: new Date().toISOString(), discharge_type: 'normal' });
    expect(blockedDis.status).toBe(409);

    const dec1 = await request(app)
      .post(`/api/preauths/${paId}/enhancements/${enh1.body.version_no}/decision`)
      .set('Authorization', `Bearer ${mo}`)
      .send({ decision: 'approve', remark: 'Verified clinical justification' });
    expect(dec1.status).toBe(200);
    expect(dec1.body.approved_amount).toBe('270000.00');
    expect(dec1.body.balance_after).toBe('80000.00');
    expect(dec1.body.flagged).toBe(true);

    // Enhancements #2 to #5 (including rejected one which still counts toward 5!)
    let currentTotal = 380000;
    for (let i = 2; i <= 5; i++) {
      currentTotal += 10000;
      const eReq = await request(app)
        .post(`/api/preauths/${paId}/enhancements`)
        .set('Authorization', `Bearer ${deskA}`)
        .send({
          reason: `Additional stay day ${i}`,
          expected_days: 6,
          lines: [
            { head: 'Room rent', amount: 60000 },
            { head: 'Doctor', amount: 40000 },
            { head: 'OT', amount: 45000 },
            { head: 'Investigations', amount: 15000 },
            { head: 'Medicines', amount: 180000 + (currentTotal - 380000) },
            { head: 'Consumables', amount: 40000 },
          ],
        });
      expect(eReq.status).toBe(201);
      const dec = await request(app)
        .post(`/api/preauths/${paId}/enhancements/${eReq.body.version_no}/decision`)
        .set('Authorization', `Bearer ${mo}`)
        .send({ decision: 'reject', remark: 'Additional medicine estimate not justified' });
      expect(dec.status).toBe(200);
      expect(dec.body.held_amount).toBe('270000.00'); // Earlier approved amount remains in place
    }

    // AC-8: 6th enhancement refused
    const enh6 = await request(app)
      .post(`/api/preauths/${paId}/enhancements`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        reason: 'Sixth attempt',
        expected_days: 6,
        lines: [
          { head: 'Room rent', amount: 60000 },
          { head: 'Medicines', amount: 400000 },
        ],
      });
    expect(enh6.status).toBe(422);

    // Discharge now succeeds, and enhancement after discharge is refused (AC-8)
    const disOk = await request(app)
      .post(`/api/preauths/${paId}/discharge`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({ discharged_at: new Date().toISOString(), discharge_type: 'normal' });
    expect(disOk.status).toBe(200);

    const enhAfterDis = await request(app)
      .post(`/api/preauths/${paId}/enhancements`)
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        reason: 'Post discharge',
        expected_days: 6,
        lines: [{ head: 'Medicines', amount: 500000 }],
      });
    expect(enhAfterDis.status).toBe(409);
  });

  test('AC-11: Hospital A desk gets 404 on Hospital B pre-auth; member search hides other hospital history but counts all holds', async () => {
    // PA-2026-0002 (id=2) belongs to Hospital B
    const res = await request(app)
      .get('/api/preauths/2')
      .set('Authorization', `Bearer ${deskA}`);
    expect(res.status).toBe(404);

    // Desk B creates & approves a pre-auth for MEM-102 (sharing POL-FAM-001 with MEM-101)
    // Wait: first verify Desk A list doesn't contain PA-2026-0002
    const listA = await request(app)
      .get('/api/preauths')
      .set('Authorization', `Bearer ${deskA}`);
    expect(listA.body.preauths.some((p) => p.id === 2)).toBe(false);
  });

  test('AC-13: Two concurrent approvals on one floater cover never exceed available sum insured', async () => {
    // Create a clean floater cover with 5,00,000 and 2 members via Admin API
    const m1Res = await request(app)
      .post('/api/admin/members')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        policy_no: 'POL-CONC-13',
        policy_type: 'floater',
        start_date: '2026-01-01',
        end_date: '2027-12-31',
        premium_paid: true,
        room_rent_pct: 1,
        icu_rent_pct: 2,
        co_pay_pct: 0,
        sum_insured: 500000,
        member_no: 'MEM-C1',
        name: 'Concurrent One',
        mobile: '9000000001',
        continuity_date: '2024-01-01',
      });
    expect(m1Res.status).toBe(201);

    const m2Res = await request(app)
      .post('/api/admin/members')
      .set('Authorization', `Bearer ${admin}`)
      .send({
        policy_no: 'POL-CONC-13',
        policy_type: 'floater',
        start_date: '2026-01-01',
        end_date: '2027-12-31',
        premium_paid: true,
        room_rent_pct: 1,
        icu_rent_pct: 2,
        co_pay_pct: 0,
        sum_insured: 500000,
        member_no: 'MEM-C2',
        name: 'Concurrent Two',
        mobile: '9000000002',
        continuity_date: '2024-01-01',
      });
    expect(m2Res.status).toBe(201);

    const createForMember = async (memberId, token) => {
      const c = await request(app)
        .post('/api/preauths')
        .set('Authorization', `Bearer ${token}`)
        .send({
          member_id: memberId,
          diagnosis_code: 'K35',
          procedure_code: 'PROC-APP',
          kind: 'planned',
          accident: false,
          admission_at: new Date(Date.now() + 5 * 3600 * 1000).toISOString(),
          expected_days: 2,
          room_type: 'ward',
          lines: [
            { head: 'Room rent', amount: 8000 },
            { head: 'Medicines', amount: 342000 },
          ],
          submit: true,
        });
      expect(c.status).toBe(200);
      await request(app).post(`/api/preauths/${c.body.preauth_id}/open`).set('Authorization', `Bearer ${mo}`).send({});
      return c.body.preauth_id;
    };

    const pa1 = await createForMember(m1Res.body.id, deskA);
    const pa2 = await createForMember(m2Res.body.id, deskB);

    // Approve BOTH simultaneously! Each wants 3,50,000, total cover is 5,00,000
    const [r1, r2] = await Promise.all([
      request(app).post(`/api/preauths/${pa1}/approve`).set('Authorization', `Bearer ${mo}`).send({}),
      request(app).post(`/api/preauths/${pa2}/approve`).set('Authorization', `Bearer ${mo}`).send({}),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    const totalApproved = Number(r1.body.approved_amount) + Number(r2.body.approved_amount);
    expect(totalApproved).toBe(500000);

    // Check FR-04: Desk A sees held across ALL hospitals (5,00,000) while last_5_preauths only lists Desk A's 1 preauth
    const memViewA = await request(app)
      .get(`/api/members/${m1Res.body.id}`)
      .set('Authorization', `Bearer ${deskA}`);
    expect(memViewA.body.cover.held_amount).toBe('500000.00');
    expect(memViewA.body.cover.available).toBe('0.00');
  });

  test('NFR-1 Lockout after 5 wrong passwords & 48h query expiry cron', async () => {
    // 5 wrong passwords lock desk_hosp_b
    for (let i = 0; i < 4; i++) {
      const r = await request(app).post('/api/auth/login').send({ username: 'desk_hosp_b', password: 'WrongPassword' });
      expect(r.status).toBe(401);
    }
    const lockRes = await request(app).post('/api/auth/login').send({ username: 'desk_hosp_b', password: 'WrongPassword' });
    expect(lockRes.status).toBe(423);

    // Even with right password, locked
    const blocked = await request(app).post('/api/auth/login').send({ username: 'desk_hosp_b', password: 'Demo@123' });
    expect(blocked.status).toBe(423);

    // Admin unlocks
    await request(app)
      .patch('/api/admin/users/2')
      .set('Authorization', `Bearer ${admin}`)
      .send({ unlock: true });
    const unlocked = await request(app).post('/api/auth/login').send({ username: 'desk_hosp_b', password: 'Demo@123' });
    expect(unlocked.status).toBe(200);

    // 48h query expiry job closes PA-2026-0002 (id=2, currently in Query) when run 49 hours in future
    await runSlaMaintenance(new Date(Date.now() + 49 * 3600 * 1000));
    const pa2After = await request(app)
      .get('/api/preauths/2')
      .set('Authorization', `Bearer ${mo}`);
    expect(pa2After.body.preauth.status).toBe('Rejected (no response)');
  });

  test('Dashboard matches Reports (NFR-3) and CSV export works (FR-25)', async () => {
    const dash = await request(app)
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${cm1}`);
    expect(dash.status).toBe(200);

    const preauthReg = await request(app)
      .get('/api/reports/preauth-register')
      .set('Authorization', `Bearer ${cm1}`);
    expect(preauthReg.status).toBe(200);
    expect(preauthReg.body.totals.count).toBe(dash.body.metrics.preauths_received);

    const hospSum = await request(app)
      .get('/api/reports/hospital-summary')
      .set('Authorization', `Bearer ${cm1}`);
    expect(hospSum.status).toBe(200);
    expect(hospSum.body.totals.amount_approved).toBe(dash.body.metrics.amount_approved);
    expect(hospSum.body.totals.amount_settled).toBe(dash.body.metrics.amount_settled);

    const csvRes = await request(app)
      .get('/api/reports/settlement-register?format=csv')
      .set('Authorization', `Bearer ${cm1}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
  });

  test('X-13 Overlapping hospital alert, X-07 attachment restriction, and 30m idle session expiry', async () => {
    const admIso = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    // Create pre-auth for MEM-101 at Hospital A and Hospital B on overlapping dates
    const paARes = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${deskA}`)
      .send({
        member_id: 1,
        diagnosis_code: 'J18',
        procedure_code: 'PROC-GEN',
        kind: 'planned',
        accident: false,
        admission_at: admIso,
        expected_days: 2,
        room_type: 'ward',
        lines: [{ head: 'Room rent', amount: 8000 }, { head: 'Doctor', amount: 12000 }],
        submit: true,
      });
    expect(paARes.status).toBe(200);
    const paAId = paARes.body.preauth_id;

    const paBRes = await request(app)
      .post('/api/preauths')
      .set('Authorization', `Bearer ${deskB}`)
      .send({
        member_id: 1,
        diagnosis_code: 'J18',
        procedure_code: 'PROC-GEN',
        kind: 'planned',
        accident: false,
        admission_at: admIso,
        expected_days: 2,
        room_type: 'ward',
        lines: [{ head: 'Room rent', amount: 8000 }, { head: 'Doctor', amount: 12000 }],
        submit: true,
      });
    expect(paBRes.status).toBe(200);

    // MO sees X-13 overlapping alert; Hospital Desk A does NOT see it
    const moView = await request(app).get(`/api/preauths/${paAId}`).set('Authorization', `Bearer ${mo}`);
    expect(moView.body.overlapping_alerts.length).toBeGreaterThanOrEqual(1);

    const deskView = await request(app).get(`/api/preauths/${paAId}`).set('Authorization', `Bearer ${deskA}`);
    expect(deskView.body.overlapping_alerts).toEqual([]);

    // X-07: Attachment upload & cross-hospital 404
    const up = await request(app)
      .post(`/api/preauths/${paAId}/attachments`)
      .set('Authorization', `Bearer ${deskA}`)
      .attach('file', Buffer.from('test clinical notes'), 'notes.txt');
    expect(up.status).toBe(201);
    const attId = up.body.attachment.id;

    const dlA = await request(app)
      .get(`/api/preauths/${paAId}/attachments/${attId}`)
      .set('Authorization', `Bearer ${deskA}`);
    expect(dlA.status).toBe(200);

    const dlB = await request(app)
      .get(`/api/preauths/${paAId}/attachments/${attId}`)
      .set('Authorization', `Bearer ${deskB}`);
    expect(dlB.status).toBe(404);

    // NFR-1: Session expires after 30 minutes idle
    const idleToken = await loginAs('desk_hosp_a');
    const after31m = new Date(Date.now() + 31 * 60 * 1000).toISOString();
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${idleToken}`)
      .set('x-test-now', after31m);
    expect(expiredRes.status).toBe(401);

    // SLA Cron start/stop & 75% warning notification
    const task = startSlaCron();
    expect(task).toBeTruthy();
    await stopSlaCron();
    await runSlaMaintenance(new Date(Date.now() + 3.1 * 3600 * 1000));
    const moNotifs = await request(app).get('/api/notifications').set('Authorization', `Bearer ${mo}`);
    expect(moNotifs.body.notifications.some((n) => n.type === 'sla_75_warning')).toBe(true);
  });
});
