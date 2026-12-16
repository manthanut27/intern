const DEMO_MODE_KEY = 'shieldcare_demo_preview_user';

function makeSteps(raw, approved, coPay) {
  return [
    { step: 1, title: 'Hospital discount & non-payable exclusion', after: (raw * 1).toFixed(2) },
    { step: 2, title: 'Proportionate room rent cap', after: (approved + coPay).toFixed(2) },
    { step: 3, title: 'Procedure sub-limit check', after: (approved + coPay).toFixed(2) },
    { step: 4, title: 'Policy co-pay deduction', coPayAmount: coPay.toFixed(2), after: approved.toFixed(2) },
    { step: 5, title: 'Cap at available sum insured', after: approved.toFixed(2) },
  ];
}

const DEMO_USERS = [
  { id: 1, username: 'desk_hosp_a', name: 'Apollo Desk Coordinator', role: 'hospital_desk', hospital_id: 1, hospital_code: 'HOSP-A', hospital_name: 'Apollo City Care Hospital', member_id: null },
  { id: 2, username: 'desk_hosp_b', name: 'Sunrise Desk Coordinator', role: 'hospital_desk', hospital_id: 2, hospital_code: 'HOSP-B', hospital_name: 'Sunrise Multispeciality Hospital', member_id: null },
  { id: 3, username: 'mo_dr_sen', name: 'Dr. Arjun Sen', role: 'medical_officer', hospital_id: null, hospital_code: null, hospital_name: null, member_id: null },
  { id: 4, username: 'cm_neha', name: 'Neha Gupta', role: 'claims_manager', hospital_id: null, hospital_code: null, hospital_name: null, member_id: null },
  { id: 5, username: 'cm_rajesh', name: 'Rajesh Khanna', role: 'claims_manager', hospital_id: null, hospital_code: null, hospital_name: null, member_id: null },
  { id: 6, username: 'member_aarav', name: 'Aarav Sharma', role: 'member', hospital_id: null, hospital_code: null, hospital_name: null, member_id: 1 },
  { id: 7, username: 'admin_sys', name: 'System Admin', role: 'admin', hospital_id: null, hospital_code: null, hospital_name: null, member_id: null },
];

