# Add User Feature — Inspection & Implementation Analysis

## 1. Existing Backend User Model
- **Database Engine & Driver:** MySQL 8 using `mysql2/promise` (`backend/src/db/pool.js`), `backend/src/db/schema.sql`, and `backend/src/db/migrate.js`. (`backend/prisma/` is empty; Prisma is not used.)
- **`users` Table (`backend/src/db/schema.sql:80-94`):**
  - `id`: `INT AUTO_INCREMENT PRIMARY KEY`
  - `username`: `VARCHAR(100) NOT NULL UNIQUE` (no separate `email` column)
  - `name`: `VARCHAR(150) NOT NULL`
  - `role`: `ENUM('hospital_desk', 'medical_officer', 'claims_manager', 'member', 'admin') NOT NULL`
  - `hospital_id`: `INT NULL` (FK → `hospitals.id`, required when `role = 'hospital_desk'`)
  - `member_id`: `INT NULL` (FK → `members.id`, required when `role = 'member'`)
  - `password_hash`: `VARCHAR(255) NOT NULL` (`bcryptjs`, 10 salt rounds)
  - `failed_attempts`: `INT NOT NULL DEFAULT 0`
  - `locked_until`: `DATETIME NULL`
  - `active`: `TINYINT(1) NOT NULL DEFAULT 1`
  - `created_at`: `DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP`

## 2. Existing Database Relationships
- `users.hospital_id` → `hospitals.id` (`LEFT JOIN hospitals` on user queries; mandatory for `hospital_desk`).
- `users.member_id` → `members.id` (`LEFT JOIN members` on user queries; mandatory for `member`).
- `sessions.user_id` → `users.id` (server-side sessions stored in MySQL `sessions` table).
- **User vs Member:** `users` stores login accounts; `members` stores insured policyholders linked to `covers` and `policies`. Creating a `users` row does not create a `members` row.

## 3. Existing User-Related API Endpoints
Mounted under `/api/admin` in `backend/src/app.js` via `backend/src/routes/admin.js`:
- `GET /api/admin/users`: Returns `{ users: [...] }` with `id, username, name, role, hospital_id, hospital_name, member_id, member_no, failed_attempts, locked_until, active, created_at` (never returns `password_hash`).
- `POST /api/admin/users`: Validates `{ username (3..100), name (2..150), role, hospital_id?, member_id?, password (min 6) }` with Zod, enforces `hospital_id` for `hospital_desk` and `member_id` for `member`, hashes password with `bcryptjs`, returns `201 { id }` or `409 { error: 'Username already exists' }`.
- `PATCH /api/admin/users/:id`: Updates `active` (boolean) or `unlock: true` (resets `failed_attempts` and `locked_until`).

## 4. Existing Authorization Rules (Blocker / Decision Required)
- `backend/src/routes/admin.js:9` applies `router.use(authenticate, requireRole('admin'))` to **all** `/api/admin/*` routes.
- Per `PRD Health Cashless Pre-Authorization (Web and App).pdf` (Section 3) and `expo/app/_layout.tsx` / `expo/store/auth.store.ts`, **Admin is web-only** (`Not offered` on mobile).
- None of the 4 mobile roles (`hospital_desk`, `medical_officer`, `claims_manager`, `member`) are currently authorized to list or create users on the backend.
- **No restricted user-management workflow** (such as Hospital Desk creating same-hospital Desk users, or Medical Officer/Claims Manager creating users) exists in `backend/` today.

## 5. Existing Expo Settings / Profile Structure
- Each mobile role group has a `profile` tab (`expo/app/(hospital)/profile.tsx`, `(medical)/profile.tsx`, `(claims)/profile.tsx`, `(member)/profile.tsx`) displaying user info, session timeout details, and Logout.
- There is no shared Settings/User Management route yet.

## 6. Existing API Integration Approach
- `expo/services/api-client.ts` uses Axios (`adapter: 'fetch'`, `withCredentials: false`) with `EXPO_PUBLIC_API_URL` and attaches `Authorization: Bearer <token>` from `expo-secure-store`.
- `expo/services/mappers.ts` handles backend response unwrapping and snake_case → camelCase mapping.

## 7. Reusable Components and Services
- UI primitives in `expo/components/`: `ScreenContainer`, `AppHeader`, `SectionHeader`, `AppCard`, `FormInput`, `PrimaryButton`, `SecondaryButton`, `StatusBadge`, `LoadingState`, `EmptyState`, `ErrorState`, `ConfirmationDialog`, `AppIcon`.
- Services: `expo/services/preauth.service.ts` (`listHospitals` → `GET /api/hospitals`), `expo/services/member.service.ts` (`searchMembers` → `GET /api/members`).

## 8. Missing Functionality
- **Authorization policy** for which mobile role(s), if any, may access User Management and which roles/hospitals they may create.
- Backend route(s) permitting an authorized mobile role (if approved) to list/create users within allowed scope without weakening `requireRole('admin')` on `/api/admin/users`.
- Expo `UserManagement` service (`expo/services/user.service.ts`) + Settings `User Management` section, User List screen, and Add User screen.

## 9. Exact Files That Would Need Modification (Pending Permission Clarification)
- Backend (only if a mobile role is authorized): `backend/src/routes/` (new scoped route or permission check in `admin.js` / `users.js`) + `backend/tests/`.
- Expo:
  - `expo/types/api.ts` (user management DTOs)
  - `expo/services/user.service.ts` (new)
  - `expo/app/(<authorized-role>)/profile.tsx` (User Management section)
  - `expo/app/users/index.tsx` & `expo/app/users/new.tsx` (or role-scoped routes)
  - `expo/tests/` (UI & service tests)

## 10. Database Migration Necessary?
- **No.** The existing `users` table in `backend/src/db/schema.sql` already supports `username`, `name`, `role`, `hospital_id`, `member_id`, `password_hash`, `active`, `failed_attempts`, `locked_until`, and `created_at`.

## 11. Security Concerns
- Never allow `admin` into the mobile app unless PRD scope is explicitly changed.
- Never allow privilege escalation (e.g. Hospital Desk creating `admin`, `medical_officer`, or `claims_manager`, or creating users for another `hospital_id`).
- Never return `password_hash` or `sessions` data to the client, and never log plaintext passwords.
- Backend must derive `hospital_id` from `req.user.hospital_id` if a hospital-scoped role creates a same-hospital user.

## 12. Implementation Plan (Blocked on Permission Decision)
1. Confirm with the product/project owner **who** can add users from the Expo app (see Section 4 rule).
2. Implement/verify backend endpoint & authorization tests.
3. Add `expo/services/user.service.ts` and types.
4. Add Settings `User Management` section, User List screen, and Add User form using existing components.
5. Run backend + Expo Jest/TypeScript + live MySQL integration tests and deliver `docs/add-user-feature-implementation.md`.
