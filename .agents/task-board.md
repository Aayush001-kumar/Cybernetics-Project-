# CareLink — Task Board

States: `NOT_STARTED` | `IN_PROGRESS` | `BLOCKED` | `IMPLEMENTED` | `TESTED` | `COMMITTED` | `PUSHED`

| ID | Phase | Feature / Task | State | Commit |
|---|---|---|---|---|
| P0-1 | P0 | Repo audit, `.gitignore`, `.agents/` (root, web, mobile) | COMMITTED | c23dbec |
| P0-2 | P0 | `docs/learning/` skeleton + `viva-cheatsheet.md` + `README.md` | COMMITTED | c23dbec |
| P1-1 | P1 | Backend package setup (Node 20, Jest, ESLint, Zod, AWS SDK v3, shared response/error) | COMMITTED | 271ab0c |
| P1-2 | P1 | `frontend-web` Next.js App Router foundation + `.env.example` | COMMITTED | pending |
| P1-3 | P1 | `frontend-mobile` Expo foundation + `.env.example` | COMMITTED | pending |
| P2-1 | P2 | SAM template `infra/sam_template_prod.json` (DDB, S3, Cognito, REST/WS API, IAM) | COMMITTED | pending |
| P2-2 | P2 | First skeleton deploy to AWS (Gate: `AUTHORIZE DEPLOY`) | BLOCKED | — |
| P3-1 | P3 | Backend Auth (`USER_AUTH` Email OTP, signup/confirm, JWT + RBAC middleware) | COMMITTED | 9038664 |
| P3-2 | P3 | Web Auth UI (Email OTP login, signup, verify, role routing) | COMMITTED | 10d2708 |
| P3-3 | P3 | Mobile Auth UI (`expo-secure-store` + Email OTP) | IN_PROGRESS | — |
| P4-1 | P4 | Doctors, PatientProfile & Availability backend + pagination/search/filter | COMMITTED | 76133b3 |
| P4-2 | P4 | Seed script (`scripts/seed.js`) >= 1000 records | COMMITTED | 73832d9 |
| P4-3 | P4 | Web & Mobile Doctor directory + availability UI | IN_PROGRESS | 141f76f |
| P5-1 | P5 | Appointments backend (booking lock, state machine, audit log) | COMMITTED | 96977c6 |
| P5-2 | P5 | Web & Mobile Appointment booking + management UI | IN_PROGRESS | f4110e8 |
| P6-1 | P6 | Reports backend (pre-signed PUT, HEAD confirm, authorized GET) | COMMITTED | c6f2129 |
| P6-2 | P6 | Prescriptions backend (draft/publish, patient view) | COMMITTED | c6f2129 |
| P6-3 | P6 | Web & Mobile Reports upload/download + Prescriptions UI | IN_PROGRESS | f4110e8 |
| P7-1 | P7 | Razorpay TEST backend (order, HMAC verify, webhook idempotency, refund) | COMMITTED | 274cf8a |
| P7-2 | P7 | Web & Mobile Razorpay payment UI (success/failure/refund) | IN_PROGRESS | f4110e8 |
| P8-1 | P8 | Notifications (in-app DynamoDB + SES email + WebSocket `$connect/$disconnect/push`) | COMMITTED | 5bc9286 |
| P8-2 | P8 | Web & Mobile real-time WebSocket updates + notification center | IN_PROGRESS | f4110e8 |
| P9-1 | P9 | Mobile offline cache (`expo-sqlite`), NetInfo, sync queue + idempotency | IN_PROGRESS | — |
| P10-1 | P10 | Admin backend APIs (users, doctors, payments, audit logs, daily & status charts) | COMMITTED | 091d194 |
| P10-2 | P10 | Admin web dashboard + charts | COMMITTED | 78f9958 |
| P11-1 | P11 | QA: >= 80% coverage, security tests (RBAC, XSS, injection, upload, rate limit) | TESTED | pending |
| P11-2 | P11 | Lighthouse > 85 audit & 1000-record query verification | NOT_STARTED | — |
| P12-1 | P12 | Deploy SAM prod stack, Amplify web, and Android APK | NOT_STARTED | — |
| P13-1 | P13 | Submission pack (final README, Postman collection, demo script, checklists) | NOT_STARTED | — |
