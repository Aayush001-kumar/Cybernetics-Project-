# CareLink — System Architecture

## 1. High-Level Architecture
```mermaid
flowchart LR
  Web["Next.js App Router (AWS Amplify)"] -->|HTTPS REST + JWT| APIGW["API Gateway REST"]
  Web -->|WSS + JWT| WSGW["API Gateway WebSocket"]
  Mobile["Expo Android APK (Offline SQLite + Queue)"] -->|HTTPS REST + JWT| APIGW
  Mobile -->|WSS + JWT| WSGW
  Web -->|Pre-signed PUT/GET| S3["Private S3 Reports Bucket"]
  Mobile -->|Pre-signed PUT/GET| S3
  Web -->|Cognito SDK USER_AUTH| Cognito["Cognito User Pool (ESSENTIALS)"]
  Mobile -->|Cognito SDK USER_AUTH| Cognito

  APIGW --> AuthMW["JWT & RBAC Middleware"]
  APIGW --> Lambdas["AWS Lambda Functions (Node 20)"]
  WSGW --> WSLambdas["WS $connect / $disconnect / push"]

  Lambdas --> DDB["DynamoDB Single Table (3 GSIs + TTL)"]
  Lambdas --> S3
  Lambdas --> SES["Amazon SES"]
  Lambdas --> RZP["Razorpay Test API"]
  RZP -->|Webhook HMAC| APIGW
```

## 2. Core Flows
- **Auth (`USER_AUTH` + `EMAIL_OTP`)**:
  1. Sign up: Cognito `SignUp` (`email`, `name`) -> Cognito sends 6-digit verification code -> `ConfirmSignUp` -> Backend post-confirmation or `/auth/sync` creates `User` + `PatientProfile` in DynamoDB and assigns default `patient` group (`doctor` assigned only by Admin; `admin` never self-assignable).
  2. Login: Cognito `InitiateAuth` (`AuthFlow: USER_AUTH`, `PreferredChallenge: EMAIL_OTP`) -> Cognito sends OTP via SES/Cognito mailer -> `RespondToAuthChallenge` (`EMAIL_OTP`) -> returns ID/Access/Refresh JWTs.
  3. API Auth: API Gateway Cognito Authorizer OR Lambda JWT verifier (`aws-jwt-verify`) + DynamoDB/group RBAC check on every protected route.
- **Appointment Booking & Double-Booking Lock**:
  - `TransactWriteItems` atomically creates `APPT#<appointmentId>` + `SLOT#<doctorId>#<slotStartUtc>` (`ConditionExpression: attribute_not_exists(PK)`).
  - State transitions validated server-side: `PENDING -> CONFIRMED|REJECTED|CANCELLED`; `CONFIRMED -> COMPLETED|CANCELLED|RESCHEDULED`. On `CANCELLED`/`REJECTED`, slot lock is deleted atomically.
- **S3 Reports (Pre-signed)**:
  1. `POST /reports/upload-url`: RBAC + rate limit -> validate `contentType` (`application/pdf`, `image/jpeg`, `image/png`) & `sizeBytes <= 5MB` -> store `PENDING_UPLOAD` metadata -> issue 5-min pre-signed `PUT` with `ContentLength` & `ContentType`.
  2. Client PUTs directly to S3.
  3. `POST /reports/:id/confirm`: Lambda calls `HeadObject` on S3, verifies `ContentLength <= 5242880` and allowed `ContentType`, updates status to `AVAILABLE`.
  4. `GET /reports/:id/download-url`: Authorizes patient owner or doctor assigned to the appointment (admin gets metadata only, not medical file) -> returns 2-min pre-signed `GET`.
