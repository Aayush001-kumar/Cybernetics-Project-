# Feature History: P0 — Bootstrap & Continuity Setup

- **Objective**: Inspect repository, establish `.agents/` continuity system, design DynamoDB single-table access patterns, verify AWS Cognito Email OTP configuration, initialize `docs/learning/`, and commit baseline.
- **Files Created**:
  - `.gitignore`
  - `.agents/{instructions.md,skills.yaml,architecture.md,decisions.md,task-board.md,handoff.md,test-status.md}`
  - `.agents/history/P0-bootstrap.md`
  - `frontend-web/.agents/instructions.md`, `frontend-mobile/.agents/instructions.md`
  - `docs/learning/{README.md,viva-cheatsheet.md}`
  - `README.md`
- **Key Decisions**:
  - Verified Cognito `UserPoolTier: ESSENTIALS` with `SignInPolicy.AllowedFirstAuthFactors: ["EMAIL_OTP", ...]` in CloudFormation.
  - Designed DynamoDB single-table (`CareLinkTable`) with 3 GSIs (`GSI1`, `GSI2`, `GSI3`) and `ttl` covering all 12 core entities + slot locks, rate limits, and idempotency without any table `Scan`.
- **Viva Q&A**:
  1. *Why single-table DynamoDB instead of 12 separate tables?* Fewer CloudFormation resources, atomic cross-entity transactions (`TransactWriteItems` for Appointment + SlotLock), and predictable single-digit millisecond queries via overloaded `PK`/`SK` + GSIs.
  2. *Why `ESSENTIALS` tier in Cognito?* Native passwordless `USER_AUTH` with `EMAIL_OTP` requires `UserPoolTier: ESSENTIALS` or `PLUS`; the default `LITE` tier rejects `SignInPolicy`.
  3. *Why pre-signed S3 URLs instead of uploading through Lambda?* API Gateway has a 10 MB payload limit and Lambda bills for wait time; pre-signed PUT lets clients upload directly to private S3, then Lambda verifies size/type via `HeadObject`.
