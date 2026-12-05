# CareLink — Project Instructions

## 1. Purpose
CareLink is a serverless Doctor Appointment & Medical Report Management System built for Cybernetics SD Assignment (Problem C).
It consists of:
- `backend/`: AWS Lambda (Node.js 20, JavaScript) + API Gateway (REST + WebSocket) + DynamoDB single-table + Cognito + S3 + SES + Razorpay + SAM (`infra/sam_template_prod.json`)
- `frontend-web/`: Next.js App Router web application (deployed on AWS Amplify Hosting)
- `frontend-mobile/`: React Native (Expo) Android application with offline-first cache & sync queue (built into a single APK)

## 2. Mandatory Non-Negotiable Rules
1. **AWS Serverless Only**: No EC2, no MySQL/MongoDB. DynamoDB single-table is the primary DB. All backend APIs run on AWS Lambda behind API Gateway.
2. **Storage**: Private S3 bucket (`BlockPublicAccess`, SSE-S3, restricted CORS). Pre-signed PUT (max 5 MB, PDF/JPG/PNG only) and pre-signed GET only. Never use Multer or proxy file binaries through Lambda/Next.js.
3. **No Backend in Next.js**: No database, secret keys, or business logic in Next.js API routes. Next.js talks only to the deployed API Gateway REST & WebSocket URLs.
4. **Auth & RBAC**: Cognito User Pool (`ESSENTIALS` tier) with native `USER_AUTH` + `EMAIL_OTP` login and email verification at sign-up. Roles via Cognito Groups (`patient`, `doctor`, `admin`). Every protected Lambda verifies JWT + role server-side. `admin` role is never self-assignable at registration.
5. **Appointment State Machine (Server-Validated)**:
   - `PENDING` -> `CONFIRMED` | `REJECTED` | `CANCELLED`
   - `CONFIRMED` -> `COMPLETED` | `CANCELLED` | `RESCHEDULED`
   - All timestamps stored in UTC ISO-8601; displayed in client local timezone.
   - Double-booking prevented atomically via DynamoDB `TransactWriteItems` on a slot-lock item.
6. **Payments**: Razorpay TEST mode only. Orders created in Lambda, HMAC signature verified in Lambda, webhooks idempotent via conditional DynamoDB write, refunds via Razorpay API. Never trust client-reported payment success.
7. **Security**: Rate limiting (API Gateway + DynamoDB TTL counters on auth/upload/payment), Zod input validation, XSS/injection sanitization/rejection, strict CORS, security headers, audit logging in DynamoDB (`who/what/when/outcome`). Never log passwords, OTPs, JWTs, report content, or secrets.
8. **Mobile Offline**: `expo-sqlite` / `AsyncStorage` for cached read data & pending-action queue; `expo-secure-store` for tokens only; NetInfo connectivity detection; idempotency keys + retry with backoff; server-wins conflict resolution. Never store medical report files offline.
9. **Code Quality & Git**: Small readable files, no clever abstractions, target >= 80% backend coverage (min 70%) with Jest + `aws-sdk-client-mock`, >= 40 meaningful commits (target 60+), Postman collection at `postman/doctor-system.postman_collection.json`, SAM template at `infra/sam_template_prod.json`.

## 3. Repository Structure
- `backend/src/{functions,handlers,services,repositories,middleware,validators,models,utils,config}` & `backend/tests/`
- `frontend-web/{.agents,src/{app,components,features,hooks,lib,services,store,styles},tests}`
- `frontend-mobile/{.agents,src/{navigation,screens,components,features,services,hooks,store,offline,utils},tests}`
- `infra/{sam_template_prod.json,parameters,policies,README.md}`
- `tests/{integration,e2e,security,fixtures}`
- `postman/doctor-system.postman_collection.json`
- `scripts/` (includes 1000-record seed script)
- `docs/learning/` (viva-ready topic guides & `viva-cheatsheet.md`)
- `.agents/` (continuity system)

## 4. Standard Code Pattern (Backend)
All Lambdas follow a layered separation:
1. **Handler** (`backend/src/handlers/*.js`): Wraps business logic with middleware (`withAuth`, `requireRole`, `withErrorHandler`, `withRateLimit`), parses & validates input via Zod validator, calls service, returns standardized JSON response (`{ ok: true, data, meta }` or `{ ok: false, error: { code, message, details } }`).
2. **Service** (`backend/src/services/*.js`): Pure business rules, state-machine checks, audit log calls, notifications. No raw AWS SDK calls where avoidable.
3. **Repository** (`backend/src/repositories/*.js`): DynamoDB `DocumentClient` operations (`GetCommand`, `QueryCommand`, `PutCommand`, `UpdateCommand`, `TransactWriteCommand`). Zero `ScanCommand` in normal endpoints.
4. **Unit Test** (`backend/tests/**/*.test.js`): Uses `aws-sdk-client-mock` (`mockClient(DynamoDBDocumentClient)`) to test repository/service/handler behavior including negative, RBAC, and validation failure cases.

## 5. Git & Continuity Rules
- Never `--force`, never rewrite history, never commit `.env` or secrets, never `git add .` blindly.
- Before each commit: run tests/lint, update `.agents/task-board.md`, `.agents/handoff.md`, `.agents/test-status.md`, and `.agents/history/<feature>.md` (when a feature finishes).
- Commit with conventional messages (`feat:`, `fix:`, `test:`, `docs:`, `infra:`, `refactor:`, `chore:`) and push to `origin main`.
