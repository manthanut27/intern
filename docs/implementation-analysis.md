# Implementation Analysis: Health Cashless Pre-Authorization (Web and App)

**Basis:** `PRD Health Cashless Pre-Authorization (Web and App).pdf` (Draft 1.0, 16 Dec 2026) and `documents/01-product-requirements.md` through `documents/12-testing-strategy.md`.

---

## 1. Project Understanding

The product automates cashless hospital pre-authorization, admission enhancements, discharge, final-bill settlement, and external payment recording under a single deterministic rule set. It replaces slow, inconsistent phone and paper workflows where waiting-period illnesses slip through, approved amounts drift from final bills, sum insured is double-committed across concurrent requests, and remarks or payment records are lost or altered.

Key architectural invariants:
- **Server authority:** Node.js/Express owns all eligibility checks, financial calculations, state transitions, and role/hospital authorization. Clients only render server results.
- **Exact money:** MySQL `DECIMAL(12,2)` and `decimal.js` in Node.js; no floating-point arithmetic; round final amounts only.
- **Concurrency safety:** Approvals lock the cover row (`SELECT ... FOR UPDATE`), recalculate against live cover, and hold atomically. Floater policies share one cover row across family members.
- **Insert-only audit trail:** Status history, remarks, pre-auth versions, cover ledger entries, and payments/reversals are append-only (`No UPDATE/DELETE`).
- **Out of scope:** Actual money transfer. Payments occur outside the system; only payment and reversal records are stored.

---

## 2. Functional Requirements

Requirements follow the source PRD's **Must** (demo-required) and **Should** (if time permits) classification, plus **X-01 to X-14** extras built after Must items:

