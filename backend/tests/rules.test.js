const { calculateApproval } = require('../src/rules/calculation');
const { checkEligibility } = require('../src/rules/eligibility');
const { validateTransition } = require('../src/rules/fsm');
const { calculateActualDays } = require('../src/rules/time');

describe('Section 7.3 Worked Examples & BR-07 to BR-10, BR-14', () => {
  test('AC-4: Initial pre-auth estimate 1,92,000 -> approved 1,21,500', () => {
    const res = calculateApproval({
      lines: [
        { head: 'Room rent', amount: 32000 },
        { head: 'Doctor', amount: 40000 },
        { head: 'OT', amount: 60000 },
        { head: 'Investigations', amount: 20000 },
        { head: 'Medicines', amount: 30000 },
        { head: 'Consumables', amount: 10000 },
        { head: 'Non-payable', amount: 0 },
      ],
      expectedDays: 4,
      roomType: 'ward',
      sumInsured: 500000,
      roomRentPct: 1,
      icuRentPct: 2,
      coPayPct: 10,
      availableSumInsured: 500000,
    });

    expect(res.rawTotal).toBe('192000.00');
    expect(res.finalApproved).toBe('121500.00');
    expect(res.decisionOutcome).toBe('approved_in_part');
    expect(res.steps[1].ratio).toBe('0.625');
    expect(res.steps[1].after).toBe('135000.00');
    expect(res.steps[3].coPayAmount).toBe('13500.00');
  });

  test('AC-5: Same estimate with 1,00,000 available -> room cap still uses full 5,00,000 sum insured; approved in part 1,00,000', () => {
    const res = calculateApproval({
      lines: [
        { head: 'Room rent', amount: 32000 },
        { head: 'Doctor', amount: 40000 },
        { head: 'OT', amount: 60000 },
        { head: 'Investigations', amount: 20000 },
        { head: 'Medicines', amount: 30000 },
        { head: 'Consumables', amount: 10000 },
      ],
      expectedDays: 4,
      roomType: 'ward',
      sumInsured: 500000,
      roomRentPct: 1,
      icuRentPct: 2,
      coPayPct: 10,
      availableSumInsured: 100000,
    });

    expect(res.steps[1].capPerDay).toBe('5000.00');
    expect(res.finalApproved).toBe('100000.00');
    expect(res.decisionOutcome).toBe('approved_in_part');
  });

  test('AC-7: Enhancement to 3,80,000 with 3,50,000 available -> approved 2,70,000', () => {
    const res = calculateApproval({
      lines: [
        { head: 'Room rent', amount: 60000 },
        { head: 'Doctor', amount: 40000 },
        { head: 'OT', amount: 45000 },
        { head: 'Investigations', amount: 15000 },
        { head: 'Medicines', amount: 180000 },
        { head: 'Consumables', amount: 40000 },
      ],
      expectedDays: 6,
      roomType: 'ward',
      sumInsured: 500000,
      roomRentPct: 1,
      icuRentPct: 2,
      coPayPct: 10,
      availableSumInsured: 350000,
    });

    expect(res.rawTotal).toBe('380000.00');
    expect(res.steps[1].ratio).toBe('0.5');
    expect(res.steps[1].after).toBe('300000.00');
    expect(res.steps[3].coPayAmount).toBe('30000.00');
    expect(res.finalApproved).toBe('270000.00');
  });

  test('AC-9 / 7.3 Final Bill: 1,89,000 with 2,000 non-payable -> insurer 1,17,675, patient 71,325', () => {
    const res = calculateApproval({
      lines: [
        { head: 'Room rent', amount: 32000 },
        { head: 'Doctor', amount: 40000 },
        { head: 'OT', amount: 60000 },
        { head: 'Investigations', amount: 18000 },
        { head: 'Medicines', amount: 27000 },
        { head: 'Consumables', amount: 10000 },
        { head: 'Non-payable', amount: 2000 },
      ],
      expectedDays: 4,
      roomType: 'ward',
      sumInsured: 500000,
      roomRentPct: 1,
      icuRentPct: 2,
      coPayPct: 10,
      availableSumInsured: 500000,
      lastApprovedAmount: 121500,
      hospitalDiscountPct: 0,
      taxPct: 0,
      isFinalBill: true,
    });

    expect(res.rawTotal).toBe('189000.00');
    expect(res.steps.find((s) => s.step === 2).after).toBe('130750.00');
    expect(res.steps.find((s) => s.step === 4).coPayAmount).toBe('13075.00');
    expect(res.insurerPays).toBe('117675.00');
    expect(res.patientPays).toBe('71325.00');
  });

  test('BR-14 & Open Question 3: Hospital discount applied before BR-07; patient pays billed minus insurer pays', () => {
    const res = calculateApproval({
      lines: [
        { head: 'Room rent', amount: 10000 },
        { head: 'Doctor', amount: 40000 },
        { head: 'Medicines', amount: 50000 },
      ],
      expectedDays: 2,
      roomType: 'ward',
      sumInsured: 500000,
      roomRentPct: 1,
      icuRentPct: 2,
      coPayPct: 10,
      availableSumInsured: 500000,
      lastApprovedAmount: 100000,
      hospitalDiscountPct: 5,
      taxPct: 10,
      isFinalBill: true,
    });

    // Billed 100,000 -> after 5% discount = 95,000 -> co-pay 10% = 9,500 -> insurer pays 85,500
    // Tax 10% of 85,500 = 8,550 -> net payment = 76,950
    // Patient pays = 100,000 - 85,500 = 14,500
    expect(res.rawTotal).toBe('100000.00');
    expect(res.insurerPays).toBe('85500.00');
    expect(res.taxDeducted).toBe('8550.00');
    expect(res.netPayment).toBe('76950.00');
    expect(res.patientPays).toBe('14500.00');
  });
});

