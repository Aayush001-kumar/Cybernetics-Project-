# Offline-First Sync on React Native (Expo)

## What It Is
Caching non-sensitive read data (`doctors`, `appointments`, `prescriptions`, `profile`) in local `expo-sqlite` storage, persisting JWT tokens separately in `expo-secure-store`, detecting connectivity via `NetInfo`, and queuing offline writes (`CREATE_APPOINTMENT`, `UPDATE_PROFILE`) with UUID idempotency keys.

## Why We Chose It
- Evaluators test offline mode in the Android APK: viewing old data + adding new data offline + auto-sync when connectivity returns.
- Medical report files are NEVER stored offline to protect patient privacy.

## How We Implemented It Here
- `frontend-mobile/src/offline/secureTokens.js`: Stores Cognito JWTs in `expo-secure-store` (Android Keystore).
- `frontend-mobile/src/offline/storage.js`: SQLite KV cache that explicitly blocks storing medical files.
- `frontend-mobile/src/offline/syncQueue.js`: Queues offline mutations as `PENDING_SYNC`, flushes sequentially on `NetInfo` reconnect with exponential backoff, and passes `idempotencyKey` to `POST /appointments` so retries never double-book.

## Common Mistakes
- Caching tokens in plain `AsyncStorage` instead of `expo-secure-store`.
- Retrying `409 Conflict` offline mutations forever instead of applying server-wins conflict resolution.
- Allowing offline login or offline payment without internet.

## 5 Viva Q&A
1. **What happens if the phone goes offline and the user books an appointment?** The request is saved in the SQLite `pending_sync_queue` with a UUID `idempotencyKey` and shown in the UI with a `"Pending sync"` badge.
2. **How does the backend prevent duplicate appointments if a sync retry is sent twice?** `bookAppointmentAtomic` writes `IDEMPOTENCY#<key>` inside the same DynamoDB `TransactWriteItems` and returns the existing appointment if already processed.
3. **What if the slot was booked by someone else while the mobile user was offline?** On reconnect, the server returns `409 Conflict`; `flushSyncQueue` applies **server-wins**, drops the conflicted item, and surfaces the conflict message to the user.
4. **Which actions are strictly online-only?** Login (Email OTP), Razorpay payments, and medical report upload/download.
5. **Where are JWTs stored on Android?** Encrypted inside `expo-secure-store`.
