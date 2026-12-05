# AWS Cost Estimation (CareLink Serverless)

## Monthly Estimate (Student / Demo Traffic: ~10,000 API calls, 1,400 DynamoDB items, 500 MB S3)
| Service | Free Tier / Pricing | Estimated Monthly Cost |
|---|---|---|
| **AWS Lambda** | 1M requests + 400,000 GB-seconds free/month | **\$0.00** |
| **API Gateway (REST + WS)** | 1M REST calls free (12 mo), then \$3.50/M | **\$0.00 – \$0.05** |
| **DynamoDB (PAY_PER_REQUEST)** | 25 GB storage + 25 WCU/RCU equivalent free | **\$0.00** |
| **Amazon S3 (Private Reports)** | 5 GB standard storage + 20,000 GETs free | **\$0.00 – \$0.02** |
| **Amazon Cognito (ESSENTIALS)** | 10,000 MAUs free on Essentials tier | **\$0.00** |
| **Amazon SES** | \$0.10 per 1,000 emails | **\$0.00 – \$0.05** |
| **AWS Amplify Hosting** | 1,000 build mins + 15 GB served free/month | **\$0.00** |
| **Total** | | **< \$0.15 / month** |
