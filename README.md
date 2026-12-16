# ShieldCare Cashless TPA — Role Guide & Walkthrough

A cashless health insurance pre-authorization, enhancement, settlement, and payout system built with **Node.js + Express + MySQL** (`backend/`) and **React + Vite** (`frontend/`).

This guide explains **every role's process in simple steps** along with **real examples** using the built-in demo accounts.

---

## End-to-End Flow at a Glance

```mermaid
flowchart LR
  D1["1. Hospital Desk: Check Cover & Submit"] --> MO["2. Medical Officer: Review & Decide"]
  MO -->|"Query"| D1
  MO -->|"Approved (Hold Cover)"| D2["3. Hospital Desk: Admit, Enhance, Discharge & Bill"]
  D2 --> CM1["4. Claims Manager: Prepare & Approve Settlement"]
  CM1 -->|"> Rs 1,00,000"| CM2["5. Second Claims Manager: Dual Approve & Pay"]
  CM1 -->|"<= Rs 1,00,000"| PAY["6. Paid & Cover Updated"]
  CM2 --> PAY
```

- **Member (`Policyholder`)** can view live balance, show their QR E-Card, track claim progress, and download PDFs at any time.
- **Admin** manages hospitals, policies, members, clinical codes, users, and rule versions.

---

## Demo Accounts (Password for all: `Demo@123`)

| Role | Username | Home Screen | Main Job |
|---|---|---|---|
| **Hospital Desk (Apollo)** | `desk_hosp_a` | `/desk` | Check patient cover, raise requests, admit, enhance, discharge, submit final bill |
| **Hospital Desk (Sunrise)** | `desk_hosp_b` | `/desk` | Same as above (isolated to Sunrise Hospital only) |
| **Medical Officer** | `mo_dr_sen` | `/review` | Review queue, ask queries, approve/reject pre-auths & enhancements |
| **Claims Manager 1** | `cm_neha` | `/settlements` | Prepare settlements, approve settlements, record/reverse payments |
| **Claims Manager 2** | `cm_rajesh` | `/settlements` | Second approver for settlements above `₹1,00,000` |
| **Member (Patient)** | `member_aarav` | `/my-cover` | Check cover balance, show QR E-Card, track requests, find hospitals |
| **System Admin** | `admin_sys` | `/admin` | Manage hospitals, policies, catalogs, users, and rule settings |

---

## 1. Hospital Desk (`hospital_desk`)

**Goal:** Get cashless approval for a patient, manage their stay, and submit the final bill after discharge.

### Step-by-Step Process
1. **Check Patient Eligibility:** Search the patient by Member ID (e.g., `MEM-101`), Policy No, Name, or Mobile on **Home** (`/desk`) or **Members** (`/members`).
   - You immediately see their **Available Balance** (minus money held across *all* hospitals) and only *your* hospital's past pre-auths.
2. **Preview Cost (Optional):** Click **Check Eligibility & Cost Preview** on `/preauths/new` to estimate how much insurance will approve without holding any money or saving a record.
3. **Create & Submit Pre-Auth:**
   - **Planned Admission:** Admission date must be today or in the future (4-hour SLA target).
   - **Emergency Quick (`/emergency`):** For urgent admissions, must be filed within **48 hours** of admission (1-hour SLA target). Works offline too—drafts queue locally and sync when back online.
   - If any eligibility rule fails, the request stays in **`Draft`** with every failed reason shown. If eligible, it moves to **`Submitted`**.
4. **Reply to Queries:** If the Medical Officer moves a case to **`Query`**, open it, upload requested documents, and submit a reply (moves back to **`Under review`**).
5. **Admit Patient:** Once **`Approved`**, click **Record Admission** (`Approved` → **`Admitted`**).
6. **Request Enhancements (If Costs Increase):** While **`Admitted`**, you can raise up to **5** enhancements (`Admitted` → **`Enhancement pending`**). Each new estimate must be higher than the previous one.
7. **Discharge & Final Bill:**
   - Discharge (`Admitted` → **`Discharged`**) is blocked while an enhancement is still pending.
   - After discharge, submit the **Final Hospital Bill** so the Claims Manager can prepare settlement.

### Simple Examples
- **Example A — Initial Request (`MEM-101`, Aarav Sharma):**
  - Aarav (`₹5,00,000` cover, `10%` co-pay) is planned for **Acute Appendicitis (`K35`)** / **Laparoscopic Appendectomy (`PROC-APP`)** for **4 days** in a **Ward** with an estimate of **`₹1,92,000`** (`Room rent ₹32,000`, `Doctor ₹40,000`, `OT ₹60,000`, `Investigations ₹20,000`, `Medicines ₹30,000`, `Consumables ₹10,000`).
  - All checks pass → request becomes **`Submitted`**.
