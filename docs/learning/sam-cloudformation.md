# AWS SAM & CloudFormation (`sam_template_prod.json`)

## What It Is
AWS SAM (Serverless Application Model) extends CloudFormation with concise `AWS::Serverless::Function` and `AWS::Serverless::Api` resources, plus built-in `esbuild` bundling and local/remote deployment (`sam build && sam deploy`).

## Why We Chose It
- Single-command reproducible Infrastructure-as-Code (`infra/sam_template_prod.json`) with zero manual console clicking for core backend resources.
- Native `esbuild` bundling shrinks Node.js 20 Lambdas cleanly.

## How We Implemented It Here
- `infra/sam_template_prod.json` defines DynamoDB (`CareLinkTable`), private S3 (`CareLinkReportsBucket`), Cognito User Pool (`ESSENTIALS` tier with `EMAIL_OTP`), API Gateway REST + WebSocket, and Lambdas.

## Common Mistakes
- Using `UserPoolTier: LITE` (default) with `SignInPolicy.AllowedFirstAuthFactors` — fails CloudFormation validation; must be `ESSENTIALS`.
- Leaving S3 bucket without `PublicAccessBlockConfiguration` or hardcoding secrets in `Globals.Environment` instead of `NoEcho` parameters / SSM.

## 5 Viva Q&A
1. **What is the difference between CloudFormation and SAM?** SAM is a CloudFormation transform (`AWS::Serverless-2016-10-31`) that expands short serverless definitions into full CloudFormation resources during deploy.
2. **Why JSON instead of YAML?** Assignment specifies `infra/sam_template_prod.json`; JSON is natively parsed by CloudFormation and easily validated by scripts.
3. **How does `BuildMethod: esbuild` help?** It tree-shakes and bundles only imported code for each Lambda handler rather than zipping all `node_modules`.
4. **Why set `NoEcho: true` on secret parameters?** Prevents CloudFormation console/CLI from printing Razorpay secrets in plaintext logs.
5. **Why set CloudWatch LogGroup `RetentionInDays: 14`?** Prevents unbounded log storage costs in AWS.
