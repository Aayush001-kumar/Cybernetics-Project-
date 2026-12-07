# CareLink — Assignment Compliance Checklist

| # | Evaluator Check | Implementation | Status |
|---|---|---|---|
| 1 | Real Email + OTP Login | Cognito `ESSENTIALS` + `USER_AUTH` `EMAIL_OTP` | Verified |
| 2 | RBAC (URL + API) | Next.js role guards + Lambda `requireRole` + `AuditLog` (`403`) | Verified |
| 3 | CRUD + Pagination + Search + Filter (>= 1000 records) | `GSI1`/`GSI2`/`GSI3` cursor pagination + 1,400 seeded items | Verified |
| 4 | Private S3 Upload (<= 5 MB, PDF/JPG/PNG) | Pre-signed PUT + `HeadObject` confirm + authorized GET | Verified |
| 5 | Real-Time Status Without Refresh | API Gateway WebSocket (`$connect/$disconnect/push`) | Verified |
| 6 | Razorpay TEST (Success + Failure + Refund) | Server order + HMAC verify + `/failure` + idempotent webhook + `/refund` | Verified |
| 7 | In-App + Email Notifications | DynamoDB inbox + Amazon SES + WebSocket | Verified |
| 8 | Audit Log in DynamoDB | `ENTITY#AUDIT` (`who/what/when/outcome`) | Verified |
| 9 | Admin Charts (Daily + Status-wise) | `GET /admin/analytics` via `GSI3` + Admin Console charts | Verified |
| 10 | Rate Limit + Validation + XSS/Injection | Zod `safeString()`, DynamoDB TTL counters (`429`), 70/70 tests | Verified |