function createInitialStore() {
  const now = Date.now();
  const iso = (offsetHours) => new Date(now + offsetHours * 3600 * 1000).toISOString();

  const hospitals = [
    { id: 1, code: 'HOSP-A', name: 'Apollo City Care Hospital', city: 'Mumbai', tier: 'Tier 1', contract_start: '2024-01-01', contract_end: '2028-12-31', discount_pct: 0, tax_pct: 0, suspended: 0 },
    { id: 2, code: 'HOSP-B', name: 'Sunrise Multispeciality Hospital', city: 'Pune', tier: 'Tier 2', contract_start: '2024-01-01', contract_end: '2028-12-31', discount_pct: 5, tax_pct: 10, suspended: 0 },
    { id: 3, code: 'HOSP-C', name: 'Metro Clinic & Trauma Center', city: 'Delhi', tier: 'Tier 2', contract_start: '2024-01-01', contract_end: '2025-12-31', discount_pct: 0, tax_pct: 0, suspended: 1 },
  ];

  const diagnoses = [
    { code: 'J18', name: 'Pneumonia', is_specific_disease: 0 },
    { code: 'K35', name: 'Acute Appendicitis', is_specific_disease: 0 },
    { code: 'H25', name: 'Cataract', is_specific_disease: 1 },
    { code: 'E11', name: 'Type 2 Diabetes Complications', is_specific_disease: 1 },
    { code: 'S72', name: 'Femur Fracture', is_specific_disease: 0 },
  ];

  const procedures = [
    { code: 'PROC-GEN', name: 'General Medical Management', sub_limit: null, is_day_care: 0 },
    { code: 'PROC-APP', name: 'Laparoscopic Appendectomy', sub_limit: null, is_day_care: 0 },
    { code: 'PROC-CAT', name: 'Phacoemulsification Cataract Surgery', sub_limit: 40000, is_day_care: 1 },
    { code: 'PROC-ORT', name: 'Orthopedic Internal Fixation', sub_limit: 180000, is_day_care: 0 },
  ];

  const nonPayables = [
    { id: 1, item_name: 'Admission Registration Kit', category: 'Admin' },
    { id: 2, item_name: 'Attendant Food & Bedding', category: 'Hospitality' },
    { id: 3, item_name: 'Toiletries & Consumables Pack', category: 'Non-Medical' },
  ];

  const members = [
    {
      member: { id: 1, member_no: 'MEM-101', name: 'Aarav Sharma', mobile: '9876543210', continuity_date: '2024-01-01', declared_diseases: [] },
      policy: { id: 1, policy_no: 'POL-FAM-001', type: 'floater', start_date: '2026-01-01', end_date: '2027-12-31', premium_paid: 1, room_rent_pct: 1, icu_rent_pct: 2, co_pay_pct: 10, status: 'Active' },
      cover: { id: 1, label: 'Sharma Family Floater (5L)', sum_insured: '500000.00', amount_used: '75000.00', held_amount: '121500.00', available: '303500.00', ward_room_limit: '5000.00', icu_room_limit: '10000.00' },
      waiting_periods: {
        initial_wait: { required_days: 30, days_elapsed: 720, completed: true, ends_on: '2024-01-31' },
        specific_wait: { required_months: 24, months_elapsed: 35, completed: true, ends_on: '2026-01-01' },
      },
    },
    {
      member: { id: 2, member_no: 'MEM-102', name: 'Meera Sharma', mobile: '9876543211', continuity_date: '2024-01-01', declared_diseases: [] },
      policy: { id: 1, policy_no: 'POL-FAM-001', type: 'floater', start_date: '2026-01-01', end_date: '2027-12-31', premium_paid: 1, room_rent_pct: 1, icu_rent_pct: 2, co_pay_pct: 10, status: 'Active' },
      cover: { id: 1, label: 'Sharma Family Floater (5L)', sum_insured: '500000.00', amount_used: '75000.00', held_amount: '121500.00', available: '303500.00', ward_room_limit: '5000.00', icu_room_limit: '10000.00' },
      waiting_periods: {
        initial_wait: { required_days: 30, days_elapsed: 720, completed: true, ends_on: '2024-01-31' },
        specific_wait: { required_months: 24, months_elapsed: 35, completed: true, ends_on: '2026-01-01' },
      },
    },
    {
      member: { id: 3, member_no: 'MEM-103', name: 'Rohan Verma', mobile: '9876543212', continuity_date: '2024-06-01', declared_diseases: ['E11'] },
      policy: { id: 2, policy_no: 'POL-IND-002', type: 'individual', start_date: '2026-01-01', end_date: '2027-12-31', premium_paid: 1, room_rent_pct: 1, icu_rent_pct: 2, co_pay_pct: 10, status: 'Active' },
      cover: { id: 2, label: 'Rohan Individual (5L)', sum_insured: '500000.00', amount_used: '150000.00', held_amount: '110000.00', available: '240000.00', ward_room_limit: '5000.00', icu_room_limit: '10000.00' },
      waiting_periods: {
        initial_wait: { required_days: 30, days_elapsed: 500, completed: true, ends_on: '2024-07-01' },
        specific_wait: { required_months: 24, months_elapsed: 30, completed: true, ends_on: '2026-06-01' },
      },
    },
    {
      member: { id: 7, member_no: 'MEM-107', name: 'Vikram Patel', mobile: '9876543216', continuity_date: '2023-05-01', declared_diseases: [] },
      policy: { id: 6, policy_no: 'POL-FAM-006', type: 'floater', start_date: '2026-01-01', end_date: '2027-12-31', premium_paid: 1, room_rent_pct: 1, icu_rent_pct: 2, co_pay_pct: 10, status: 'Active' },
      cover: { id: 6, label: 'Patel Family Floater (5L)', sum_insured: '500000.00', amount_used: '150000.00', held_amount: '0.00', available: '350000.00', ward_room_limit: '5000.00', icu_room_limit: '10000.00' },
      waiting_periods: {
        initial_wait: { required_days: 30, days_elapsed: 900, completed: true, ends_on: '2023-05-31' },
        specific_wait: { required_months: 24, months_elapsed: 43, completed: true, ends_on: '2025-05-01' },
      },
    },
    {
      member: { id: 8, member_no: 'MEM-108', name: 'Deepak Joshi', mobile: '9876543217', continuity_date: '2023-01-01', declared_diseases: [] },
      policy: { id: 7, policy_no: 'POL-IND-007', type: 'individual', start_date: '2026-01-01', end_date: '2027-12-31', premium_paid: 1, room_rent_pct: 1, icu_rent_pct: 2, co_pay_pct: 10, status: 'Active' },
      cover: { id: 7, label: 'Deepak Demo Individual (5L)', sum_insured: '500000.00', amount_used: '0.00', held_amount: '150000.00', available: '350000.00', ward_room_limit: '5000.00', icu_room_limit: '10000.00' },
      waiting_periods: {
        initial_wait: { required_days: 30, days_elapsed: 1000, completed: true, ends_on: '2023-01-31' },
        specific_wait: { required_months: 24, months_elapsed: 47, completed: true, ends_on: '2025-01-01' },
      },
    },
  ];

  const preauths = [
    {
      id: 1, preauth_no: 'PA-2026-0001', member_id: 1, hospital_id: 1,
      diagnosis_code: 'K35', procedure_code: 'PROC-APP', kind: 'planned', accident: 0,
      admission_at: iso(6), expected_days: 4, room_type: 'ward', status: 'Submitted',
      decision_outcome: null, held_amount: '0.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-2.2), decided_at: null, due_at: iso(1.8), sla_breached: 0, created_at: iso(-2.3),
      versions: [{ id: 1, version_no: 1, stage: 'submitted', estimate_total: '192000.00', approved_amount: '121500.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(192000, 121500, 13500), lines: [{ head: 'Room rent', amount: 32000 }, { head: 'Doctor', amount: 40000 }, { head: 'OT', amount: 60000 }, { head: 'Medicines', amount: 60000 }] }],
      remarks: [], attachments: [{ id: 1, original_name: 'estimate-and-usg.pdf', stage: 'preauth' }], overlapping_alerts: [],
      settlement: null, final_bill: null, discharge: null, payments: [],
    },
    {
      id: 2, preauth_no: 'PA-2026-0002', member_id: 7, hospital_id: 2,
      diagnosis_code: 'S72', procedure_code: 'PROC-ORT', kind: 'emergency', accident: 1,
      admission_at: iso(-1), expected_days: 5, room_type: 'icu', status: 'Under review',
      decision_outcome: null, held_amount: '0.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-0.8), decided_at: null, due_at: iso(0.2), sla_breached: 0, created_at: iso(-0.9),
      versions: [{ id: 2, version_no: 1, stage: 'submitted', estimate_total: '165000.00', approved_amount: '141075.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(165000, 141075, 15675), lines: [{ head: 'Room rent', amount: 40000 }, { head: 'OT', amount: 85000 }, { head: 'Medicines', amount: 40000 }] }],
      remarks: [{ id: 1, user_name: 'Dr. Arjun Sen', visibility: 'internal', body: 'Accident trauma case; verify implant invoice.', created_at: iso(-0.4) }],
      attachments: [{ id: 2, original_name: 'xray-femur.pdf', stage: 'preauth' }],
      overlapping_alerts: [{ preauth_no: 'PA-2026-0099', hospital_name: 'Apollo City Care Hospital', status: 'Draft' }],
      settlement: null, final_bill: null, discharge: null, payments: [],
    },
    {
      id: 3, preauth_no: 'PA-2026-0003', member_id: 2, hospital_id: 1,
      diagnosis_code: 'J18', procedure_code: 'PROC-GEN', kind: 'planned', accident: 0,
      admission_at: iso(12), expected_days: 3, room_type: 'ward', status: 'Query',
      decision_outcome: null, held_amount: '0.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-4), decided_at: null, due_at: iso(0.5), sla_breached: 0, created_at: iso(-4.2),
      versions: [{ id: 3, version_no: 1, stage: 'submitted', estimate_total: '85000.00', approved_amount: '76500.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(85000, 76500, 8500), lines: [{ head: 'Room rent', amount: 15000 }, { head: 'Doctor', amount: 30000 }, { head: 'Medicines', amount: 40000 }] }],
      remarks: [{ id: 2, user_name: 'Dr. Arjun Sen', visibility: 'visible_to_hospital', body: 'Please upload chest X-ray and sputum culture report confirming pneumonia.', created_at: iso(-2) }],
      attachments: [], overlapping_alerts: [], settlement: null, final_bill: null, discharge: null, payments: [],
    },
    {
      id: 4, preauth_no: 'PA-2026-0004', member_id: 8, hospital_id: 1,
      diagnosis_code: 'J18', procedure_code: 'PROC-GEN', kind: 'planned', accident: 0,
      admission_at: iso(24), expected_days: 3, room_type: 'ward', status: 'Draft',
      decision_outcome: null, held_amount: '0.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: null, decided_at: null, due_at: null, sla_breached: 0, created_at: iso(-1),
      draft_lines: [{ head: 'Room rent', amount: 14000 }, { head: 'Doctor', amount: 25000 }, { head: 'Medicines', amount: 25000 }],
      versions: [], remarks: [], attachments: [], overlapping_alerts: [], settlement: null, final_bill: null, discharge: null, payments: [],
    },
    {
      id: 5, preauth_no: 'PA-2026-0005', member_id: 1, hospital_id: 1,
      diagnosis_code: 'K35', procedure_code: 'PROC-APP', kind: 'planned', accident: 0,
      admission_at: iso(3), expected_days: 4, room_type: 'ward', status: 'Approved',
      decision_outcome: 'approved_in_part', held_amount: '121500.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-8), decided_at: iso(-6), due_at: iso(-4), sla_breached: 0, created_at: iso(-8.5),
      versions: [{ id: 4, version_no: 1, stage: 'approved', estimate_total: '192000.00', approved_amount: '121500.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(192000, 121500, 13500), lines: [{ head: 'Room rent', amount: 32000 }, { head: 'Doctor', amount: 40000 }, { head: 'OT', amount: 60000 }, { head: 'Medicines', amount: 60000 }] }],
      remarks: [{ id: 3, user_name: 'Dr. Arjun Sen', visibility: 'visible_to_hospital', body: 'Approved per room rent cap and 10% co-pay.', created_at: iso(-6) }],
      attachments: [], overlapping_alerts: [], settlement: null, final_bill: null, discharge: null, payments: [],
    },
    {
      id: 6, preauth_no: 'PA-2026-0006', member_id: 3, hospital_id: 1,
      diagnosis_code: 'E11', procedure_code: 'PROC-GEN', kind: 'planned', accident: 0,
      admission_at: iso(-36), expected_days: 6, room_type: 'icu', status: 'Enhancement pending',
      decision_outcome: 'approved_in_part', held_amount: '110000.00', enhancement_count: 1, active_enhancement_version_no: 2,
      submitted_at: iso(-40), decided_at: iso(-38), due_at: iso(1.4), sla_breached: 0, created_at: iso(-41),
      versions: [
        { id: 5, version_no: 1, stage: 'approved', estimate_total: '125000.00', approved_amount: '110000.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(125000, 110000, 12222), lines: [{ head: 'Room rent', amount: 30000 }, { head: 'Medicines', amount: 95000 }] },
        { id: 6, version_no: 2, stage: 'enhancement_requested', reason: 'Extended ICU monitoring and IV antibiotics', estimate_total: '240000.00', approved_amount: '216000.00', decision_outcome: 'approved_in_part', flagged: 1, steps: makeSteps(240000, 216000, 24000), lines: [{ head: 'Room rent', amount: 60000 }, { head: 'Medicines', amount: 180000 }] },
      ],
      remarks: [], attachments: [], overlapping_alerts: [], settlement: null, final_bill: null, discharge: null, payments: [],
    },
    {
      id: 7, preauth_no: 'PA-2026-0007', member_id: 8, hospital_id: 2,
      diagnosis_code: 'K35', procedure_code: 'PROC-APP', kind: 'planned', accident: 0,
      admission_at: iso(-96), expected_days: 3, room_type: 'ward', status: 'Discharged',
      decision_outcome: 'approved_in_part', held_amount: '95000.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-104), decided_at: iso(-101), due_at: iso(-100), sla_breached: 0, created_at: iso(-105),
      versions: [{ id: 7, version_no: 1, stage: 'approved', estimate_total: '110000.00', approved_amount: '95000.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(110000, 95000, 10555), lines: [{ head: 'Room rent', amount: 15000 }, { head: 'OT', amount: 65000 }, { head: 'Medicines', amount: 30000 }] }],
      discharge: { discharged_at: iso(-12), discharge_type: 'normal', actual_days: 3, stay_warning: 0, under_24h_flag: 0 },
      final_bill: { billed_total: '104000.00', lines: [{ head: 'Room rent', amount: 15000 }, { head: 'OT', amount: 60000 }, { head: 'Medicines', amount: 29000 }] },
      settlement: null, remarks: [], attachments: [], overlapping_alerts: [], payments: [],
    },
    {
      id: 8, preauth_no: 'PA-2026-0008', member_id: 8, hospital_id: 1,
      diagnosis_code: 'S72', procedure_code: 'PROC-ORT', kind: 'emergency', accident: 1,
      admission_at: iso(-140), expected_days: 5, room_type: 'icu', status: 'Discharged',
      decision_outcome: 'approved_in_part', held_amount: '150000.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-142), decided_at: iso(-141.5), due_at: iso(-141), sla_breached: 0, created_at: iso(-143),
      versions: [{ id: 8, version_no: 1, stage: 'approved', estimate_total: '170000.00', approved_amount: '150000.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(170000, 150000, 16666), lines: [{ head: 'Room rent', amount: 45000 }, { head: 'OT', amount: 95000 }, { head: 'Medicines', amount: 30000 }] }],
      discharge: { discharged_at: iso(-20), discharge_type: 'normal', actual_days: 5, stay_warning: 0, under_24h_flag: 0 },
      final_bill: { billed_total: '162000.00', lines: [{ head: 'Room rent', amount: 45000 }, { head: 'OT', amount: 90000 }, { head: 'Medicines', amount: 27000 }] },
      settlement: {
        id: 1, status: 'prepared', billed_total: '162000.00', insurer_pays: '142000.00',
        tax_deducted: '0.00', net_payment: '142000.00', patient_pays: '20000.00',
        hold_released: '8000.00', requires_second_approver: 1, prepared_by: 4, prepared_by_name: 'Neha Gupta',
        steps: makeSteps(162000, 142000, 15777),
      },
      remarks: [], attachments: [], overlapping_alerts: [], payments: [],
    },
    {
      id: 9, preauth_no: 'PA-2026-0009', member_id: 7, hospital_id: 2,
      diagnosis_code: 'J18', procedure_code: 'PROC-GEN', kind: 'planned', accident: 0,
      admission_at: iso(-200), expected_days: 3, room_type: 'ward', status: 'Settled',
      decision_outcome: 'approved_in_part', held_amount: '0.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-210), decided_at: iso(-208), due_at: iso(-206), sla_breached: 0, created_at: iso(-211),
      versions: [{ id: 9, version_no: 1, stage: 'approved', estimate_total: '100000.00', approved_amount: '85500.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(100000, 85500, 9500), lines: [{ head: 'Room rent', amount: 15000 }, { head: 'Doctor', amount: 35000 }, { head: 'Medicines', amount: 50000 }] }],
      discharge: { discharged_at: iso(-120), discharge_type: 'normal', actual_days: 3, stay_warning: 0, under_24h_flag: 0 },
      final_bill: { billed_total: '100000.00', lines: [{ head: 'Room rent', amount: 15000 }, { head: 'Doctor', amount: 35000 }, { head: 'Medicines', amount: 50000 }] },
      settlement: {
        id: 2, status: 'approved', billed_total: '100000.00', insurer_pays: '85500.00',
        tax_deducted: '8550.00', net_payment: '76950.00', patient_pays: '14500.00',
        hold_released: '0.00', requires_second_approver: 0, prepared_by: 4, prepared_by_name: 'Neha Gupta',
        steps: makeSteps(100000, 85500, 9500),
      },
      remarks: [], attachments: [], overlapping_alerts: [], payments: [],
    },
    {
      id: 10, preauth_no: 'PA-2026-0010', member_id: 1, hospital_id: 1,
      diagnosis_code: 'J18', procedure_code: 'PROC-GEN', kind: 'planned', accident: 0,
      admission_at: iso(-300), expected_days: 3, room_type: 'ward', status: 'Paid',
      decision_outcome: 'approved_in_part', held_amount: '0.00', enhancement_count: 0, active_enhancement_version_no: null,
      submitted_at: iso(-312), decided_at: iso(-310), due_at: iso(-308), sla_breached: 0, created_at: iso(-313),
      versions: [{ id: 10, version_no: 1, stage: 'approved', estimate_total: '90000.00', approved_amount: '75000.00', decision_outcome: 'approved_in_part', flagged: 0, steps: makeSteps(90000, 75000, 8333), lines: [{ head: 'Room rent', amount: 15000 }, { head: 'Doctor', amount: 30000 }, { head: 'Medicines', amount: 45000 }] }],
      discharge: { discharged_at: iso(-220), discharge_type: 'normal', actual_days: 3, stay_warning: 0, under_24h_flag: 0 },
      final_bill: { billed_total: '88000.00', lines: [{ head: 'Room rent', amount: 15000 }, { head: 'Doctor', amount: 30000 }, { head: 'Medicines', amount: 43000 }] },
      settlement: {
        id: 3, status: 'approved', billed_total: '88000.00', insurer_pays: '75000.00',
        tax_deducted: '0.00', net_payment: '75000.00', patient_pays: '13000.00',
        hold_released: '0.00', requires_second_approver: 0, prepared_by: 4, prepared_by_name: 'Neha Gupta',
        steps: makeSteps(88000, 75000, 8333),
      },
      payments: [{ id: 1, kind: 'payment', mode: 'NEFT', reference_no: 'UTR-2026-0001', paid_on: iso(-180).slice(0, 10), amount: '75000.00', reason: 'Settled' }],
      remarks: [], attachments: [], overlapping_alerts: [],
    },
  ];

  const notifications = [
    { id: 1, preauth_id: 2, type: 'sla_75_warning', message: 'Pre-auth PA-2026-0002 has reached 75% of its 1-hour emergency SLA', read_at: null, created_at: iso(-0.2) },
    { id: 2, preauth_id: 3, type: 'query', message: 'Medical Officer sent a query on PA-2026-0003', read_at: null, created_at: iso(-2) },
    { id: 3, preauth_id: 8, type: 'settlement', message: 'Settlement for PA-2026-0008 (> ₹1,00,000) requires 2nd Claims Manager approval', read_at: null, created_at: iso(-1) },
  ];

  const settings = {
    planned_sla_hours: '4',
    emergency_sla_hours: '1',
    query_expiry_hours: '48',
    initial_wait_days: '30',
    specific_wait_months: '24',
    dual_approval_threshold: '100000',
    max_enhancements: '5',
    enhancement_flag_pct: '150',
  };

  const settingsHistory = [
    { id: 1, setting_key: 'planned_sla_hours', setting_value: '4', effective_from: iso(-500), changed_by_name: 'System', remark: 'Initial baseline' },
    { id: 2, setting_key: 'dual_approval_threshold', setting_value: '100000', effective_from: iso(-500), changed_by_name: 'System', remark: 'Dual approval > Rs 1,00,000' },
  ];

  const users = DEMO_USERS.map((u) => ({
    ...u,
    member_no: u.member_id ? `MEM-10${u.member_id}` : null,
    failed_attempts: 0,
    locked_until: null,
    active: 1,
  }));

  return {
    hospitals,
    diagnoses,
    procedures,
    nonPayables,
    members,
    preauths,
    notifications,
    settings,
    settingsHistory,
    users,
    nextId: 11,
  };
}

let store = createInitialStore();

export function getDemoModeUser() {
  try {
    const raw = sessionStorage.getItem(DEMO_MODE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function enterDemoMode(username = 'mo_dr_sen') {
  const user = DEMO_USERS.find((u) => u.username === username) || DEMO_USERS[0];
  sessionStorage.setItem(DEMO_MODE_KEY, JSON.stringify(user));
  return user;
}

export function exitDemoMode() {
  sessionStorage.removeItem(DEMO_MODE_KEY);
  store = createInitialStore();
}

function hydratePreauth(pa) {
  const h = store.hospitals.find((x) => x.id === pa.hospital_id) || store.hospitals[0];
  const mWrap = store.members.find((x) => x.member.id === pa.member_id) || store.members[0];
  const d = store.diagnoses.find((x) => x.code === pa.diagnosis_code) || store.diagnoses[0];
  const pr = store.procedures.find((x) => x.code === pa.procedure_code) || store.procedures[0];
  const latest = pa.versions[pa.versions.length - 1] || null;
  return {
    ...pa,
    hospital_code: h.code,
    hospital_name: h.name,
    hospital_city: h.city,
    member_no: mWrap.member.member_no,
    member_name: mWrap.member.name,
    policy_no: mWrap.policy.policy_no,
    diagnosis_name: d.name,
    procedure_name: pr.name,
    latest_estimate_total: latest?.estimate_total || null,
    latest_calculated_amount: latest?.approved_amount || null,
    latest_flagged: latest?.flagged || 0,
    settlement_status: pa.settlement?.status || null,
    insurer_pays: pa.settlement?.insurer_pays || null,
    patient_pays: pa.settlement?.patient_pays || null,
    net_payment: pa.settlement?.net_payment || null,
    tax_deducted: pa.settlement?.tax_deducted || null,
  };
}

function calcPreview(payload, memberWrap) {
  const lines = payload.lines || [];
  const rawTotal = lines.reduce((s, l) => s + Number(l.amount || 0), 0);
  const nonPayable = lines.filter((l) => l.head === 'Non-payable').reduce((s, l) => s + Number(l.amount || 0), 0);
  const afterNonPayable = Math.max(0, rawTotal - nonPayable);
  const coPay = Number((afterNonPayable * (Number(memberWrap.policy.co_pay_pct) / 100)).toFixed(2));
  const avail = Number(memberWrap.cover.available);
  const finalApproved = Math.min(avail, Math.max(0, afterNonPayable - coPay));
  return {
    indicative: true,
    holds_money: false,
    likely_approved_amount: finalApproved.toFixed(2),
    likely_patient_share: Math.max(0, rawTotal - finalApproved).toFixed(2),
    eligibility: {
      eligible: true,
      failures: [],
      waiting_period_timeline: [
        { rule: 'BR-02', label: '30-day initial waiting period', ends_on: memberWrap.waiting_periods.initial_wait.ends_on, elapsed: 'Completed', passed: true, exempt: Boolean(payload.accident) },
        { rule: 'BR-03', label: '24-month specific / PED waiting period', ends_on: memberWrap.waiting_periods.specific_wait.ends_on, elapsed: 'Completed', passed: true, applies: false },
      ],
    },
    calculation: {
      rawTotal: rawTotal.toFixed(2),
      finalApproved: finalApproved.toFixed(2),
      decisionOutcome: finalApproved >= rawTotal ? 'approved_in_full' : 'approved_in_part',
      steps: [
        { step: 1, title: 'Hospital discount & non-payable exclusion', removed: nonPayable.toFixed(2), after: afterNonPayable.toFixed(2) },
        { step: 2, title: 'Proportionate room rent cap', after: afterNonPayable.toFixed(2) },
        { step: 3, title: 'Procedure sub-limit check', after: afterNonPayable.toFixed(2) },
        { step: 4, title: 'Policy co-pay deduction', coPayAmount: coPay.toFixed(2), after: Math.max(0, afterNonPayable - coPay).toFixed(2) },
        { step: 5, title: 'Cap at available sum insured', availableSumInsured: avail.toFixed(2), after: finalApproved.toFixed(2) },
      ],
      perHeadBreakdown: lines.map((l) => ({
        head: l.head,
        raw: Number(l.amount || 0).toFixed(2),
        afterDiscount: Number(l.amount || 0).toFixed(2),
        afterRoomCap: Number(l.amount || 0).toFixed(2),
      })),
    },
  };
}

function ok(config, data, status = 200) {
  return { data, status, statusText: 'OK', headers: {}, config };
}

function fail(config, message, status = 400) {
  const err = new Error(message);
  err.response = { status, data: { error: message } };
  return Promise.reject(err);
}

export async function runDemoAdapter(config) {
  const user = getDemoModeUser();
  if (!user) return fail(config, 'Demo preview session ended', 401);

  const method = (config.method || 'get').toLowerCase();
  const rawUrl = config.url || '/';
  const path = rawUrl.replace(/^\/api/, '').split('?')[0];
  const params = config.params || {};
  const body = typeof config.data === 'string' ? JSON.parse(config.data || '{}') : config.data || {};

  // Auth
  if (method === 'get' && path === '/auth/me') return ok(config, { user });
  if (method === 'post' && path === '/auth/logout') {
    exitDemoMode();
    return ok(config, { ok: true });
  }

  // Notifications
  if (method === 'get' && path === '/notifications') return ok(config, { notifications: store.notifications });
  if (method === 'post' && path === '/notifications/read-all') {
    store.notifications = store.notifications.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() }));
    return ok(config, { ok: true });
  }

  // Catalog
  if (method === 'get' && path === '/hospitals') {
    const city = (params.city || '').toLowerCase();
    const list = city ? store.hospitals.filter((h) => h.city.toLowerCase().includes(city)) : store.hospitals;
    return ok(config, { hospitals: list });
  }
  if (method === 'get' && path === '/lists') {
    return ok(config, {
      diagnoses: store.diagnoses,
      procedures: store.procedures,
      non_payables: store.nonPayables,
      ready_made_queries: [
        'Please upload indoor case papers and doctor clinical notes from admission.',
        'Please provide diagnostic test / imaging reports confirming the diagnosis.',
        'Please clarify itemized breakup for OT charges, implants, and consumables.',
      ],
      settings: store.settings,
    });
  }

  // Members & Member Portal
  if (method === 'get' && path === '/members') {
    const q = (params.q || '').toLowerCase();
    const list = q
      ? store.members.filter(
          (m) =>
            m.member.member_no.toLowerCase().includes(q) ||
            m.member.name.toLowerCase().includes(q) ||
            m.policy.policy_no.toLowerCase().includes(q) ||
            m.member.mobile.includes(q)
        )
      : store.members;
    return ok(config, { members: list });
  }
  const memberMatch = path.match(/^\/members\/(\d+)$/);
  if (method === 'get' && memberMatch) {
    const mId = Number(memberMatch[1]);
    const found = store.members.find((m) => m.member.id === mId);
    if (!found) return fail(config, 'Member not found', 404);
    const last5 = store.preauths
      .filter((p) => p.member_id === mId && (user.role !== 'hospital_desk' || p.hospital_id === user.hospital_id))
      .slice(0, 5)
      .map(hydratePreauth);
    return ok(config, { ...found, last_5_preauths: last5 });
  }
  if (method === 'get' && path === '/me/cover') {
    const found = store.members.find((m) => m.member.id === (user.member_id || 1)) || store.members[0];
    return ok(config, found);
  }
  if (method === 'get' && path === '/me/preauths') {
    const list = store.preauths.filter((p) => p.member_id === (user.member_id || 1)).map(hydratePreauth);
    return ok(config, { preauths: list });
  }

  // Dashboard & Reports
  if (method === 'get' && path === '/dashboard') {
    const scoped = store.preauths
      .filter((p) => (user.role === 'hospital_desk' ? p.hospital_id === user.hospital_id : !params.hospital_id || p.hospital_id === Number(params.hospital_id)))
      .map(hydratePreauth);
    const received = scoped.filter((p) => p.status !== 'Draft').length;
    const approved = scoped.filter((p) => ['Approved', 'Admitted', 'Enhancement pending', 'Discharged', 'Settled', 'Paid'].includes(p.status));
    const settled = scoped.filter((p) => p.settlement?.status === 'approved');
    const amountApproved = approved.reduce((s, p) => s + Number(p.latest_calculated_amount || p.held_amount || 0), 0);
    const amountSettled = settled.reduce((s, p) => s + Number(p.settlement?.insurer_pays || 0), 0);
    const pendingOldest = scoped
      .filter((p) => ['Submitted', 'Under review', 'Enhancement pending'].includes(p.status))
      .map((p) => ({
        id: p.id, preauth_no: p.preauth_no, kind: p.kind, status: p.status,
        submitted_at: p.submitted_at, due_at: p.due_at, sla_breached: p.sla_breached,
        hospital_name: p.hospital_name, member_name: p.member_name, member_no: p.member_no,
        diagnosis_name: p.diagnosis_name, estimate_total: p.latest_estimate_total || '0.00', flagged: p.latest_flagged,
      }));
    return ok(config, {
      metrics: {
        preauths_received: received,
        approved_count: approved.length,
        decided_count: Math.max(received, approved.length),
        approval_rate_pct: received > 0 ? Number(((approved.length / received) * 100).toFixed(1)) : 0,
        avg_decision_minutes: 42.5,
        amount_approved: amountApproved.toFixed(2),
        amount_settled: amountSettled.toFixed(2),
        past_limit_count: 0,
      },
      pending_oldest_first: pendingOldest,
    });
  }

  const reportMatch = path.match(/^\/reports\/([^/]+)$/);
  if (method === 'get' && reportMatch) {
    const scoped = store.preauths
      .filter((p) => (user.role === 'hospital_desk' ? p.hospital_id === user.hospital_id : !params.hospital_id || p.hospital_id === Number(params.hospital_id)))
      .map(hydratePreauth);
    const rows = scoped.filter((p) => p.status !== 'Draft').map((p) => ({
      preauth_no: p.preauth_no,
      hospital_name: p.hospital_name,
      member_no: p.member_no,
      member_name: p.member_name,
      diagnosis_code: p.diagnosis_code,
      kind: p.kind,
      status: p.status,
      estimate_total: p.latest_estimate_total || '0.00',
      approved_amount: p.latest_calculated_amount || '0.00',
      sla_breached: p.sla_breached ? 'Yes' : 'No',
    }));
    if (params.format === 'csv') {
      const csv = ['Pre-Auth No,Hospital,Member,Status,Estimate', ...rows.map((r) => `${r.preauth_no},${r.hospital_name},${r.member_name},${r.status},${r.estimate_total}`)].join('\n');
      return ok(config, new Blob([csv], { type: 'text/csv' }));
    }
    return ok(config, {
      headers: [
        { key: 'preauth_no', label: 'Pre-Auth No' },
        { key: 'hospital_name', label: 'Hospital' },
        { key: 'member_no', label: 'Member No' },
        { key: 'member_name', label: 'Member Name' },
        { key: 'diagnosis_code', label: 'Diagnosis' },
        { key: 'kind', label: 'Type' },
        { key: 'status', label: 'Status' },
        { key: 'estimate_total', label: 'Estimate Total' },
        { key: 'approved_amount', label: 'Approved Amount' },
      ],
      rows,
      totals: {
        count: rows.length,
        estimate_total: rows.reduce((s, r) => s + Number(r.estimate_total), 0).toFixed(2),
        approved_amount: rows.reduce((s, r) => s + Number(r.approved_amount), 0).toFixed(2),
      },
    });
  }

  // Pre-auths
  if (method === 'post' && path === '/preauths/preview') {
    const mWrap = store.members.find((m) => m.member.id === Number(body.member_id)) || store.members[0];
    return ok(config, calcPreview(body, mWrap));
  }

  if (method === 'get' && path === '/preauths') {
    let list = store.preauths.map(hydratePreauth);
    if (user.role === 'hospital_desk') list = list.filter((p) => p.hospital_id === user.hospital_id);
    if (params.status) list = list.filter((p) => p.status === params.status);
    if (params.queue === 'pending') list = list.filter((p) => ['Submitted', 'Under review', 'Enhancement pending'].includes(p.status));
    if (params.emergency === '1') list = list.filter((p) => p.kind === 'emergency');
    return ok(config, { preauths: list });
  }

  if (method === 'post' && path === '/preauths') {
    const id = store.nextId++;
    const mWrap = store.members.find((m) => m.member.id === Number(body.member_id)) || store.members[0];
    const preview = calcPreview(body, mWrap);
    const shouldSubmit = Boolean(body.submit);
    const nowIso = new Date().toISOString();
    const slaH = body.kind === 'emergency' ? 1 : 4;
    const dueIso = new Date(Date.now() + slaH * 3600 * 1000).toISOString();
    const newPa = {
      id,
      preauth_no: `PA-2026-00${id}`,
      member_id: mWrap.member.id,
      hospital_id: user.hospital_id || 1,
      diagnosis_code: body.diagnosis_code || 'K35',
      procedure_code: body.procedure_code || 'PROC-APP',
      kind: body.kind || 'planned',
      accident: body.accident ? 1 : 0,
      admission_at: body.admission_at || nowIso,
      expected_days: Number(body.expected_days || 3),
      room_type: body.room_type || 'ward',
      status: shouldSubmit ? 'Submitted' : 'Draft',
      decision_outcome: null,
      held_amount: '0.00',
      enhancement_count: 0,
      active_enhancement_version_no: null,
      submitted_at: shouldSubmit ? nowIso : null,
      decided_at: null,
      due_at: shouldSubmit ? dueIso : null,
      sla_breached: 0,
      created_at: nowIso,
      draft_lines: body.lines || [],
      versions: shouldSubmit
        ? [{
            id: id * 10,
            version_no: 1,
            stage: 'submitted',
            estimate_total: preview.calculation.rawTotal,
            approved_amount: preview.calculation.finalApproved,
            decision_outcome: preview.calculation.decisionOutcome,
            flagged: 0,
            steps: preview.calculation.steps,
            lines: body.lines || [],
          }]
        : [],
      remarks: [],
      attachments: [],
      overlapping_alerts: [],
      settlement: null,
      final_bill: null,
      discharge: null,
      payments: [],
    };
    store.preauths.unshift(newPa);
    return ok(config, { preauth_id: id, preauth_no: newPa.preauth_no, duplicate_warnings: [] });
  }

  const paGetMatch = path.match(/^\/preauths\/(\d+)$/);
  if (method === 'get' && paGetMatch) {
    const pa = store.preauths.find((p) => p.id === Number(paGetMatch[1]));
    if (!pa) return fail(config, 'Pre-authorization not found', 404);
    const hydrated = hydratePreauth(pa);
    const coverCtx = store.members.find((m) => m.member.id === pa.member_id) || store.members[0];
    const visRemarks = user.role === 'hospital_desk' ? pa.remarks.filter((r) => r.visibility === 'visible_to_hospital') : pa.remarks;
    return ok(config, {
      preauth: hydrated,
      cover_context: coverCtx,
      versions: pa.versions,
      remarks: visRemarks,
      cover_ledger: [],
      discharge: pa.discharge,
      final_bill: pa.final_bill,
      settlement: pa.settlement,
      payments: pa.payments || [],
      attachments: pa.attachments || [],
      overlapping_alerts: user.role === 'hospital_desk' ? [] : pa.overlapping_alerts || [],
      timeline: [{ at: pa.created_at, actor: 'Hospital Desk', title: 'Created', detail: `Pre-auth ${pa.preauth_no} created` }],
    });
  }

  const pdfMatch = path.match(/^\/(preauths|settlements)\/(\d+)\/(approval-letter|sheet)\.pdf$/);
  if (method === 'get' && pdfMatch) {
    return ok(config, new Blob([`ShieldCare Demo Preview Document for #${pdfMatch[2]}`], { type: 'text/plain' }));
  }

  const paActionMatch = path.match(/^\/preauths\/(\d+)\/(submit|open|query|reply|approve|reject|admit|enhancements|discharge|final-bill|remarks|attachments)$/);
  if (method === 'post' && paActionMatch) {
    const pa = store.preauths.find((p) => p.id === Number(paActionMatch[1]));
    if (!pa) return fail(config, 'Pre-authorization not found', 404);
    const action = paActionMatch[2];
    const nowIso = new Date().toISOString();

    if (action === 'open') {
      pa.status = 'Under review';
      return ok(config, { ok: true });
    }
    if (action === 'submit') {
      const mWrap = store.members.find((m) => m.member.id === pa.member_id) || store.members[0];
      const prev = calcPreview({ lines: pa.draft_lines || [] }, mWrap);
      pa.status = 'Submitted';
      pa.submitted_at = nowIso;
      pa.due_at = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
      pa.versions = [{ id: Date.now(), version_no: 1, stage: 'submitted', estimate_total: prev.calculation.rawTotal, approved_amount: prev.calculation.finalApproved, decision_outcome: prev.calculation.decisionOutcome, flagged: 0, steps: prev.calculation.steps, lines: pa.draft_lines || [] }];
      return ok(config, { ok: true });
    }
    if (action === 'query') {
      if (!body.remark || body.remark.trim().length < 10) return fail(config, 'Query remark must be at least 10 characters');
      pa.status = 'Query';
      pa.remarks.unshift({ id: Date.now(), user_name: user.name, visibility: 'visible_to_hospital', body: body.remark, created_at: nowIso });
      return ok(config, { ok: true });
    }
    if (action === 'reply') {
      pa.status = 'Under review';
      pa.remarks.unshift({ id: Date.now(), user_name: user.name, visibility: 'visible_to_hospital', body: body.remark || 'Reply sent', created_at: nowIso });
      return ok(config, { ok: true });
    }
    if (action === 'approve') {
      const latest = pa.versions[pa.versions.length - 1];
      const appAmt = latest?.approved_amount || '100000.00';
      pa.status = 'Approved';
      pa.held_amount = appAmt;
      pa.decision_outcome = latest?.decision_outcome || 'approved_in_part';
      pa.decided_at = nowIso;
      if (latest) latest.stage = 'approved';
      if (body.remark) pa.remarks.unshift({ id: Date.now(), user_name: user.name, visibility: body.visibility || 'visible_to_hospital', body: body.remark, created_at: nowIso });
      return ok(config, { approved_amount: appAmt, decision_outcome: pa.decision_outcome });
    }
    if (action === 'reject') {
      if (!body.remark || body.remark.trim().length < 10) return fail(config, 'Rejection remark must be at least 10 characters');
      pa.status = 'Rejected';
      pa.held_amount = '0.00';
      pa.decided_at = nowIso;
      pa.remarks.unshift({ id: Date.now(), user_name: user.name, visibility: body.visibility || 'visible_to_hospital', body: body.remark, created_at: nowIso });
      return ok(config, { ok: true });
    }
    if (action === 'admit') {
      pa.status = 'Admitted';
      return ok(config, { ok: true });
    }
    if (action === 'enhancements') {
      const verNo = pa.versions.length + 1;
      const mWrap = store.members.find((m) => m.member.id === pa.member_id) || store.members[0];
      const prev = calcPreview({ lines: body.lines || [] }, mWrap);
      pa.status = 'Enhancement pending';
      pa.enhancement_count += 1;
      pa.active_enhancement_version_no = verNo;
      pa.versions.push({
        id: Date.now(), version_no: verNo, stage: 'enhancement_requested', reason: body.reason,
        estimate_total: prev.calculation.rawTotal, approved_amount: prev.calculation.finalApproved,
        decision_outcome: prev.calculation.decisionOutcome, flagged: 0, steps: prev.calculation.steps, lines: body.lines || [],
      });
      return ok(config, { version_no: verNo, flagged: false });
    }
    if (action === 'discharge') {
      pa.status = 'Discharged';
      pa.discharge = { discharged_at: body.discharged_at || nowIso, discharge_type: body.discharge_type || 'normal', actual_days: pa.expected_days, stay_warning: 0, under_24h_flag: 0 };
      return ok(config, { actual_days: pa.expected_days, stay_warning_message: null });
    }
    if (action === 'final-bill') {
      const tot = (body.lines || []).reduce((s, l) => s + Number(l.amount || 0), 0);
      pa.final_bill = { billed_total: tot.toFixed(2), lines: body.lines || [] };
      return ok(config, { ok: true });
    }
    if (action === 'remarks') {
      pa.remarks.unshift({ id: Date.now(), user_name: user.name, visibility: body.visibility || 'visible_to_hospital', body: body.body, created_at: nowIso });
      return ok(config, { ok: true });
    }
    if (action === 'attachments') {
      pa.attachments.push({ id: Date.now(), original_name: 'uploaded-document.pdf', stage: 'preauth' });
      return ok(config, { attachment: pa.attachments[pa.attachments.length - 1] });
    }
  }

  const enhDecMatch = path.match(/^\/preauths\/(\d+)\/enhancements\/(\d+)\/decision$/);
  if (method === 'post' && enhDecMatch) {
    const pa = store.preauths.find((p) => p.id === Number(enhDecMatch[1]));
    if (!pa) return fail(config, 'Not found', 404);
    const ver = pa.versions.find((v) => v.version_no === Number(enhDecMatch[2]));
    if (body.decision === 'approve' && ver) {
      pa.status = 'Admitted';
      pa.held_amount = ver.approved_amount;
      ver.stage = 'enhancement_approved';
      pa.active_enhancement_version_no = null;
      return ok(config, { approved_amount: ver.approved_amount, balance_after: '180000.00' });
    }
    if (!body.remark || body.remark.trim().length < 10) return fail(config, 'Remark must be at least 10 characters');
    pa.status = 'Admitted';
    pa.active_enhancement_version_no = null;
    return ok(config, { held_amount: pa.held_amount });
  }

  // Settlements & Payments
  const setMatch = path.match(/^\/settlements\/(\d+)\/(prepare|approve|payments)$/);
  if (method === 'post' && setMatch) {
    const pa = store.preauths.find((p) => p.id === Number(setMatch[1]));
    if (!pa) return fail(config, 'Pre-authorization not found', 404);
    const action = setMatch[2];
    if (action === 'prepare') {
      const billed = Number(pa.final_bill?.billed_total || 104000);
      const insurer = Math.round(billed * 0.85);
      pa.settlement = {
        id: Date.now(), status: 'prepared', billed_total: billed.toFixed(2),
        insurer_pays: insurer.toFixed(2), tax_deducted: '0.00', net_payment: insurer.toFixed(2),
        patient_pays: (billed - insurer).toFixed(2), hold_released: Math.max(0, Number(pa.held_amount) - insurer).toFixed(2),
        requires_second_approver: insurer > 100000 ? 1 : 0, prepared_by: user.id, prepared_by_name: user.name,
        steps: makeSteps(billed, insurer, billed - insurer),
      };
      return ok(config, { settlement: pa.settlement }, 201);
    }
    if (action === 'approve') {
      if (!pa.settlement) return fail(config, 'Prepare settlement first');
      if (pa.settlement.requires_second_approver && pa.settlement.prepared_by === user.id) {
        return fail(config, 'Dual approval requires a different Claims Manager', 403);
      }
      pa.settlement.status = 'approved';
      pa.status = 'Settled';
      const rel = pa.settlement.hold_released || '0.00';
      pa.held_amount = '0.00';
      return ok(config, { hold_released: rel });
    }
    if (action === 'payments') {
      if (!pa.settlement) return fail(config, 'Settlement not found', 404);
      const pmt = {
        id: Date.now(), kind: 'payment', mode: body.mode || 'NEFT',
        reference_no: body.reference_no, paid_on: body.paid_on, amount: pa.settlement.net_payment, reason: 'Settled',
      };
      pa.payments.push(pmt);
      pa.status = 'Paid';
      return ok(config, { payment: pmt });
    }
  }

  const paPatchMatch = path.match(/^\/preauths\/(\d+)$/);
  if (method === 'patch' && paPatchMatch) {
    const pa = store.preauths.find((p) => p.id === Number(paPatchMatch[1]));
    if (!pa) return fail(config, 'Pre-authorization not found', 404);
    if (body.expected_days) pa.expected_days = Number(body.expected_days);
    if (body.room_type) pa.room_type = body.room_type;
    if (body.lines) pa.draft_lines = body.lines;
    return ok(config, { ok: true });
  }

  const payRevMatch = path.match(/^\/payments\/(\d+)\/reverse$/);
  if (method === 'post' && payRevMatch) {
    const pmtId = Number(payRevMatch[1]);
    const pa = store.preauths.find((p) => p.payments?.some((x) => x.id === pmtId));
    const orig = pa?.payments?.find((x) => x.id === pmtId);
    if (!pa || !orig) return fail(config, 'Payment not found', 404);
    pa.payments.push({
      id: Date.now(),
      kind: 'reversal',
      reverses_id: pmtId,
      mode: orig.mode,
      reference_no: `REV-${orig.reference_no}`,
      paid_on: new Date().toISOString().slice(0, 10),
      amount: orig.amount,
      reason: body.reason || 'Reversed',
    });
    return ok(config, { ok: true });
  }

  // Admin
  if (method === 'get' && path === '/admin/hospitals') return ok(config, { hospitals: store.hospitals });
  if (method === 'post' && path === '/admin/hospitals') {
    const h = { id: store.hospitals.length + 1, ...body, suspended: 0 };
    store.hospitals.push(h);
    return ok(config, { hospital: h }, 201);
  }
  const admHospMatch = path.match(/^\/admin\/hospitals\/(\d+)$/);
  if (method === 'patch' && admHospMatch) {
    const h = store.hospitals.find((x) => x.id === Number(admHospMatch[1]));
    if (h && typeof body.suspended === 'boolean') h.suspended = body.suspended ? 1 : 0;
    return ok(config, { hospital: h });
  }
  if (method === 'get' && path === '/admin/members') {
    return ok(config, {
      members: store.members.map((m) => ({
        ...m.member, ...m.policy, sum_insured: m.cover.sum_insured, amount_used: m.cover.amount_used, policy_type: m.policy.type,
      })),
    });
  }
  if (method === 'post' && path === '/admin/members') {
    const newId = store.members.length + 10;
    const si = Number(body.sum_insured || 500000).toFixed(2);
    store.members.push({
      member: { id: newId, member_no: body.member_no, name: body.name, mobile: body.mobile, continuity_date: body.continuity_date, declared_diseases: body.declared_diseases || [] },
      policy: { id: newId, policy_no: body.policy_no, type: body.policy_type || 'individual', start_date: body.start_date, end_date: body.end_date, premium_paid: body.premium_paid ? 1 : 0, room_rent_pct: body.room_rent_pct || 1, icu_rent_pct: body.icu_rent_pct || 2, co_pay_pct: body.co_pay_pct || 10, status: 'Active' },
      cover: { id: newId, label: `${body.name} Cover`, sum_insured: si, amount_used: '0.00', held_amount: '0.00', available: si, ward_room_limit: (Number(si) * 0.01).toFixed(2), icu_room_limit: (Number(si) * 0.02).toFixed(2) },
      waiting_periods: {
        initial_wait: { required_days: 30, days_elapsed: 30, completed: true, ends_on: body.continuity_date },
        specific_wait: { required_months: 24, months_elapsed: 24, completed: true, ends_on: body.continuity_date },
      },
    });
    return ok(config, { id: newId }, 201);
  }
  if (method === 'get' && path === '/admin/lists') {
    return ok(config, { diagnoses: store.diagnoses, procedures: store.procedures, non_payables: store.nonPayables });
  }
  if (method === 'post' && path === '/admin/lists/diagnoses') {
    store.diagnoses.push({ ...body, is_specific_disease: body.is_specific_disease ? 1 : 0 });
    return ok(config, { ok: true }, 201);
  }
  if (method === 'post' && path === '/admin/lists/procedures') {
    store.procedures.push({ ...body, is_day_care: body.is_day_care ? 1 : 0 });
    return ok(config, { ok: true }, 201);
  }
  if (method === 'post' && path === '/admin/lists/non-payables') {
    store.nonPayables.push({ id: store.nonPayables.length + 1, ...body });
    return ok(config, { ok: true }, 201);
  }
  if (method === 'get' && path === '/admin/users') return ok(config, { users: store.users });
  if (method === 'post' && path === '/admin/users') {
    const uId = store.users.length + 1;
    store.users.push({ id: uId, username: body.username, name: body.name, role: body.role, hospital_id: body.hospital_id ? Number(body.hospital_id) : null, member_id: body.member_id ? Number(body.member_id) : null, failed_attempts: 0, locked_until: null, active: 1 });
    return ok(config, { id: uId }, 201);
  }
  const admUserMatch = path.match(/^\/admin\/users\/(\d+)$/);
  if (method === 'patch' && admUserMatch) {
    const u = store.users.find((x) => x.id === Number(admUserMatch[1]));
    if (u) {
      if (typeof body.active === 'boolean') u.active = body.active ? 1 : 0;
      if (body.unlock) { u.failed_attempts = 0; u.locked_until = null; }
    }
    return ok(config, { ok: true });
  }
  if (method === 'get' && path === '/admin/settings') return ok(config, { active: store.settings, history: store.settingsHistory });
  if (method === 'post' && path === '/admin/settings') {
    store.settings[body.setting_key] = String(body.setting_value);
    store.settingsHistory.unshift({ id: Date.now(), setting_key: body.setting_key, setting_value: String(body.setting_value), effective_from: new Date().toISOString(), changed_by_name: user.name, remark: body.remark || 'Updated' });
    return ok(config, { active: store.settings, history: store.settingsHistory }, 201);
  }

  return ok(config, { ok: true });
}