- **Example B — Waiting Period Failure (`MEM-105`, Suresh Nair):**
  - Suresh's continuity date is `2025-01-01`. If filed for admission on `2025-01-20` (day 19 of the 30-day initial wait), submission is blocked and stays **`Draft`**, telling you the exact eligible date (`2025-01-31`).
  - If filed for **Cataract (`H25`)** in month 14, it stays **`Draft`** because specific diseases require a **24-month wait** (eligible from `2027-01-01`).
- **Example C — 48-Hour Emergency Rule:**
  - Filing an emergency request **72 hours** after admission is refused immediately under the 48-hour filing rule.

---

## 2. Medical Officer (`medical_officer`)

**Goal:** Review pending requests fairly (oldest-first), verify medical justification, and issue rule-calculated approvals, queries, or rejections.

### Step-by-Step Process
1. **Open the Review Queue (`/review`):** Cases appear **oldest-first** with live SLA timers (4h planned, 1h emergency) and `>150%` flags on large enhancements.
2. **Claim Case for Review:** Click **Open for Medical Review** (`Submitted` → **`Under review`**).
3. **Check Clinical & Alert Signals:**
   - **Overlapping Hospital Alert:** Automatically warns you if the same member has overlapping dates at another hospital (hidden from hospitals).
   - **Rule-Calculated Amount:** The system automatically calculates the exact payable amount; the doctor cannot arbitrarily override the math.
4. **Decide (`Under review`):**
   - **Approve:** Holds the calculated amount in the member's cover ledger (`Under review` → **`Approved`**) and unlocks the Approval Letter PDF.
   - **Send Query:** Pick a quick query template or type ≥10 characters (`Under review` → **`Query`**). If the hospital doesn't reply within **48 hours**, the system auto-rejects it as **`Rejected (no response)`**.
   - **Reject:** Requires ≥10-character clinical remark (`visible_to_hospital` or `internal`), holds `₹0.00` (`Under review` → **`Rejected`**).
5. **Review Enhancements:** Approve or reject **`Enhancement pending`** requests (rejecting keeps the previous approved hold and returns status to **`Admitted`**).

### Simple Worked Calculation Example (`₹1,92,000` Estimate → `₹1,21,500` Approved)
Using Aarav's request (`₹5,00,000` Sum Insured, `1%` Ward cap = **`₹5,000/day`**, `10%` co-pay):
1. **Non-payable items:** `₹0` removed → `₹1,92,000`.
2. **Proportionate Room Rent Cap:** Actual room rent is `₹32,000 / 4 days = ₹8,000/day`, which exceeds the `₹5,000/day` limit (`ratio = 5000 / 8000 = 0.625`).
   - Room + Doctor + OT + Investigations (`₹32k + ₹40k + ₹60k + ₹20k = ₹1,52,000`) × `0.625` = **`₹95,000`**.
   - Medicines + Consumables (`₹30k + ₹10k = ₹40,000`) are exempt from proportionate deduction → `₹95,000 + ₹40,000` = **`₹1,35,000`**.
3. **Procedure Sub-Limit:** None for `PROC-APP` → **`₹1,35,000`**.
4. **Co-Pay (`10%`):** `₹1,35,000 - ₹13,500` = **`₹1,21,500`**.
5. **Available Cover Cap:** `₹1,21,500 ≤ ₹5,00,000` → **`₹1,21,500` Approved & Held**.

---

## 3. Claims Manager (`claims_manager`)

**Goal:** Audit discharged final bills, enforce dual approval above `₹1,00,000`, release unused cover holds, and record bank payouts.

### Step-by-Step Process
1. **Prepare Settlement (`/settlements` → Tab 1):** Once status is **`Discharged`** and the final bill is submitted, click **Prepare Settlement Sheet**.
   - Recalculates using **actual days stayed**, hospital contract **discount %**, **TDS tax %**, and caps insurer payout at the last approved hold.
2. **Approve Settlement (Tab 2):**
   - If Insurer Pays is **`≤ ₹1,00,000`**, the same Claims Manager can approve (`Discharged` → **`Settled`**).
   - If Insurer Pays is **`> ₹1,00,000`**, **Dual Approval** is enforced: the preparer (e.g., `cm_neha`) cannot approve it, so a second manager (`cm_rajesh`) must sign in and approve.
   - Approval adds `insurer_pays` to `amount_used`, releases any unused held cover back to the member's balance, and generates the Settlement Sheet PDF.
