# CareLink Mobile Frontend — Instructions

Follow root instructions at `../.agents/instructions.md`.

## Stack & Conventions
- **Framework**: React Native (Expo) targeting a single production Android APK.
- **Structure**:
  - `src/navigation/`: Auth stack + Role-based bottom tabs / stacks.
  - `src/screens/`: Screen components grouped by role (`auth/`, `patient/`, `doctor/`).
  - `src/features/`: Feature-specific UI & logic.
  - `src/services/`: REST API client + Cognito auth client + WebSocket listener.
  - `src/offline/`: `expo-sqlite` cache, `NetInfo` connectivity monitor, `syncQueue.js` with idempotency keys & exponential backoff.
  - `src/store/`: Lightweight state management.
- **Offline Rules**:
  - Store JWT tokens ONLY in `expo-secure-store`.
  - Cache doctors, appointments, and prescription summaries in SQLite.
  - NEVER store medical report files offline.
  - Allowed offline writes: create appointment request (`PENDING_SYNC`) and edit profile notes.
  - Online-only: login, Razorpay payment, report upload/download.
