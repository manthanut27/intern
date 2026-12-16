# Health Cashless Pre-Authorization (Mobile)

Expo (SDK 58) React Native TypeScript client for the Health Cashless Pre-Authorization platform.

## Setup

1. Copy `.env.example` to `.env`:
   - `EXPO_PUBLIC_API_URL` — Backend API base URL (default `http://10.0.2.2:5000/api` for Android emulator, or your LAN IP for a physical device).
   - `EXPO_PUBLIC_APP_ENV` — Environment name (default `development`).
   - `EXPO_PUBLIC_USE_MOCKS` — Optional (`true` to force isolated mock data without hitting the backend).
2. Install dependencies:
   ```bash
   npm install
   ```

## Running on Android

```bash
npx expo start --android
```

Or using the npm script:

```bash
npm run android
```

## Running Tests & Typecheck

- Run Jest unit & component tests:
  ```bash
  npm test
  ```
- Run TypeScript typecheck:
  ```bash
  npm run typecheck
  ```
- Verify Android Metro production bundle:
  ```bash
  npx expo export --platform android
  ```

## Demo Mock Accounts

When `EXPO_PUBLIC_USE_MOCKS=true` or the backend is unreachable, the following mock accounts are available (password for all: `Password@123`):

| Role | Email / Username | Notes |
| --- | --- | --- |
| Hospital Desk | `desk@hospital.in` | Apollo City Hospital (`hos_001`) |
| Medical Officer | `mo@insurer.in` | Reviews pre-auth queue & queries/rejections |
| Claims Manager | `claims@insurer.in` | Settlement approvals (dual-approver > ₹1,00,000) |
| Member | `member@insurer.in` | Digital E-Card QR (`memberId` only) & cover status |
| Admin (Blocked) | `admin@insurer.in` | Web-only; blocked on mobile (`Admin portal is web-only`) |
