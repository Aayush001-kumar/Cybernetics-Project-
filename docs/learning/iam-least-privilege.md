# IAM Least Privilege

## What It Is
Granting each AWS Lambda function ONLY the exact IAM actions and resource ARNs it needs (e.g. `dynamodb:GetItem`, `s3:PutObject` on a single table/bucket ARN), never `*` wildcard admin permissions.

## Why We Chose It
- Limits blast radius if a dependency or handler is ever compromised.
- Required by security best practices and assignment evaluation.

## How We Implemented It Here
- In `infra/sam_template_prod.json`, each Lambda will declare scoped SAM policies (`DynamoDBCrudPolicy`, `S3CrudPolicy`, or explicit `Statement` blocks scoped to `!GetAtt CareLinkTable.Arn` and `!Sub "${CareLinkReportsBucket.Arn}/*"`).

## Common Mistakes
- Giving Lambdas `AmazonDynamoDBFullAccess` or `Action: "*"` on `Resource: "*"`.
- Forgetting to include `${TableArn}/index/*` when querying `GSI1`/`GSI2`/`GSI3`.

## 5 Viva Q&A
1. **Why must GSI ARNs be included in IAM policies?** In DynamoDB, querying `GSI1` checks permission against `arn:aws:dynamodb:.../table/CareLinkTable/index/*`, not just the base table ARN.
2. **How does S3 pre-signed URL authorization relate to IAM?** A pre-signed URL only works if the signing Lambda's IAM role actually has `s3:PutObject` (for upload) or `s3:GetObject` (for download).
3. **Why separate read/write policies from `AdminRole`?** Lambdas like public doctor listing only need `dynamodb:Query`/`GetItem`, never `DeleteItem` or `cognito-idp:AdminAddUserToGroup`.
4. **What is the difference between an IAM Role and an IAM User?** Lambdas assume temporary credentials via an IAM Execution Role (rotated automatically by AWS), never static IAM User access keys.
5. **Where are IAM roles defined in our repo?** Declaratively inside `infra/sam_template_prod.json`.