3. **Record Payment (Tab 3):** Enter mode (`NEFT`, `RTGS`, `IMPS`, `Cheque`, or `UPI`), a **unique reference number (UTR)**, and paid date (`Settled` → **`Paid`**).
4. **Reverse Wrong Payment (Tab 4 / Case Detail):** If a wrong UTR/mode was entered, reverse it with a ≥5-character reason. The audit log records the reversal, status stays **`Paid`**, and a replacement payment with a new unique UTR can be entered.

### Simple Worked Settlement Examples
- **Example A — Final Bill & Dual Approval (Aarav at Apollo, 0% discount / 0% TDS):**
  - Final bill is **`₹1,89,000`** (`Room ₹32k, Doctor ₹40k, OT ₹60k, Investigations ₹18k, Medicines ₹27k, Consumables ₹10k, Non-payable ₹2k`).
  - Non-payable `₹2,000` removed → room cap (`0.625`) reduces admissible to `₹1,30,750` → less `10%` co-pay (`₹13,075`) = **`₹1,17,675`** insurer pays, **`₹71,325`** patient pays.
  - Unused hold (`₹1,21,500 - ₹1,17,675` = **`₹3,825`**) is released back to Aarav's cover on approval.
  - Because `₹1,17,675 > ₹1,00,000`, `cm_neha` prepares it and **`cm_rajesh`** approves it!
- **Example B — Hospital Discount & TDS (Hospital B: 5% discount, 10% TDS):**
  - On a `₹1,00,000` bill (`₹10k` room within cap, `₹40k` doctor, `₹50k` medicines):
  - After `5%` hospital discount = `₹95,000` → less `10%` co-pay (`₹9,500`) = **`₹85,500`** insurer share.
  - `10%` TDS (`₹8,550`) is deducted → **`₹76,950`** net bank transfer to hospital, and **`₹14,500`** (`1,00,000 - 85,500`) is the patient's share.

---

## 4. Policyholder Member (`member`)

**Goal:** Check available coverage, present a digital E-Card at the hospital, and track cashless status without needing to call support.

### Step-by-Step Process
1. **Check Cover Wallet (`/my-cover`):** View Sum Insured, Used, Held across hospitals, Available balance, co-pay %, and daily Ward/ICU room limits.
2. **Show E-Card QR:** Click **Open E-Card QR** to enlarge the QR code (contains only `member_no`, e.g., `MEM-101`, for privacy).
3. **Verify Waiting Periods:** See exact completion status and dates for the 30-day initial wait and 24-month specific/PED wait.
4. **Track Cashless Requests:** See a clear step-by-step progress bar for each visit and download the **Approval Letter PDF** and **Settlement Sheet PDF** *(internal clinical remarks are hidden)*.
5. **Search Network Hospitals (`/hospitals`):** Filter empanelled hospitals by city to confirm active cashless status.

---

## 5. System Admin (`admin`)

**Goal:** Maintain hospital contracts, policies, members, clinical lists, user access, and versioned business rules.

### Step-by-Step Process
1. **Network Hospitals (`/admin` → Hospitals):** Add hospitals with contract dates, discount %, and TDS tax %, or **Suspend / Reinstate** hospitals.
2. **Members & Policies:** Enroll new individual or floater policies with sum insured, room/ICU %, continuity dates, and declared pre-existing diseases.
3. **Clinical & Non-Payable Catalog:** Add/update Diagnosis codes (marking 24-month specific diseases), Procedures (with sub-limits & day-care flags), and Non-Payable items.
4. **Users & Lockouts:** Create accounts for any role, disable/enable access, or **Unlock** accounts locked after **5 consecutive wrong passwords** (15-minute lockout).
5. **Rule Settings & Audit History:** Update rule thresholds (such as SLA hours or dual-approval threshold) with a mandatory change reason—every change creates a dated version row without altering past decisions.

### Example
- If `desk_hosp_b` enters 5 wrong passwords, login returns HTTP `423` (locked for 15 minutes). `admin_sys` opens **Users & Locks** and clicks **Unlock** to restore access immediately.

---

## Running Locally

### Option A: Preview All 5 Role UIs Immediately (No MySQL Required)
1. Install and start the frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
2. Open `http://localhost:5173/`, select any role, and click **Preview Selected Role Offline** (uses in-memory sample data and lets you switch between all 5 roles from the top bar).

### Option B: Full Stack with MySQL & API Tests
1. Copy `backend/.env.example` to `backend/.env` and set your MySQL admin password (`DB_ADMIN_USER`, `DB_ADMIN_PASSWORD`) and restricted app user (`DB_USER=preauth_app`, `DB_PASSWORD=preauth_app_pass`).
2. Setup and run backend:
   ```bash
   cd backend
   npm install
   npm run migrate
   npm run seed
   npm test
   npm run dev
   ```
3. Run frontend in a second terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
