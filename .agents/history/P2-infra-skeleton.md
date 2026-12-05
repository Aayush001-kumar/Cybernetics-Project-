# Feature History: P2 — SAM Infrastructure Skeleton

- **Objective**: Author `infra/sam_template_prod.json` with DynamoDB single-table (`GSI1`, `GSI2`, `GSI3`, TTL, PITR), private S3 bucket, Cognito `ESSENTIALS` pool with `EMAIL_OTP`, API Gateway REST + WebSocket, and initial `HealthFunction`.
- **Files**: `infra/sam_template_prod.json`, `infra/README.md`, `docs/learning/{sam-cloudformation,dynamodb-single-table,iam-least-privilege}.md`
- **Viva Q&A**:
  1. *Why deploy a skeleton early?* Catches IAM, Cognito tier, and CORS wiring issues early rather than on submission day.
  2. *How is the S3 bucket locked down?* `PublicAccessBlockConfiguration` blocks all public ACLs/policies, SSE-AES256 encrypts objects at rest, and CORS restricts origins.
  3. *Why `PAY_PER_REQUEST` on DynamoDB?* Scales seamlessly to zero idle cost.
