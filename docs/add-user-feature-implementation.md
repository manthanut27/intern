# Add User Feature — Implementation Summary

## 1. Overview
Implemented a hospital-scoped **User Management** feature inside the Expo mobile application's **Settings / Profile** screen (`expo/app/(hospital)/profile.tsx`), backed by a dedicated, authorization-enforced `/api/users` route in `backend/`.

## 2. Role-Based Access Rules
- **Authorized Mobile Role:** `hospital_desk` (`HOSPITAL_DESK`) only.
  - Can list only `hospital_desk` users belonging to their own assigned `hospital_id`.
  - Can create only `hospital_desk` users for their own assigned `hospital_id` (server-enforced; `hospital_id` is derived from `req.user.hospital_id`).
  - Privilege escalation (`role !== 'hospital_desk'`) and cross-hospital creation (`hospital_id !== req.user.hospital_id`) return `403`.
- **Excluded Mobile Roles:** `medical_officer`, `claims_manager`, and `member` do not see User Management in their Profile/Settings screens and receive `403` from `/api/users`.
- **Web Admin:** `admin` remains web-only (`Not offered` on mobile) and `/api/admin/users` remains untouched (`requireRole('admin')`).

## 3. Database Changes
- **None.** Reused the existing `users` table in `backend/src/db/schema.sql` (`username`, `name`, `role`, `hospital_id`, `password_hash`, `active`, `created_at`). No migration was required.

## 4. API Endpoints
- **Added (`backend/src/routes/users.js`, mounted at `/api/users`):**
  - `GET /api/users` — Lists same-hospital `hospital_desk` users (never returns `password_hash`).
  - `POST /api/users` — Validates `{ username, name, password }`, enforces `hospital_desk` + `req.user.hospital_id`, hashes password with `bcryptjs` (10 rounds), handles duplicate username (`409`), returns `201 { user }`.
- **Preserved:** `backend/src/routes/admin.js` (`/api/admin/users`) remains unchanged for web Admin.

## 5. Changed Files
### Backend
- `backend/src/routes/users.js` (created)
- `backend/src/app.js` (mounted `/api/users`)
- `backend/tests/users.test.js` (created)

### Expo
- `expo/types/api.ts` (added `HospitalUserItem`, `CreateHospitalUserRequest`)
- `expo/services/user.service.ts` (created)
- `expo/app/(hospital)/_layout.tsx` (registered hidden `users/index` and `users/new` routes)
- `expo/app/(hospital)/profile.tsx` (added `User Management` section)
- `expo/app/(hospital)/users/index.tsx` (created User List screen)
- `expo/app/(hospital)/users/new.tsx` (created Add User form screen)
- `expo/tests/user-management.test.ts` (created)

## 6. How to Run & Test
1. **Backend:**
   ```powershell
   cd .\backend\
   npm run dev
   ```
2. **Expo App:**
   ```powershell
   cd .\expo\
   npx expo start --android -c
   ```
3. **Manual Test Flow:**
   - Sign in as `desk_hosp_a` / `Demo@123`.
   - Open the **Profile** tab → **User Management** → **Manage Users** or **Add User**.
   - Create a new user (Full Name, unique Username, Password ≥ 6 chars, Confirm Password).
   - Verify the new user appears in the list, then log out and sign in with the newly created user.