- **Razorpay Payments & Webhooks**:
  - `POST /payments/order`: Creates Razorpay order (`amountPaise` calculated server-side from doctor's `consultationFee`), saves `CREATED` payment in DynamoDB.
  - `POST /payments/verify`: Verifies HMAC-SHA256 (`order_id + "|" + payment_id`) with `timingSafeEqual`; marks `PAID` (or records failure).
  - `POST /payments/webhook`: Verifies `x-razorpay-signature`, writes `IDEMPOTENCY#RZP#<eventId>` conditionally (`attribute_not_exists(PK)`), updates payment/refund state.
  - `POST /payments/:id/refund`: Admin/authorized refund via Razorpay Refund API, writes `Refund` record + audit log.
- **Real-time WebSocket**:
  - `$connect` validates JWT from `?token=...`, stores `WS#<userId>` / `CONN#<connectionId>` with 2h TTL.
  - `$disconnect` removes connection record via `GSI1`.
  - Backend pushes lightweight events (`{ type: "APPOINTMENT_UPDATED", appointmentId, status }`); clients refetch full state.
- **Mobile Offline Mode**:
  - Caches doctors, upcoming appointments, and prescription summaries in SQLite (`expo-sqlite` / AsyncStorage fallback). Tokens stay strictly in `expo-secure-store`. Medical reports are NEVER cached offline.
  - Offline mutations allowed: create appointment request (`PENDING_SYNC`), edit profile notes. Each queued action gets a UUID `idempotencyKey`. On NetInfo reconnect, queue flushes sequentially with exponential backoff; server-wins on conflict.

## 3. DynamoDB Single-Table Design (`CareLinkTable`)
- Keys: `PK` (S), `SK` (S)
- GSIs:
  - `GSI1`: `GSI1PK` (S), `GSI1SK` (S)
  - `GSI2`: `GSI2PK` (S), `GSI2SK` (S)
  - `GSI3`: `GSI3PK` (S), `GSI3SK` (S)
- TTL attribute: `ttl` (N)

| Entity | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK | GSI3PK / GSI3SK | Key Access Patterns |
|---|---|---|---|---|---|---|
| User | `USER#<userId>` | `PROFILE` | `EMAIL#<emailLower>` / `USER#<userId>` | `ENTITY#USER` / `<createdAt>#<userId>` | — | Get user by ID; lookup by email; admin list users |
| PatientProfile | `USER#<userId>` | `PATIENT_PROFILE` | — | — | — | Get/update patient medical metadata & notes |
| Doctor | `DOCTOR#<doctorId>` | `PROFILE` | `ENTITY#DOCTOR` / `<nameLower>#<doctorId>` | `SPECIALTY#<specLower>` / `<fee>#<doctorId>` | — | Get doctor; list/search by name prefix; filter by specialty |
| Availability | `DOCTOR#<doctorId>` | `AVAIL#<dateOrDay>` | — | — | — | Get/set weekly or date-specific slots |
| SlotLock | `SLOT#<doctorId>#<utcIso>` | `LOCK` | — | — | — | Atomic double-booking prevention (`attribute_not_exists`) |
| Appointment | `APPT#<apptId>` | `META` | `PATIENT#<patientId>#APPTS` / `<slotUtc>#<apptId>` | `DOCTOR#<doctorId>#APPTS` / `<slotUtc>#<apptId>` | `ENTITY#APPT` / `<slotDate>#<apptId>` | Get appt; patient list; doctor list; admin date/status charts & list |
| Report | `APPT#<apptId>` | `REPORT#<reportId>` | `PATIENT#<patientId>#REPORTS` / `<createdAt>#<reportId>` | `REPORT#<reportId>` / `META` | — | List by appt; list by patient; lookup by reportId |
| Prescription | `APPT#<apptId>` | `PRESC#<prescId>` | `PATIENT#<patientId>#PRESCS` / `<createdAt>#<prescId>` | `PRESC#<prescId>` / `META` | — | List by appt; list by patient; lookup by prescId |
| Payment | `APPT#<apptId>` | `PAYMENT#<payId>` | `PATIENT#<patientId>#PAYMENTS` / `<createdAt>#<payId>` | `RZP_ORDER#<orderId>` / `META` | `ENTITY#PAYMENT` / `<createdAt>#<payId>` | List by appt/patient; lookup by Razorpay orderId; admin list |
| Refund | `APPT#<apptId>` | `REFUND#<refundId>` | `PAYMENT#<payId>#REFUNDS` / `<createdAt>#<refundId>` | — | — | List refunds by appt or payment |
| Notification | `USER#<userId>#NOTIFS` | `<createdAt>#<notifId>` | `NOTIF#<notifId>` / `META` | — | — | User inbox (newest first); mark read |
| AuditLog | `ENTITY#AUDIT` | `<createdAt>#<auditId>` | `ACTOR#<actorId>#AUDIT` / `<createdAt>#<auditId>` | `TARGET#<targetId>#AUDIT` / `<createdAt>#<auditId>` | — | Admin audit log (newest first); filter by actor/target |
| WsConnection | `WS#<userId>` | `CONN#<connId>` | `CONN#<connId>` / `META` | — | — | Fan-out push to user; cleanup on `$disconnect` |
| RateLimit | `RATELIMIT#<scope>#<id>#<bucket>` | `COUNTER` | — | — | — | Atomic sliding/fixed window counter (TTL) |
| Idempotency | `IDEMPOTENCY#<key>` | `META` | — | — | — | Conditional write for webhooks & offline sync (TTL) |