describe('BR-01 to BR-06 Eligibility checks (AC-1 to AC-3)', () => {
  const basePolicy = {
    policy_no: 'POL-1',
    start_date: '2025-01-01',
    end_date: '2027-12-31',
    premium_paid: 1,
  };
  const baseHospital = {
    code: 'H1',
    name: 'Apollo',
    contract_start: '2024-01-01',
    contract_end: '2028-12-31',
    suspended: 0,
  };
  const baseDiag = { code: 'J18', name: 'Pneumonia', is_specific_disease: 0 };
  const baseProc = { code: 'PROC-GEN', name: 'General', is_day_care: 0 };

  test('AC-1: Illness admission 19 days after continuity date -> Not eligible (initial waiting period)', () => {
    const res = checkEligibility({
      member: { continuity_date: '2025-01-01', declared_diseases: [] },
      policy: basePolicy,
      hospital: baseHospital,
      diagnosis: baseDiag,
      procedure: baseProc,
      request: {
        kind: 'planned',
        accident: false,
        admission_at: '2025-01-20T09:00:00+05:30',
        expected_days: 3,
        estimate_total: 50000,
      },
      now: new Date('2025-01-19T09:00:00+05:30'),
    });

    expect(res.eligible).toBe(false);
    expect(res.failures.some((f) => f.rule === 'BR-02' && f.message.includes('19 of 30 days'))).toBe(true);
  });

  test('BR-02: Accident exempt from 30-day initial waiting period', () => {
    const res = checkEligibility({
      member: { continuity_date: '2025-01-01', declared_diseases: [] },
      policy: basePolicy,
      hospital: baseHospital,
      diagnosis: baseDiag,
      procedure: baseProc,
      request: {
        kind: 'emergency',
        accident: true,
        admission_at: '2025-01-20T09:00:00+05:30',
        expected_days: 3,
        estimate_total: 50000,
      },
      now: new Date('2025-01-20T11:00:00+05:30'),
    });

    expect(res.eligible).toBe(true);
  });

  test('AC-2: Cataract admission 14 months after continuity date -> Not eligible; eligible from 2027-01-01', () => {
    const res = checkEligibility({
      member: { continuity_date: '2025-01-01', declared_diseases: [] },
      policy: basePolicy,
      hospital: baseHospital,
      diagnosis: { code: 'H25', name: 'Cataract', is_specific_disease: 1 },
      procedure: { code: 'PROC-CAT', name: 'Cataract', is_day_care: 1 },
      request: {
        kind: 'planned',
        accident: false,
        admission_at: '2026-03-10T09:00:00+05:30',
        expected_days: 1,
        estimate_total: 40000,
      },
      now: new Date('2026-03-09T09:00:00+05:30'),
    });

    expect(res.eligible).toBe(false);
    const br03 = res.failures.find((f) => f.rule === 'BR-03');
    expect(br03).toBeDefined();
    expect(br03.eligible_from).toBe('2027-01-01');
  });

  test('AC-3: Emergency filed 3 days after admission -> Refused: 48-hour rule', () => {
    const res = checkEligibility({
      member: { continuity_date: '2024-01-01', declared_diseases: [] },
      policy: basePolicy,
      hospital: baseHospital,
      diagnosis: baseDiag,
      procedure: baseProc,
      request: {
        kind: 'emergency',
        accident: false,
        admission_at: '2026-12-10T10:00:00+05:30',
        expected_days: 3,
        estimate_total: 40000,
      },
      now: new Date('2026-12-13T10:00:00+05:30'),
    });

    expect(res.eligible).toBe(false);
    expect(res.failures.some((f) => f.rule === 'BR-06' && f.message.includes('48-hour rule'))).toBe(true);
  });

  test('BR-04: Returns EVERY failed check instead of stopping at the first', () => {
    const res = checkEligibility({
      member: { continuity_date: '2025-01-01', declared_diseases: [] },
      policy: { ...basePolicy, premium_paid: 0 },
      hospital: { ...baseHospital, suspended: 1 },
      diagnosis: { code: 'H25', name: 'Cataract', is_specific_disease: 1 },
      procedure: baseProc,
      request: {
        kind: 'planned',
        accident: false,
        admission_at: '2025-01-20T10:00:00+05:30',
        expected_days: 2,
        estimate_total: 50000,
      },
      now: new Date('2025-01-19T10:00:00+05:30'),
    });

    const rules = new Set(res.failures.map((f) => f.rule));
    expect(rules.has('BR-01')).toBe(true);
    expect(rules.has('BR-02')).toBe(true);
    expect(rules.has('BR-03')).toBe(true);
    expect(rules.has('BR-05')).toBe(true);
  });
});

