# RBAC, Rate Limiting & XSS/Injection Prevention

## What It Is
Defense-in-depth across every Lambda: Role-Based Access Control (`requireRole`), per-user/IP rate limiting (`withRateLimit`), Zod schema validation, XSS payload rejection, and DynamoDB audit logging.

## Why We Chose It
- Evaluators explicitly test: non-admin blocked from admin URL & API (`403`), XSS/injection payloads fail (`400`), rate limiting (`429`), and DynamoDB audit logs.

## How We Implemented It Here
- `backend/src/middleware/auth.js`: `requireAuth` + `requireRole(['admin'])` logs `RBAC_DENIED` to `AuditLog` and returns `403`.
- `backend/src/middleware/rateLimit.js` + `rateLimitRepository.js`: Atomic DynamoDB TTL counter per scope (`AUTH`, `UPLOAD`, `PAYMENT`).
- `backend/src/validators/common.js` + `utils/sanitize.js`: `safeString()` rejects `<script>`, `onerror=`, `javascript:`, and HTML tags at validation time.

## Common Mistakes
- Checking roles only in the Next.js frontend (anyone can `curl` the API directly).
- Using `FilterExpression` or dynamic string interpolation instead of parameterized DynamoDB expressions.

## 5 Viva Q&A
1. **What happens when a patient calls an admin API?** `requireRole(['admin'])` writes an `RBAC_DENIED` entry to DynamoDB `AuditLog` and returns HTTP `403 Forbidden`.
2. **How does DynamoDB rate limiting clean up old keys?** Each `RATELIMIT#...` item sets a `ttl` attribute; DynamoDB deletes expired counters automatically.
3. **How are XSS payloads blocked?** `safeString()` runs `hasDangerousPayload()` during Zod validation and rejects HTML tags or `javascript:` URIs with `400 VALIDATION_ERROR`.
4. **Why are NoSQL injection risks low in DynamoDB SDK v3?** All values are passed via `ExpressionAttributeValues` placeholders (`:val`), never concatenated into query strings.
5. **What does the AuditLog record?** `actorId`, `actorRole`, `action`, `targetType`, `targetId`, `outcome`, sanitized `metadata`, `ip`, and UTC `createdAt`.
