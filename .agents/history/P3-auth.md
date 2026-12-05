# Feature History: P3 — Auth, Cognito Email OTP, JWT & RBAC

- **Objective**: Implement passwordless Cognito `USER_AUTH` (`EMAIL_OTP`), sign-up confirmation (`patient` group only), JWT verification middleware (`aws-jwt-verify`), RBAC group guard (`patient`/`doctor`/`admin`), DynamoDB TTL rate limiting, and immutable `AuditLog`.
- **Files**:
  - `backend/src/utils/pagination.js`
  - `backend/src/repositories/{auditRepository,rateLimitRepository,userRepository}.js`
  - `backend/src/middleware/{auth,rateLimit}.js`
  - `backend/src/validators/authValidator.js`
  - `backend/src/services/authService.js`
  - `backend/src/handlers/auth.js`
  - `backend/tests/unit/{repositories-auth,auth}.test.js`
  - `docs/learning/{cognito-email-otp,rbac-and-security}.md`
- **Tests**: 31/31 tests passed (4 suites), 93.03% statements, 78.04% branches, 93.54% lines.
- **Viva Q&A**:
  1. *How is privilege escalation prevented at sign-up?* `registerPatient` and `confirmSignUp` never read a role from request body; Cognito group `patient` is assigned explicitly.
  2. *How does `requireRole` prove RBAC failures?* Denied requests write an `RBAC_DENIED` entry to DynamoDB `AuditLog` and return `403`.
  3. *How does rate limiting survive across Lambda containers?* Counters are stored atomically in DynamoDB with TTL buckets (`RATELIMIT#<scope>#<id>#<bucket>`).
