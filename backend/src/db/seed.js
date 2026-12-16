const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

async function seedDatabase({ dbNameOverride = null, reset = true } = {}) {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = Number(process.env.DB_PORT || 3306);
  const adminUser = process.env.DB_ADMIN_USER || process.env.DB_USER || 'root';
  const adminPassword = process.env.DB_ADMIN_PASSWORD ?? process.env.DB_PASSWORD ?? '';
  const dbName = dbNameOverride || process.env.DB_NAME || 'health_preauth';

  const conn = await mysql.createConnection({
    host,
    port,
    user: adminUser,
    password: adminPassword,
    database: dbName,
    timezone: 'Z',
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
  });
  await conn.query("SET time_zone = '+00:00'");

  try {
    if (reset) {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const tables = [
        'notifications',
        'attachments',
        'payments',
        'settlements',
        'bill_lines',
        'final_bills',
        'discharges',
        'cover_ledger',
        'remarks',
        'status_history',
        'estimate_lines',
        'preauth_versions',
        'preauths',
        'sessions',
        'settings',
        'users',
        'member_diseases',
        'members',
        'covers',
        'policies',
        'hospitals',
        'non_payables',
        'procedures',
        'diagnosis_codes',
      ];
      for (const t of tables) {
        await conn.query(`TRUNCATE TABLE \`${t}\``);
      }
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }

    // 1. Hospitals (two active network hospitals + one suspended for BR-05 testing)
    await conn.query(
      `INSERT INTO hospitals (id, code, name, city, tier, contract_start, contract_end, discount_pct, tax_pct, suspended) VALUES
       (1, 'HOSP-A', 'Apollo City Care Hospital', 'Mumbai', 'Tier 1', '2024-01-01', '2028-12-31', 0.00, 0.00, 0),
       (2, 'HOSP-B', 'Sunrise Multispeciality Hospital', 'Pune', 'Tier 2', '2024-01-01', '2028-12-31', 5.00, 10.00, 0),
       (3, 'HOSP-C', 'Metro Clinic & Trauma Center', 'Delhi', 'Tier 2', '2024-01-01', '2025-12-31', 0.00, 0.00, 1)`
    );

    // 2. Policies
    await conn.query(
      `INSERT INTO policies (id, policy_no, type, start_date, end_date, premium_paid, room_rent_pct, icu_rent_pct, co_pay_pct) VALUES
       (1, 'POL-FAM-001', 'floater', '2026-01-01', '2027-12-31', 1, 1.00, 2.00, 10.00),
       (2, 'POL-IND-002', 'individual', '2026-01-01', '2027-12-31', 1, 1.00, 2.00, 10.00),
       (3, 'POL-IND-003', 'individual', '2026-12-01', '2027-11-30', 1, 1.00, 2.00, 10.00),
       (4, 'POL-IND-004', 'individual', '2025-01-01', '2027-12-31', 1, 1.00, 2.00, 10.00),
       (5, 'POL-IND-005', 'individual', '2025-01-01', '2026-11-30', 0, 1.00, 2.00, 20.00),
       (6, 'POL-FAM-006', 'floater', '2026-01-01', '2027-12-31', 1, 1.00, 2.00, 10.00),
       (7, 'POL-IND-007', 'individual', '2026-01-01', '2027-12-31', 1, 1.00, 2.00, 10.00)`
    );

    // 3. Covers
    await conn.query(
      `INSERT INTO covers (id, policy_id, label, sum_insured, amount_used) VALUES
       (1, 1, 'Sharma Family Floater (5L)', 500000.00, 0.00),
       (2, 2, 'Rohan Individual (5L, 4L Used)', 500000.00, 400000.00),
       (3, 3, 'Kavita Individual (5L, New)', 500000.00, 0.00),
       (4, 4, 'Suresh Individual (5L, 2025 Continuity)', 500000.00, 0.00),
       (5, 5, 'Priya Individual (3L, Expired/Unpaid)', 300000.00, 0.00),
       (6, 6, 'Patel Family Floater (5L, 1.5L Used)', 500000.00, 150000.00),
       (7, 7, 'Deepak Demo Individual (5L)', 500000.00, 0.00)`
    );

    // 4. Members
    await conn.query(
      `INSERT INTO members (id, member_no, cover_id, name, mobile, continuity_date) VALUES
       (1, 'MEM-101', 1, 'Aarav Sharma', '9876543210', '2024-01-01'),
       (2, 'MEM-102', 1, 'Meera Sharma', '9876543211', '2024-01-01'),
       (3, 'MEM-103', 2, 'Rohan Verma', '9876543212', '2024-06-01'),
       (4, 'MEM-104', 3, 'Kavita Iyer', '9876543213', '2026-12-05'),
       (5, 'MEM-105', 4, 'Suresh Nair', '9876543214', '2025-01-01'),
       (6, 'MEM-106', 5, 'Priya Menon', '9876543215', '2025-01-01'),
       (7, 'MEM-107', 6, 'Vikram Patel', '9876543216', '2023-05-01'),
       (8, 'MEM-108', 7, 'Deepak Joshi', '9876543217', '2023-01-01')`
    );

    // 5. Diagnosis codes
    await conn.query(
      `INSERT INTO diagnosis_codes (code, name, is_specific_disease) VALUES
       ('K35', 'Acute Appendicitis', 0),
       ('J18', 'Community-Acquired Pneumonia', 0),
       ('S82', 'Fracture of Lower Leg (Trauma)', 0),
       ('H25', 'Age-Related Cataract', 1),
       ('K40', 'Inguinal Hernia', 1),
       ('M17', 'Osteoarthritis Knee (Joint Replacement)', 1),
       ('E11', 'Type 2 Diabetes Mellitus', 0),
       ('I10', 'Essential Hypertension', 0)`
    );

    // 6. Member declared pre-existing diseases
    await conn.query(
      `INSERT INTO member_diseases (member_id, diagnosis_code) VALUES
       (1, 'E11'),
       (6, 'I10'),
       (4, 'E11')`
    );

    // 7. Procedures
    await conn.query(
      `INSERT INTO procedures (code, name, sub_limit, is_day_care) VALUES
       ('PROC-GEN', 'General Medical / Surgical Management', NULL, 0),
       ('PROC-APP', 'Laparoscopic Appendectomy', NULL, 0),
       ('PROC-CAT', 'Cataract Phacoemulsification', 60000.00, 1),
       ('PROC-HERN', 'Laparoscopic Hernia Repair', 120000.00, 0),
       ('PROC-KNEE', 'Total Knee Replacement', 250000.00, 0),
       ('PROC-TRAUMA', 'Orthopedic Trauma Fixation', NULL, 0)`
    );

    // 8. Non-payables
    await conn.query(
      `INSERT INTO non_payables (id, item_name, category) VALUES
       (1, 'Admission / Registration Kit', 'Administrative'),
       (2, 'Toiletries & Personal Care', 'Personal'),
       (3, 'Attendant Food & Beverages', 'Hospitality'),
       (4, 'Non-Medical Consumables Surcharge', 'Non-Medical')`
    );

    // 9. Users (all 5 roles, 2 hospitals, 2 Claims Managers)
    const passwordHash = await bcrypt.hash('Demo@123', 10);
    await conn.query(
      `INSERT INTO users (id, username, name, role, hospital_id, member_id, password_hash) VALUES
       (1, 'desk_hosp_a', 'Ananya Desai (Apollo Desk)', 'hospital_desk', 1, NULL, ?),
       (2, 'desk_hosp_b', 'Rahul Kulkarni (Sunrise Desk)', 'hospital_desk', 2, NULL, ?),
       (3, 'mo_dr_sen', 'Dr. Arjun Sen (Medical Officer)', 'medical_officer', NULL, NULL, ?),
       (4, 'cm_neha', 'Neha Gupta (Claims Manager 1)', 'claims_manager', NULL, NULL, ?),
       (5, 'cm_rajesh', 'Rajesh Khanna (Claims Manager 2)', 'claims_manager', NULL, NULL, ?),
       (6, 'member_aarav', 'Aarav Sharma (Member)', 'member', NULL, 1, ?),
       (7, 'admin_sys', 'System Administrator', 'admin', NULL, NULL, ?)`,
      [passwordHash, passwordHash, passwordHash, passwordHash, passwordHash, passwordHash, passwordHash]
    );

    // 10. Rule Settings (with initial change history by admin_sys)
    const defaultSettings = [
      ['initial_wait_days', '30', 'BRD initial waiting period in days'],
      ['specific_wait_months', '24', 'BRD specific & PED waiting period in months'],
      ['planned_sla_hours', '4', 'BO-1 planned pre-auth SLA hours'],
      ['emergency_sla_hours', '1', 'BO-1 emergency pre-auth SLA hours'],
      ['emergency_filing_hours', '48', 'BR-06 emergency filing window hours'],
      ['query_expiry_hours', '48', 'BR-11 unanswered query auto-reject hours'],
      ['duplicate_window_days', '7', 'FR-08 duplicate check window in days'],
      ['enhancement_max_count', '5', 'BR-12 maximum enhancement requests per pre-auth'],
      ['enhancement_flag_pct', '150', 'FR-16 flag enhancement above % of first estimate'],
      ['stay_overrun_warn_pct', '20', 'FR-17 warn when actual stay exceeds expected by %'],
      ['dual_approval_threshold', '100000', 'FR-19 insurer amount above which second approver needed'],
      ['default_room_rent_pct', '1', 'BR-08 default ward room cap % of sum insured'],
      ['default_icu_rent_pct', '2', 'BR-08 default ICU cap % of sum insured'],
      ['lockout_max_attempts', '5', 'NFR-1 failed password attempts before lockout'],
      ['lockout_minutes', '15', 'NFR-1 account lockout duration in minutes'],
      ['session_idle_minutes', '30', 'NFR-1 session idle expiry in minutes'],
    ];

    for (const [k, v, remark] of defaultSettings) {
      await conn.query(
        `INSERT INTO settings (setting_key, setting_value, effective_from, changed_by, remark)
         VALUES (?, ?, '2026-01-01 00:00:00', 7, ?)`,
        [k, v, remark]
      );
    }

    // 11. Sample demo pre-auths on MEM-108 (Deepak Joshi, Cover 7) so queues, dashboard & reports show rich data immediately
    // without touching MEM-101..MEM-107 test balances.
    const now = new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    const hoursFromNow = (h) => new Date(now.getTime() + h * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');

    const demoSteps = JSON.stringify([
      { step: 1, title: 'Remove non-payable items', removed: '0.00', remaining: '95000.00' },
      { step: 2, title: 'Apply room rent cap', capPerDay: '5000.00', actualPerDay: '4000.00', ratio: '1', afterCap: '95000.00' },
      { step: 3, title: 'Apply procedure sub-limit', subLimit: null, admissible: '95000.00' },
      { step: 4, title: 'Apply co-pay (10%)', coPayPct: '10.00', coPayAmount: '9500.00', afterCoPay: '85500.00' },
      { step: 5, title: 'Cap at available sum insured', available: '500000.00', approved: '85500.00' },
    ]);
    const demoSettings = JSON.stringify({
      default_room_rent_pct: 1,
      default_icu_rent_pct: 2,
      co_pay_pct: 10,
    });

    // Demo PA-1: Submitted emergency in HOSP-A (ready for MO queue!)
    await conn.query(
      `INSERT INTO preauths
       (id, preauth_no, member_id, hospital_id, diagnosis_code, procedure_code, kind, accident, admission_at, expected_days, room_type, status, held_amount, current_version_no, submitted_at, due_at, created_by)
       VALUES
       (1, 'PA-2026-0001', 8, 1, 'J18', 'PROC-GEN', 'emergency', 0, ?, 3, 'ward', 'Submitted', 0.00, 1, ?, ?, 1)`,
      [hoursAgo(2), hoursAgo(0.5), hoursFromNow(0.5)]
    );
    await conn.query(
      `INSERT INTO preauth_versions
       (id, preauth_id, version_no, stage, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by)
       VALUES
       (1, 1, 1, 'submitted', 95000.00, 85500.00, 'approved_in_part', ?, ?, 0, 1)`,
      [demoSteps, demoSettings]
    );
    await conn.query(
      `INSERT INTO estimate_lines (version_id, head, amount) VALUES
       (1, 'Room rent', 12000.00),
       (1, 'Doctor', 25000.00),
       (1, 'OT', 20000.00),
       (1, 'Investigations', 18000.00),
       (1, 'Medicines', 15000.00),
       (1, 'Consumables', 5000.00)`
    );
    await conn.query(
      `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark) VALUES
       (1, NULL, 'Draft', 'Created', 1, 'Emergency admission draft created'),
       (1, 'Draft', 'Submitted', 'Submit', 1, 'Submitted emergency pre-auth')`
    );

    // Demo PA-2: Query in HOSP-B (tests hospital isolation between HOSP-A and HOSP-B!)
    await conn.query(
      `INSERT INTO preauths
       (id, preauth_no, member_id, hospital_id, diagnosis_code, procedure_code, kind, accident, admission_at, expected_days, room_type, status, held_amount, current_version_no, submitted_at, due_at, created_by)
       VALUES
       (2, 'PA-2026-0002', 8, 2, 'K35', 'PROC-APP', 'planned', 0, ?, 3, 'ward', 'Query', 0.00, 1, ?, ?, 2)`,
      [hoursFromNow(24), hoursAgo(2), hoursFromNow(2)]
    );
    await conn.query(
      `INSERT INTO preauth_versions
       (id, preauth_id, version_no, stage, estimate_total, approved_amount, decision_outcome, steps_json, settings_used_json, flagged, created_by)
       VALUES
       (2, 2, 1, 'submitted', 95000.00, 85500.00, 'approved_in_part', ?, ?, 0, 2)`,
      [demoSteps, demoSettings]
    );
    await conn.query(
      `INSERT INTO estimate_lines (version_id, head, amount) VALUES
       (2, 'Room rent', 12000.00),
       (2, 'Doctor', 25000.00),
       (2, 'OT', 20000.00),
       (2, 'Investigations', 18000.00),
       (2, 'Medicines', 15000.00),
       (2, 'Consumables', 5000.00)`
    );
    await conn.query(
      `INSERT INTO status_history (preauth_id, from_status, to_status, event, user_id, remark) VALUES
       (2, NULL, 'Draft', 'Created', 2, 'Planned appendectomy pre-auth'),
       (2, 'Draft', 'Submitted', 'Submit', 2, 'Submitted for review'),
       (2, 'Submitted', 'Under review', 'Open', 3, 'Opened by Medical Officer'),
       (2, 'Under review', 'Query', 'Information missing', 3, 'Please upload ultrasound report confirming appendicitis')`
    );
    await conn.query(
      `INSERT INTO remarks (preauth_id, visibility, body, user_id) VALUES
       (2, 'visible_to_hospital', 'Please upload ultrasound report confirming appendicitis', 3),
       (2, 'internal', 'Internal note: verify surgeon fee matches Sunrise tariff card', 3)`
    );
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('Seed data populated successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
