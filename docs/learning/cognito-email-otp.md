# Cognito, JWT & Native Email OTP Flow

## What It Is
Amazon Cognito User Pools (`ESSENTIALS` tier) provide managed user registration, email verification, passwordless `USER_AUTH` (`EMAIL_OTP`), Cognito Groups (`patient`, `doctor`, `admin`), and signed RS256 JWTs.

## Why We Chose It
- Assignment mandates real Email+OTP login (no fake OTP) and Cognito/JWT.
- Eliminates building custom OTP tables, hashing, brute-force lockouts, and JWT signing keys.

## How We Implemented It Here
- `infra/sam_template_prod.json`: Configures `CareLinkUserPool` with `UserPoolTier: ESSENTIALS` and `AllowedFirstAuthFactors: ["EMAIL_OTP", "PASSWORD"]`, plus `AllowUserAuth` on the App Client.
- `backend/src/services/authService.js`: Implements `SignUp` -> `ConfirmSignUp` (assigns `patient` group only) -> `InitiateAuth(USER_AUTH, PREFERRED_CHALLENGE: EMAIL_OTP)` -> `RespondToAuthChallenge(EMAIL_OTP)`.
- `backend/src/middleware/auth.js`: Verifies the Cognito ID token via `aws-jwt-verify` on every protected Lambda.

## Common Mistakes
- Allowing users to pass `role: "admin"` at sign-up (privilege escalation).
- Relying on API Gateway JWT decoding alone without checking role groups inside Lambda.
- Logging OTP codes, sessions, or JWTs.

## 5 Viva Q&A
1. **Why can't a user register themselves as an admin?** `registerPatient` and `confirmSignUp` hardcode the `patient` Cognito group; only an existing admin can promote a user to `doctor`.
2. **How does `USER_AUTH` Email OTP work?** `InitiateAuth` asks Cognito to send a one-time code to the verified email and returns a stateful `Session`; `RespondToAuthChallenge` exchanges `EMAIL_OTP_CODE + Session` for JWTs.
3. **What is inside the Cognito ID JWT?** `sub` (userId), `email`, `cognito:groups` (roles), `iss`, `aud`, and `exp`.
4. **How does `aws-jwt-verify` validate tokens without calling Cognito on every request?** It fetches and caches the User Pool's public JWKS keys and verifies the RS256 signature locally.
5. **What happens if `SELECT_CHALLENGE` is returned?** Our `initiateEmailOtpLogin` automatically answers `SELECT_CHALLENGE` with `EMAIL_OTP` so the user immediately receives their email code.