- **Sign-in & Access (`FR-22`, `FR-23`, `NFR-1`):** Password sign-in (`bcrypt`), 5 wrong attempts lock account for 15 minutes, 30-minute idle session expiry, role-based access on every endpoint, and strict hospital isolation for Hospital Desk users (returning 404 for other hospitals' records).
- **Hospitals & Members (`FR-01`–`FR-05`):** Admin maintains network hospitals (code, name, city, tier, contract dates, discount %, tax %, suspension) and members/covers (sum insured, amount used, floater/individual, room rent %, co-pay %, policy dates, continuity date, declared pre-existing diseases). Staff search by policy number, member ID, name, or mobile; results show sum insured, used, held (across all hospitals), available, co-pay, room limit, policy status, and last 5 hospital-scoped pre-auths.
- **Eligibility & Pre-Authorization (`FR-06`–`FR-09`, `BR-01`–`BR-10`):**
  - Eligibility checks policy active & premium paid (`BR-01`), 30-day initial wait excluding accidents (`BR-02`), 24-month declared PED/specific-disease wait (`BR-03`), renewal continuity (`BR-04`), network hospital contract & >=24h stay unless day-care (`BR-05`), and planned >= today / emergency <= 48h of admission (`BR-06`). Every failed check and waiting-period end date is returned.
  - Pre-auth captures diagnosis, procedure, planned/emergency, accident yes/no, admission date/time, expected days (day-care = 1), room type (`WARD`/`ICU`), and estimate by cost head. Drafts save and submit later; ineligible submissions remain `Draft`. Duplicate check warns on same member + hospital within 7 days (configurable), not rejected.
  - Calculation runs in strict `BR-07` order: (1) remove non-payables -> (2) room rent cap (1% SI/day Ward, 2% ICU; `cap / actual_daily_rent` applied to all heads except medicines & consumables) -> (3) procedure sub-limit -> (4) co-pay -> (5) cap at available cover (`SI - used - held`).
- **Medical Review & Decisions (`FR-10`–`FR-13`, `BR-11`, `BR-17`):** Medical Officer opens (`Submitted -> Under review`), queries (`Under review -> Query`), approves, or rejects. Query and rejection require a >=10-character remark. Decision timers: 4h standard, 1h emergency, 48h unanswered query auto-rejects via 1-minute `node-cron` job. Medical Officer cannot enter an arbitrary amount. Remarks are `INTERNAL` or `VISIBLE_TO_HOSPITAL`; members see status only.
- **Admission, Enhancement & Discharge (`FR-14`–`FR-17`, `BR-12`, `BR-13`):** Desk marks `Approved -> Admitted`. While admitted, up to 5 enhancements (rejected ones count toward the 5) can be requested with reason and higher full estimate; >150% of first estimate is flagged for manual review. Approval replaces the prior hold; rejection preserves it. Discharge is blocked while an enhancement is pending; actual days count each started 24h; >20% stay overrun triggers a warning.
- **Settlement & Payment (`FR-18`–`FR-21`, `BR-14`–`BR-16`):** Final bill by head applies hospital discount first, then `BR-07`. Insurer pays `min(admissible, last_approved)`; patient pays `billed - insurer_pays`; tax at source deducts from insurer payment. Settlements > Rs 1,00,000 (before tax) require a second Claims Manager (not the preparer). Approval releases unused hold and adds `insurer_pays` to `amount_used`. One payment per approved settlement with unique reference; errors are reversed via a new `REVERSAL` record, never edited.
- **Dashboard & Reports (`FR-24`, `FR-25`, `NFR-3`):** Dashboard metrics (pre-auths received, approval rate, average decision time, amount approved, amount settled, breaches) must equal matching report totals for the same filter. Reports support filters, totals row, and CSV export (`pre-auth register`, `pending queries`, `settlement register`, `hospital-wise approved vs settled`, `policy-wise sum-insured use`).

---

## 3. Mobile-Specific Requirements

- **Client Stack:** Current project plan selects **React Native + Expo (SDK 58)** for Android (`mobile-app/`), whereas the source PRD specifies a single responsive React/Vite PWA. Native packages must be installed via `npx expo install` to stay aligned with SDK 58.
- **Phone-Width Usability (`NFR-4`):** All mobile screens must work cleanly at phone width, with full step-by-step calculation breakdowns readable without hiding steps.
- **Emergency Minimum-Details Flow (`NFR-4`, `X-14`):** Hospital Desk can file an emergency pre-auth rapidly with minimum required fields, both online and offline.
- **Device Capabilities:**
  - `X-08`: Camera/QR scanner for Hospital Desk to scan Member QR e-cards; QR generation for Members (member ID only).
  - `X-07`: Camera/photo & document picker for pre-auth and query-reply attachments.
  - `X-14`: Local SQLite persistence for offline emergency drafts and automatic/manual queue sync.
  - `X-10`: Viewing/sharing PDF approval letters and settlement sheets.
- **Scoped Mobile Footprint:** Mobile focuses on lookups, status checks, emergency requests, quick approvals, discharge, settlement approval, and member self-service; heavy admin and back-office tables stay on web.

---

## 4. All Four Mobile Roles (and Admin Exclusion)

| Role | Mobile App Responsibilities | Excluded from Mobile (Web-Only in PRD) |
|---|---|---|
| **Hospital Desk** | Member search & QR scan (`X-08`), cover/balance check, emergency pre-auth (online & offline `X-14`), pre-auth status/timeline, query replies, discharge (`FR-17`), payment status (`FR-21`), hospital-list report (`FR-25`), notifications (no internal remarks). | Full planned pre-auth authoring, marking admission (`FR-14`), enhancement requests (`FR-14`), final bill entry (`FR-18`), full CSV reports. |
| **Medical Officer** | Oldest-first pending queue (`FR-24`), emergency filter & colour-coded timer (`X-06`), request review with `BR-07` breakdown (`X-02`), attachments (`X-07`), ready-made query texts (`X-09`), approve/reject/query, enhancement approve/reject, overlapping-request alerts (`X-13`), internal/visible remarks, notifications. | Full back-office reporting suite. |
| **Claims Manager** | Settlement approval queue & settlement approval (`FR-19`, including second-approver sign-off > Rs 1,00,000), notifications. | Settlement/final-bill preparation, payment recording & reversal (`FR-20`), full financial reports. *(Doc 03 §2.6 explicitly warns not to add payment entry/reversal to the app without PO approval.)* |
| **Member** | Own cover & available balance (`FR-05`, `X-03`), waiting-period timeline (`X-04`), pre-auth status/history (**status only, no remarks** per `FR-13`), QR e-card (`X-08`, member ID only), notifications (pending v1 confirmation). | All staff, review, settlement, and admin functions. |

**Admin Exclusion:** **Admin is excluded from the mobile app** (`Not offered` in PRD §3, Doc 01 §3, Doc 03 §2.9). Hospital, member, diagnosis/procedure/non-payable lists, user/role management, and rule settings (`X-12`) remain web-only.

---

## 5. Role-Specific Screens

- **Shared / Auth:** Sign-in screen, Profile / Sign-out, Notifications list (`X-05`).
- **Hospital Desk:** Home/Dashboard, Member Lookup (search + QR scan `X-08`), Member Cover & Last-5 Pre-Auths (`X-03`, `X-04`), Emergency Pre-Auth Form (with `X-01` indicative preview & `X-07` attachments), Offline Drafts Queue (`X-14`), Pre-Auth List & Detail/Timeline (`X-11`, visible remarks only, query reply), Discharge Form (`FR-17`), Payment Status List (`FR-21`), Hospital-List Report (`FR-25`).
- **Medical Officer:** Pending Queue (oldest-first, emergency filter, `X-06` colour-coded deadline/breach badges), Request Review Detail (member/policy summary, eligibility failures, `X-02` calculation steps, `X-13` overlapping alert, attachments, internal/visible remarks, `X-11` timeline), Query Modal (`X-09` templates + >=10-char validation), Approve/Reject Confirmation, Enhancement Decision Screen.
- **Claims Manager:** Settlement Approval Queue (highlighting > Rs 1,00,000 items needing 2nd approver), Settlement Detail Sheet (bill heads, discount, calculation, insurer/tax/net/patient shares, hold release), Approve Settlement Action.
- **Member:** Member Dashboard, Cover & Balance Bar (`X-03`) + Waiting-Period Timeline (`X-04`), QR E-Card (`X-08`), Pre-Auth Status List & Detail (status only, no remarks).

---

## 6. Main User Journeys

1. **Member Lookup & Emergency Pre-Auth (Hospital Desk):** Desk searches member (or scans QR `X-08`) -> views cover/balance (`held` across all hospitals, last 5 pre-auths for own hospital) -> runs eligibility (`FR-06`) & indicative cost preview (`X-01`, no hold) -> submits emergency pre-auth -> server checks 48h rule (`BR-06`), sets `Submitted`, starts 1h timer.
2. **Offline Emergency Draft (`X-14`, Hospital Desk):** Connectivity lost -> Desk saves minimum-details emergency draft to local SQLite -> draft persists across app restart -> connectivity returns -> queued draft submits with idempotency key -> server evaluates 48h rule using **server receipt time**.
3. **Medical Review & Decision (Medical Officer):** MO opens oldest-first queue -> opens `Submitted` request (`Under review`) -> optionally queries (`>=10` chars, `Query`; Desk replies -> `Under review`; 48h no-reply -> auto-`Rejected`) -> approves or rejects (`>=10` chars). On approve, server locks cover row, recalculates `BR-07`, holds approved amount, records version/ledger/history.
4. **Admission, Enhancement & Discharge:** (Web) Desk marks `Admitted` and requests up to 5 enhancements; (App/Web) MO approves/rejects enhancement (approval replaces hold; >150% flagged). (App/Web) Desk records discharge (`Discharged`, blocked if enhancement pending; warns if >20% longer stay).
5. **Settlement & Payment:** (Web) Final bill entered & settlement prepared (`BR-14`) -> (App/Web) Claims Manager approves (`Settled`; > Rs 1,00,000 requires second Claims Manager); unused hold released, `amount_used` updated -> (Web) payment recorded (`Paid`) or reversed (`REVERSAL` row) -> (App/Web) Hospital Desk views payment status.
6. **Member Self-Service:** Member logs in -> views cover bar, waiting-period end dates, pre-auth statuses (no remarks), and displays QR e-card at hospital desk.

---

## 7. API Dependencies

All clients call the shared `/api` REST surface:
- **Auth:** `POST /auth/login`, `POST /auth/logout`, proposed `GET /auth/me`.
- **Lookups:** `GET /members?q=`, `GET /members/:id`, `GET /hospitals?city=`, `GET /me/cover`, `GET /me/preauths`.
- **Pre-Auth & Eligibility:** `POST /eligibility`, `POST /preauths/preview`, `POST /preauths`, `PATCH /preauths/:id` (Draft), `POST /preauths/:id/submit`, `POST /preauths/:id/open`, `POST /preauths/:id/query`, `POST /preauths/:id/reply`, `POST /preauths/:id/approve`, `POST /preauths/:id/reject`, `POST /preauths/:id/admit`, `POST /preauths/:id/enhancements`, `POST /preauths/:id/enhancements/:version/decision`, `POST /preauths/:id/discharge`, `POST /preauths/:id/final-bill`, `POST /preauths/:id/remarks`.
- **Settlements, Payments & Reporting:** `POST /settlements/:id/prepare`, `POST /settlements/:id/approve`, `POST /payments` (PRD §11 writes `/settlements/:id/payments`), `POST /payments/:id/reverse`, `GET /dashboard`, `GET /reports/:name?format=csv`.
- **Conventions:** Envelope `{ success, data, error?, meta? }`; money serialized as decimal strings (e.g. `"121500.00"`); ISO 8601 UTC timestamps; `404` for cross-hospital access.

---

## 8. Authentication Requirements

- **Session Model:** MySQL-backed server sessions with `bcrypt` password hashing (NOT JWT).
- **Lockout & Expiry (`NFR-1`):** 5 consecutive failed logins lock the account for 15 minutes (`failed_attempts`, `locked_until`); sessions expire after 30 minutes of inactivity (`last_activity_at`).
- **Authorization:** Role and hospital scope enforced on every API route. Hospital Desk `hospital_id` is derived exclusively from the authenticated session, never from request payloads.
- **Mobile Integration Constraint:** Cookie handling, CSRF protection for cookie-authenticated mutations, and secure session persistence in React Native/Expo (`expo-secure-store` or cookie jar) must be agreed with the backend before implementation. Do not silently switch to JWT.

---

## 9. Offline Requirements (X-14)

- **Scope:** App-only, Hospital Desk emergency pre-auth draft with minimum required details (`NFR-4`).
- **Persistence:** Stored locally in SQLite (`database/local/`) so drafts survive app restarts and offline periods.
- **Sync & 48-Hour Rule:** Drafts queue until network connectivity returns. Server receipt time—not client creation timestamp—governs the `BR-06` 48-hour emergency filing window.
- **Idempotency:** Retries on flaky mobile networks must not create duplicate pre-auths; an idempotency key header (e.g. `Idempotency-Key`) and backend deduplication column are required.
- **UX:** Offline banner/queue state must be clearly visible, with manual retry and conflict/eligibility-failure surfacing.

---

## 10. Design Requirements

- **Responsive & Mobile-First:** Phone-width layouts (`NFR-4`) that keep `BR-07` step-by-step calculation breakdowns (`X-02`) legible without hiding steps.
- **Visual Indicators:**
  - `X-03`: Cover bar showing used, held, and available balance (never below zero).
  - `X-04`: Waiting-period timeline with exact eligibility end dates.
  - `X-06`: Colour-coded decision countdown timer (4h / 1h) with breach badges and oldest-first default sort.
  - `X-11`: Unified pre-auth timeline (status changes, visible remarks, versions, payments).
- **Data Formatting:** All currency in Rs with 2 decimals; UTC stored, IST displayed.
- **Accessibility & States:** Clear loading, empty, validation, and offline states; preserve unsaved form state; never display internal remarks to Hospital Desk or Member.

---

## 11. Backend Dependencies (Current State)

Inspection of `backend/` shows **only `package.json` and `package-lock.json`** (plus `node_modules/`). No `index.js`, `src/`, routes, middleware, or `prisma/schema.prisma` exist yet.

- **Currently in `backend/package.json`:** `express ^5.3.0`, `mysql2 ^3.27.0`, `cors ^2.8.6`, `dotenv ^18.0.10`, and devDependency `nodemon ^3.1.14` (`type: commonjs`, `main: index.js`, placeholder `test` script). Root `.env` exists.
- **Missing backend packages required by PRD §9 / Doc 04:** `prisma`, `@prisma/client`, `zod`, `bcrypt`, `decimal.js`, `node-cron`, `multer`, `pdfkit`, `jest`, `supertest` (plus MySQL session store / cookie-parser).
- **Ownership:** Backend team owns Prisma schema, MySQL 8 InnoDB migrations, seed data (including 2 hospitals and 2 Claims Managers for `FR-19`/`FR-23`), DB user privileges (no `UPDATE`/`DELETE` on insert-only tables), and all business-rule services. Mobile must never connect directly to MySQL or create a competing Prisma schema.

---

## 12. Missing Information

1. **Unspecified Endpoints in PRD §11:** No paths or contracts defined for `GET /preauths`, `GET /preauths/:id`, `GET /settlements*`, attachments upload/download (`X-07`), notifications list/mark-read (`X-05`), timeline (`X-11`), PDF generation (`X-10`), or `GET /auth/me`.
2. **Incomplete API Schemas:** PRD §11 omits request/response JSON bodies, pagination/sorting query params, error code enums, and the `X-14` idempotency header contract (Doc 06 provides proposals awaiting sign-off).
3. **Schema Gaps in PRD §10:** Missing `sessions` table definition (for MySQL-backed sessions), `users.last_activity_at` (for 30-minute idle timeout), `idempotency_key` on `preauths`, and second-approver tracking on `settlements` (> Rs 1,00,000).
4. **Notification Rules:** Exact triggers, push vs in-app polling contract, and whether Members receive notifications in v1.
5. **Attachment Limits:** Allowed MIME types, max file size, and storage/download authorization details.

---

## 13. Conflicts Between PRD and Technical Documents

1. **Web PWA vs Native Expo App:** PRD §9 specifies a single responsive React (Vite) + PWA codebase for both website and app. Docs 01, 03, 04, and 07–12 target **React Native + Expo (`mobile-app/`)** for Android alongside `frontend/` (Vite). This requires formal product-owner sign-off (supplement vs replacement, and cookie session compatibility).
2. **Payment Endpoint Path:** PRD §11 lists `POST /settlements/:id/prepare, /approve, /payments` (implying `/settlements/:id/payments`), whereas Doc 06 §2 & §3.9 specify `POST /payments` with `settlementId` in the payload.
3. **Final Bill Ownership:** PRD §11 & Doc 06 §2 place `POST /preauths/:id/final-bill` under **Hospital Desk**, whereas Doc 02 `US-SET-01` assigns preparing the final bill by cost head to **Claims Manager** (flagged in Doc 06 §5).
4. **App Feature Parity (`FR-14` vs `FR-15`/`FR-16`):** PRD §5.5 marks `FR-14` (mark admitted / request enhancement) as `Web ✓, App –`, while `FR-15` and `FR-16` (recalculate & flag enhancement) are `Web ✓, App ✓`.
5. **Status & Payment Modeling:** PRD §4 has `Rejected (no response)` as a status, whereas Doc 05 §3.11 proposes `REJECTED` + rejection reason code. Doc 05 §3.21 also flags that `payments` cannot have a blanket unique constraint on `settlement_id` if a reversed payment can be followed by a new payment.

---

## 14. Assumptions Requiring Approval

Product-owner sign-off is required before implementation on:
1. **Platform:** Whether Expo (`mobile-app/`) supplements or replaces the PRD's Vite PWA, and the agreed MySQL session-cookie/CSRF mechanism for React Native.
2. **Open Business Questions (PRD §14 / Doc 01 §9):**
   - Decision timer does **not** pause while a `Query` is open (runs from submission).
   - No cancel move for an `Approved` patient who is never admitted (hold remains).
   - Hospital discount > 0% makes patient pay the discount (`billed - insurer_pays`).
   - Settlement preparer is the Claims Manager who submits the sheet; `final-bill` vs `settlements/:id/prepare` handoff needs confirmation.
   - Payment reversal leaves settlement status `Paid` (displaying `Reversed`) and allows a new payment.
   - Enhancements cannot be queried (approve/reject only), and rejected enhancements count toward the max of 5.
   - App `FR-25` "Hospital list only" means the hospital-wise report as a simple list.
   - One room type (`WARD` or `ICU`) per request; actual days count each started 24 hours; non-day-care stays <24h are flagged at settlement.
3. **Scope Confirmations (Doc 03 §6):** Whether Claims Manager mobile stays strictly approval-only, whether Member notifications are in v1, and whether QR e-card (`X-08`) is MVP or post-Must.

---

## 15. Recommended Implementation Sequence

Aligned with PRD §13 and Doc 10 Phases 0–10:
1. **Phase 0 — Sign-off & Contract Lock:** Resolve platform decision (Expo + Vite), session/CSRF contract for mobile, `X-14` idempotency header, missing `GET`/attachment/notification/timeline endpoints, and payment/final-bill route conflicts.
2. **Phase 1 — Backend Foundation & Schema:** Install missing backend deps (`prisma`, `zod`, `bcrypt`, `decimal.js`, `node-cron`, `multer`, `pdfkit`, `jest`, `supertest`), author Prisma schema + MySQL 8 migrations, enforce insert-only DB permissions, and seed 2 hospitals, 2 Claims Managers, policies, members, and reference lists.
3. **Phase 2 — Core Pure Engines & Unit Tests:** Build deterministic `BR-07`–`BR-10`/`BR-14` calculation engine (`decimal.js`), `BR-01`–`BR-06` eligibility engine (with injected clock), and status machine (`FR-12`); verify all PRD §7.3 worked examples (`AC-1`–`AC-5`, `AC-14`).
4. **Phase 3 — Auth, RBAC & Hospital Isolation:** Implement MySQL sessions, `bcrypt`, 5-fail/15m lockout, 30m idle expiry, role guards, and hospital-scoped queries (`AC-11`).
5. **Phase 4 — Pre-Auth, MO Review & Concurrency:** Implement draft/submit, MO queue (oldest-first, 4h/1h timers, 48h `node-cron` auto-reject), `SELECT ... FOR UPDATE` transactional holds (`AC-13`), and visibility-filtered remarks (`AC-6`, `AC-12`, `AC-15`).
6. **Phase 5 — Admission, Enhancements, Discharge, Settlement & Payments:** Implement admit, up-to-5 enhancements (`AC-7`, `AC-8`), discharge, final bill, 2-approver settlement > Rs 1,00,000 (`AC-9`), and payment/reversal (`AC-10`), plus dashboard/reports (`FR-24`, `FR-25`).
7. **Phase 6 — Mobile App (`mobile-app/`, Expo SDK 58):** Configure API client + session persistence, role-gated Expo Router groups (`(auth)`, `(hospital)`, `(medical)`, `(claims)`, `(member)`), P0 screens, and SQLite `X-14` offline emergency queue.
8. **Phase 7 — Extras & Full Verification:** Build remaining `X-01`–`X-14` features (`X-08` QR, `X-07` uploads, `X-05` notifications, `X-10` PDFs) and run full `AC-1`–`AC-15` acceptance + concurrency + security tests across web and Android.