describe('FSM & Time Rules', () => {
  test('AC-6: Desk cannot approve; MO cannot reject with 5-char remark', () => {
    const deskApprove = validateTransition({
      currentStatus: 'Under review',
      event: 'approve',
      role: 'hospital_desk',
    });
    expect(deskApprove.ok).toBe(false);
    expect(deskApprove.status).toBe(403);

    const shortReject = validateTransition({
      currentStatus: 'Under review',
      event: 'reject',
      role: 'medical_officer',
      remark: 'short',
    });
    expect(shortReject.ok).toBe(false);
    expect(shortReject.status).toBe(400);
  });

  test('Illegal move refused (Draft -> Approved directly)', () => {
    const res = validateTransition({
      currentStatus: 'Draft',
      event: 'approve',
      role: 'medical_officer',
    });
    expect(res.ok).toBe(false);
    expect(res.status).toBe(409);
  });

  test('Actual days counted as each started 24 hours', () => {
    expect(calculateActualDays('2026-12-10T10:00:00Z', '2026-12-10T20:00:00Z')).toMatchObject({
      valid: true,
      actualDays: 1,
      under24h: true,
    });
    expect(calculateActualDays('2026-12-10T10:00:00Z', '2026-12-11T11:00:00Z')).toMatchObject({
      valid: true,
      actualDays: 2,
      under24h: false,
    });
  });
});
