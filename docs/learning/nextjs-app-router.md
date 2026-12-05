# Next.js App Router & AWS Amplify Hosting

## What It Is
Next.js App Router (`src/app/`) uses file-based routing, React Server Components by default, and client components (`'use client'`) only where browser interactivity is needed.

## Why We Chose It
- Clean layout nesting for role-specific dashboards (`/patient`, `/doctor`, `/admin`).
- High Lighthouse performance (> 85) by shipping minimal client JavaScript.
- Deploys natively on **AWS Amplify Hosting** directly from GitHub (`frontend-web` monorepo root).

## How We Implemented It Here
- `frontend-web/src/app/` holds pages and layouts.
- `frontend-web/src/services/apiClient.js` communicates solely with API Gateway (zero Next.js API backend logic).
- `frontend-web/next.config.mjs` configures static/image compatibility for Amplify.

## Common Mistakes
- Putting database calls or secrets in `src/app/api/` (violates serverless Lambda-only rule).
- Marking every page `'use client'`, bloating JS bundles and hurting Lighthouse score.
- Trusting client-side route guards without backend RBAC enforcement.

## 5 Viva Q&A
1. **Why no backend logic in Next.js API routes?** The assignment requires all APIs to run on AWS Lambda behind API Gateway, keeping the frontend purely presentational.
2. **How do we achieve Lighthouse > 85?** Server-rendered shell pages, minimal dependencies, Tailwind CSS purging, and route-level code splitting.
3. **Where are environment variables stored for Next.js?** In AWS Amplify Console (`NEXT_PUBLIC_*` variables only; never secrets).
4. **Why are `NEXT_PUBLIC_*` variables safe?** They only hold public identifiers like API Gateway URL, WebSocket URL, Cognito Client ID, and Razorpay public Key ID.
5. **How does the web app handle role-based routing?** Decodes Cognito groups from the ID token for UI navigation while relying on Lambda RBAC for actual security.
