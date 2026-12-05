# CareLink — Doctor Appointment & Medical Report Management System

Serverless healthcare appointment, medical report, prescription, and payment platform built on AWS (`Lambda`, `API Gateway REST + WebSocket`, `DynamoDB Single-Table`, `Cognito Email OTP`, `S3 Pre-signed URLs`, `SES`, `SAM`), **Next.js App Router**, and **React Native (Expo)**.

> This README is a living document initialized in Phase P0 and completed with live public URLs, cost estimates, and run instructions in Phase P13.

## Repository Layout
- `backend/` — AWS Lambda handlers, services, repositories, Zod validators, Jest unit tests
- `frontend-web/` — Next.js App Router web app (AWS Amplify Hosting)
- `frontend-mobile/` — React Native (Expo) offline-capable Android app
- `infra/` — AWS SAM JSON template (`infra/sam_template_prod.json`)
- `postman/` — Postman API collection (`postman/doctor-system.postman_collection.json`)
- `scripts/` — Database seeding script (>= 1000 records)
- `tests/` — Integration, security, and e2e test suites
- `docs/learning/` — Viva & engineering learning notes
- `.agents/` — Multi-session continuity & architecture specs
