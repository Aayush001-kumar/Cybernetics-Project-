# React Native (Expo) & Single Android APK

## What It Is
Expo is a framework and build toolchain around React Native that lets us build a native Android `.apk` from JavaScript/React components using `expo-secure-store`, `expo-sqlite`, and `@react-native-community/netinfo`.

## Why We Chose It
- Produces a single installable Android `.apk` (via EAS Build or `expo prebuild` + Gradle) using the exact same Cognito + REST/WebSocket APIs as web.
- Built-in first-class modules for secure token storage and offline SQLite persistence.

## How We Implemented It Here
- `frontend-mobile/app.json` defines `com.carelink.app` and required Android permissions (`INTERNET`, `ACCESS_NETWORK_STATE`).
- `frontend-mobile/src/services/apiClient.js` calls the deployed API Gateway URL (never `localhost` in APK builds).

## Common Mistakes
- Leaving `http://localhost:3001` in `.env` when building the APK (`localhost` inside Android refers to the phone itself!).
- Storing JWTs in plain `AsyncStorage` instead of `expo-secure-store`.
- Caching sensitive medical report files on local device storage.

## 5 Viva Q&A
1. **Why does `localhost` fail on an Android phone/emulator?** On Android, `localhost` points to the device loopback, not the developer laptop or cloud API; an APK must point to the deployed HTTPS API Gateway URL.
2. **Where are Cognito JWT tokens stored on mobile?** In `expo-secure-store`, which uses Android Keystore encryption.
3. **Why is offline medical file caching prohibited?** Medical reports are sensitive PII/PHI; storing unencrypted PDFs on device storage increases exposure risk if a phone is lost.
4. **How does the app know when to sync offline actions?** `NetInfo` listens for connectivity changes and flushes the SQLite pending queue with idempotency keys.
5. **What is EAS Build vs `expo prebuild`?** EAS Build compiles the APK in Expo's cloud; `expo prebuild` generates native `android/` Gradle files for local APK builds.
