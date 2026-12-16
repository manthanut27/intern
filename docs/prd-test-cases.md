# PRD Test Case Matrix (Database, Backend API & Expo App)

Derived directly from `PRD Health Cashless Pre-Authorization (Web and App).pdf` (Section 7.3 Worked Examples & Section 12 Acceptance Criteria AC-1 through AC-15).

## 1. Worked Calculation Data (PRD Section 7.3)
- **Policy:** Sum Insured `₹ 5,00,000.00`, Ward Room Cap `1%` (`₹ 5,000/day`), Co-pay `10%`, Hospital Discount `0%`, Tax `0%`.
- **Estimate (`1,92,000`):** Room `32,000` (4 days @ `8,000/day`, ratio `0.625`), Doctor `40,000`, OT `60,000`, Investigations `20,000`, Medicines `30,000`, Consumables `10,000`, Non-payable `0`.
  - **Expected:** After cap `1,35,000.00`, Co-pay `13,500.00`, **Insurer pays `1,21,500.00`**.
- **Enhancement (`3,80,000`, AC-7):** Room `60,000` (6 days @ `10,000/day`, ratio `0.5`), Doctor `40,000`, OT `45,000`, Investigations `15,000`, Medicines `1,80,000`, Consumables `40,000`, Available cover `3,50,000`.
  - **Expected:** Flagged (`198% > 150%` of first estimate), After cap `3,00,000.00`, Co-pay `30,000.00`, **Approved `2,70,000.00`**, **Available balance after `80,000.00`**.
- **Final Bill (`1,89,000`, AC-9):** Room `32,000`, Doctor `40,000`, OT `60,000`, Investigations `18,000`, Medicines `27,000`, Consumables `10,000`, Non-payable `2,000`.
  - **Expected:** Non-payable removed (`2,000`), After cap `1,30,750.00`, Co-pay `13,075.00`, **Insurer pays `1,17,675.00`**, **Patient pays `71,325.00`**, **Unused hold released `3,825.00`** (`1,21,500 - 1,17,675`), **Second approver required** (`> ₹ 1,00,000`).

## 2. Acceptance Criteria Coverage

| ID | PRD Scenario | Database Check | Backend API Check | Expo App Check |
|---|---|---|---|---|
| AC-1 | Illness admission 19 days after continuity (`2025-01-01` -> `2025-01-20`) | `members.continuity_date` | `POST /api/eligibility` -> `BR-02` failed | Shows failed eligibility reason |
| AC-2 | Cataract (`H25`) 14 months after continuity (`2026-03-10`) | `diagnosis_codes.is_specific_disease = 1` | `POST /api/eligibility` -> eligible from `2027-01-01` | Shows eligible-from date |
| AC-3 | Emergency filed 3 days after admission | `preauths.admission_at` vs server clock | `POST /api/preauths/submit` -> 48h `BR-06` refusal | Displays server refusal error |
| AC-4 | Sum insured `5,00,000`, co-pay `10%`, estimate `1,92,000` | `preauth_versions.approved_amount = 121500.00` | `POST /api/preauths/:id/approve` | Calculation breakdown matches `1,21,500.00` |
| AC-5 | Same estimate, `1,00,000` cover left (room cap uses `5,00,000`) | `covers.sum_insured` vs `amount_used` | Approved in part at `100000.00` | Shows `Partially Approved` (`1,00,000.00`) |
| AC-6 | Desk tries approve; MO rejects with 5-char remark | `status_history` unchanged | Both return `403` / `400` | Client blocks `<10` char remark; Desk has no approve button |
| AC-7 | Enhancement `3,80,000` with `3,50,000` available | `preauth_versions.flagged = 1` | Approved `270000.00`, balance `80000.00` | Displays `Flagged` & `₹ 2,70,000.00` |
| AC-8 | 6th enhancement; enhancement after discharge | `preauth_versions` count / `discharges` | Both refused (`400`) | Surfaces backend refusal |
| AC-9 | Final bill `1,89,000` -> settle & approve | `settlements`, `cover_ledger`, `covers.amount_used` | Insurer `1,17,675`, Patient `71,325`, Released `3,825`, 2nd approver | Claims Manager sees dual-approver rule & INR totals |
| AC-10 | 2nd payment on settlement; reused reference | `payments` unique constraints | Both refused | Web-only (excluded on mobile per PRD §3) |
| AC-11 | Hospital A user requests Hospital B pre-auth | `preauths.hospital_id` | Returns `404` | Hospital-scoped list & detail |
| AC-12 | Internal remark by MO | `remarks.visibility = 'internal'` | Filtered out for Desk | Hidden from Desk & Member |
| AC-13 | Concurrent approvals on floater cover | `SELECT ... FOR UPDATE` on `covers` | Total held `<= available` | Server-authoritative balances |
| AC-14 | Cost preview | `covers` & `cover_ledger` unchanged | `POST /api/preauths/preview` holds nothing | Labelled indicative preview |
| AC-15 | Internal remark with notifications on | `notifications.body` | No internal remark text leaked | Notification list hides internal text |
