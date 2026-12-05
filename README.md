# CareLink — Doctor Appointment & Medical Report Management System

Serverless healthcare appointment, medical report, prescription, and payment platform built for **Cybernetics SD Assignment (Problem C)**.

## 1. Architecture
- **Backend**: AWS Lambda (Node.js 20, CommonJS, `esbuild`), API Gateway (REST + WebSocket), DynamoDB Single-Table (`3 GSIs + TTL`), Cognito User Pool (`ESSENTIALS` tier, `USER_AUTH` + `EMAIL_OTP`), Private S3 Bucket (pre-signed PUT/GET), Amazon SES, Razorpay TEST API.
- **Web**: Next.js 15 App Router + Tailwind CSS (hosted on AWS Amplify Hosting; zero backend logic in Next.js API routes).
- **Mobile**: React Native (Expo) single Android APK with `expo-secure-store` for JWTs, `expo-sqlite` cache, `NetInfo` connectivity detection, and idempotent offline sync queue.
- **IaC**: AWS SAM JSON template at `infra/sam_template_prod.json`.

## 2. Run Locally in < 10 Minutes
```bash
# 1. Backend tests & lint (uses aws-sdk-client-mock, no AWS account needed)
cd backend && npm install && npm run lint && npm run test:coverage

# 2. Seed script dry-run (generates 1,400 single-table records)
node ../scripts/seed.js --dry-run

# 3. Web frontend
cd ../frontend-web && cp .env.example .env.local && npm install && npm run dev

# 4. Mobile frontend
cd ../frontend-mobile && cp .env.example .env && npm install && npx expo start
```

## 3. Deploy to AWS (SAM + Amplify + EAS APK)
1. **Backend (AWS SAM)**:
   ```bash
   sam validate -t infra/sam_template_prod.json
   sam build -t infra/sam_template_prod.json
   sam deploy --guided -t infra/sam_template_prod.json --stack-name carelink-prod
   ```
   Seed 1,400 records into the deployed table:
   ```bash
   TABLE_NAME=CareLinkTable-prod AWS_REGION=ap-south-1 node scripts/seed.js
   ```
2. **Web (AWS Amplify Hosting)**: Connect GitHub repo, set monorepo root = `frontend-web`, add `NEXT_PUBLIC_*` env vars from SAM outputs.
3. **Android APK (Expo EAS)**: Set `EXPO_PUBLIC_*` env vars to the deployed SAM URLs (never `localhost`) and run `eas build -p android --profile preview`.

## 4. Security Highlights
- Cognito `EMAIL_OTP` + server-side `aws-jwt-verify` + Cognito group RBAC (`patient`, `doctor`, `admin`) on every protected Lambda.
- Atomic DynamoDB `TransactWriteItems` slot locking prevents double-booking.
- Private S3 bucket (`BlockPublicAccess`, SSE-AES256) with 5 MB & `PDF/JPG/PNG` enforcement + `HeadObject` confirmation.
- Razorpay HMAC-SHA256 (`timingSafeEqual`) + conditional webhook idempotency.
- Zod input validation + XSS payload rejection + DynamoDB TTL rate limiting + immutable `AuditLog`.

## 5. Testing & Postman
- Backend unit + security suite: **69/69 passed**, **90.87% statements**, **78.91% branches**, **91.24% lines**.
- Postman collection: `postman/doctor-system.postman_collection.json`.

## 6. AWS Cost Estimate
Estimated **< \$0.15/month** under student/demo traffic (covered almost entirely by AWS Free Tier; see `docs/learning/aws-cost-estimation.md`).

## 7. If I Had 1 More Week
- Add automated Playwright E2E + Lighthouse CI checks in GitHub Actions.
- Add custom SES HTML email templates and SMS fallback notifications.
- Add doctor calendar drag-and-drop slot management.
