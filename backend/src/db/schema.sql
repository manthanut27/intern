-- Health Cashless Pre-Authorization Database Schema
-- Compatible with MySQL 8 / MariaDB 10.11+ (InnoDB, DECIMAL(12,2), UTC datetimes)

CREATE TABLE IF NOT EXISTS hospitals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(200) NOT NULL,
  city VARCHAR(100) NOT NULL,
  tier VARCHAR(50) NOT NULL,
  contract_start DATE NOT NULL,
  contract_end DATE NOT NULL,
  discount_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  tax_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  suspended TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS policies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  policy_no VARCHAR(100) NOT NULL UNIQUE,
  type ENUM('floater', 'individual') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  premium_paid TINYINT(1) NOT NULL DEFAULT 1,
  room_rent_pct DECIMAL(5,2) NOT NULL DEFAULT 1.00,
  icu_rent_pct DECIMAL(5,2) NOT NULL DEFAULT 2.00,
  co_pay_pct DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS covers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  policy_id INT NOT NULL,
  label VARCHAR(120) NULL,
  sum_insured DECIMAL(12,2) NOT NULL,
  amount_used DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_covers_policy FOREIGN KEY (policy_id) REFERENCES policies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_no VARCHAR(100) NOT NULL UNIQUE,
  cover_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  mobile VARCHAR(30) NOT NULL,
  continuity_date DATE NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_members_cover FOREIGN KEY (cover_id) REFERENCES covers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS diagnosis_codes (
  code VARCHAR(50) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  is_specific_disease TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS member_diseases (
  id INT AUTO_INCREMENT PRIMARY KEY,
  member_id INT NOT NULL,
  diagnosis_code VARCHAR(50) NOT NULL,
  UNIQUE KEY uq_member_disease (member_id, diagnosis_code),
  CONSTRAINT fk_md_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_md_diag FOREIGN KEY (diagnosis_code) REFERENCES diagnosis_codes(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS procedures (
  code VARCHAR(50) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  sub_limit DECIMAL(12,2) NULL,
  is_day_care TINYINT(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS non_payables (
  id INT AUTO_INCREMENT PRIMARY KEY,
  item_name VARCHAR(200) NOT NULL UNIQUE,
  category VARCHAR(100) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  role ENUM('hospital_desk', 'medical_officer', 'claims_manager', 'member', 'admin') NOT NULL,
  hospital_id INT NULL,
  member_id INT NULL,
  password_hash VARCHAR(255) NOT NULL,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals(id),
  CONSTRAINT fk_users_member FOREIGN KEY (member_id) REFERENCES members(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  id VARCHAR(128) PRIMARY KEY,
  user_id INT NOT NULL,
  last_activity_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(100) NOT NULL,
  setting_value VARCHAR(255) NOT NULL,
  effective_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_by INT NULL,
  remark VARCHAR(255) NULL,
  INDEX idx_settings_key_eff (setting_key, effective_from),
  CONSTRAINT fk_settings_user FOREIGN KEY (changed_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS preauths (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_no VARCHAR(50) NOT NULL UNIQUE,
  member_id INT NOT NULL,
  hospital_id INT NOT NULL,
  diagnosis_code VARCHAR(50) NOT NULL,
  procedure_code VARCHAR(50) NOT NULL,
  kind ENUM('planned', 'emergency') NOT NULL,
  accident TINYINT(1) NOT NULL DEFAULT 0,
  admission_at DATETIME NOT NULL,
  expected_days INT NOT NULL,
  room_type ENUM('ward', 'icu') NOT NULL,
  status ENUM(
    'Draft',
    'Submitted',
    'Under review',
    'Query',
    'Rejected (no response)',
    'Approved',
    'Rejected',
    'Admitted',
    'Enhancement pending',
    'Discharged',
    'Settled',
    'Paid'
  ) NOT NULL DEFAULT 'Draft',
  decision_outcome ENUM('approved_in_full', 'approved_in_part', 'rejected') NULL,
  held_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  current_version_no INT NOT NULL DEFAULT 0,
  active_enhancement_version_no INT NULL,
  enhancement_count INT NOT NULL DEFAULT 0,
  draft_lines_json LONGTEXT NULL,
  submitted_at DATETIME NULL,
  due_at DATETIME NULL,
  decided_at DATETIME NULL,
  admitted_at DATETIME NULL,
  sla_breached TINYINT(1) NOT NULL DEFAULT 0,
  warned_75_pct TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_preauths_hospital (hospital_id),
  INDEX idx_preauths_member (member_id),
  INDEX idx_preauths_status_due (status, due_at),
  CONSTRAINT fk_pa_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_pa_hospital FOREIGN KEY (hospital_id) REFERENCES hospitals(id),
  CONSTRAINT fk_pa_diag FOREIGN KEY (diagnosis_code) REFERENCES diagnosis_codes(code),
  CONSTRAINT fk_pa_proc FOREIGN KEY (procedure_code) REFERENCES procedures(code),
  CONSTRAINT fk_pa_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS preauth_versions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL,
  version_no INT NOT NULL,
  stage ENUM(
    'submitted',
    'approved',
    'rejected',
    'enhancement_requested',
    'enhancement_approved',
    'enhancement_rejected'
  ) NOT NULL,
  parent_version_no INT NULL,
  reason TEXT NULL,
  estimate_total DECIMAL(12,2) NOT NULL,
  approved_amount DECIMAL(12,2) NOT NULL,
  decision_outcome ENUM('approved_in_full', 'approved_in_part', 'rejected') NULL,
  steps_json LONGTEXT NOT NULL,
  settings_used_json LONGTEXT NOT NULL,
  flagged TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pa_version (preauth_id, version_no),
  CONSTRAINT fk_pav_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_pav_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS estimate_lines (
  id INT AUTO_INCREMENT PRIMARY KEY,
  version_id INT NOT NULL,
  head ENUM('Room rent', 'Doctor', 'OT', 'Investigations', 'Medicines', 'Consumables', 'Non-payable') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  non_payable_id INT NULL,
  description VARCHAR(200) NULL,
  CONSTRAINT fk_el_version FOREIGN KEY (version_id) REFERENCES preauth_versions(id),
  CONSTRAINT fk_el_np FOREIGN KEY (non_payable_id) REFERENCES non_payables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS status_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL,
  from_status VARCHAR(50) NULL,
  to_status VARCHAR(50) NOT NULL,
  event VARCHAR(100) NOT NULL,
  user_id INT NULL,
  remark TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sh_preauth (preauth_id),
  CONSTRAINT fk_sh_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_sh_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS remarks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL,
  visibility ENUM('internal', 'visible_to_hospital') NOT NULL,
  body TEXT NOT NULL,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_rem_preauth (preauth_id),
  CONSTRAINT fk_rem_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_rem_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cover_ledger (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cover_id INT NOT NULL,
  preauth_id INT NOT NULL,
  version_id INT NULL,
  entry ENUM('hold', 'release', 'use') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  balance_after DECIMAL(12,2) NOT NULL,
  note VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cl_cover (cover_id),
  INDEX idx_cl_preauth (preauth_id),
  CONSTRAINT fk_cl_cover FOREIGN KEY (cover_id) REFERENCES covers(id),
  CONSTRAINT fk_cl_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_cl_ver FOREIGN KEY (version_id) REFERENCES preauth_versions(id),
  CONSTRAINT fk_cl_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS discharges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL UNIQUE,
  discharged_at DATETIME NOT NULL,
  discharge_type ENUM('normal', 'dama', 'lama', 'death', 'transfer') NOT NULL,
  actual_days INT NOT NULL,
  stay_warning TINYINT(1) NOT NULL DEFAULT 0,
  under_24h_flag TINYINT(1) NOT NULL DEFAULT 0,
  entered_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_dis_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_dis_user FOREIGN KEY (entered_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS final_bills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL UNIQUE,
  billed_total DECIMAL(12,2) NOT NULL,
  discounted_total DECIMAL(12,2) NOT NULL,
  discount_pct_applied DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  entered_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_fb_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_fb_user FOREIGN KEY (entered_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS bill_lines (
  id INT AUTO_INCREMENT PRIMARY KEY,
  final_bill_id INT NOT NULL,
  head ENUM('Room rent', 'Doctor', 'OT', 'Investigations', 'Medicines', 'Consumables', 'Non-payable') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  non_payable_id INT NULL,
  description VARCHAR(200) NULL,
  CONSTRAINT fk_bl_fb FOREIGN KEY (final_bill_id) REFERENCES final_bills(id),
  CONSTRAINT fk_bl_np FOREIGN KEY (non_payable_id) REFERENCES non_payables(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS settlements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL UNIQUE,
  final_bill_id INT NOT NULL,
  billed_total DECIMAL(12,2) NOT NULL,
  admissible_amount DECIMAL(12,2) NOT NULL,
  insurer_pays DECIMAL(12,2) NOT NULL,
  tax_pct_applied DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  tax_deducted DECIMAL(12,2) NOT NULL,
  net_payment DECIMAL(12,2) NOT NULL,
  patient_pays DECIMAL(12,2) NOT NULL,
  hold_released DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  steps_json LONGTEXT NOT NULL,
  settings_used_json LONGTEXT NOT NULL,
  short_stay_flag TINYINT(1) NOT NULL DEFAULT 0,
  requires_second_approver TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('prepared', 'approved') NOT NULL DEFAULT 'prepared',
  prepared_by INT NOT NULL,
  prepared_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  CONSTRAINT fk_set_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_set_fb FOREIGN KEY (final_bill_id) REFERENCES final_bills(id),
  CONSTRAINT fk_set_prep FOREIGN KEY (prepared_by) REFERENCES users(id),
  CONSTRAINT fk_set_app FOREIGN KEY (approved_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  settlement_id INT NOT NULL,
  kind ENUM('payment', 'reversal') NOT NULL,
  mode ENUM('NEFT', 'RTGS', 'IMPS', 'Cheque', 'UPI') NOT NULL,
  reference_no VARCHAR(100) NOT NULL UNIQUE,
  amount DECIMAL(12,2) NOT NULL,
  paid_on DATE NOT NULL,
  reverses_id INT NULL UNIQUE,
  reason VARCHAR(255) NULL,
  recorded_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_set FOREIGN KEY (settlement_id) REFERENCES settlements(id),
  CONSTRAINT fk_pay_rev FOREIGN KEY (reverses_id) REFERENCES payments(id),
  CONSTRAINT fk_pay_user FOREIGN KEY (recorded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  preauth_id INT NOT NULL,
  stage ENUM('preauth', 'query_reply', 'enhancement', 'discharge', 'final_bill') NOT NULL DEFAULT 'preauth',
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INT NOT NULL,
  uploaded_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_att_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id),
  CONSTRAINT fk_att_user FOREIGN KEY (uploaded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  preauth_id INT NULL,
  type VARCHAR(50) NOT NULL,
  message VARCHAR(500) NOT NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user (user_id, read_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_notif_pa FOREIGN KEY (preauth_id) REFERENCES preauths(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
