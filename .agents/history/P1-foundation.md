# Feature History: P1 — Foundation (Backend, Web, Mobile)

- **Objective**: Set up testable Node.js 20 Lambda foundation (`Jest`, `ESLint`, `Zod`, standardized responses, redacted logging, XSS sanitization), Next.js App Router web shell, and React Native Expo mobile shell.
- **Files**: `backend/*`, `frontend-web/*`, `frontend-mobile/*`, `docs/learning/{serverless-lambda,testing-and-mocking,nextjs-app-router,expo-android-apk}.md`
- **Tests**: Backend foundation unit tests (14 passed, 98.47% statements) + Next.js production build.
- **Viva Q&A**:
  1. *Why standardize `{ ok, data, meta }` / `{ ok, error: { code, message } }` across all Lambdas?* Simplifies error handling on both Next.js and Expo offline sync queue.
  2. *How does `logger.js` prevent secret leakage?* Recursively redacts keys like `password`, `otp`, `token`, `authorization`, `secret`, `razorpay_signature`.
  3. *Why keep Next.js free of `src/app/api/` backend logic?* Assignment requires 100% of backend APIs to run on AWS Lambda.
