# CareLink Infrastructure (AWS SAM)

## Template
- `sam_template_prod.json` defines all AWS resources declaratively:
  - `CareLinkTable` (DynamoDB Single-Table + `GSI1`, `GSI2`, `GSI3` + TTL + PITR)
  - `CareLinkReportsBucket` (Private S3 + BlockPublicAccess + AES256 + restricted CORS)
  - `CareLinkUserPool` (Cognito `ESSENTIALS` tier, `EMAIL_OTP` + `PASSWORD`, groups `patient`/`doctor`/`admin`)
  - `CareLinkRestApi` (API Gateway REST with stage throttling & CORS)
  - `CareLinkWebSocketApi` (API Gateway WebSocket for real-time updates)
  - Scoped Lambda functions bundled with `esbuild`

## Commands
```bash
sam validate -t infra/sam_template_prod.json
sam build -t infra/sam_template_prod.json
sam deploy --guided -t infra/sam_template_prod.json --stack-name carelink-prod
```
