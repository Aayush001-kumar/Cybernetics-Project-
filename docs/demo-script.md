# CareLink — 3-Minute Demo Script

1. **0:00–0:40 — Email OTP Login & RBAC**:
   - Open Web App (`/login`) -> enter Patient email -> show real 6-digit Email OTP received -> sign in to `/patient`.
   - Attempt to visit `/admin` or call `GET /admin/analytics` with Patient JWT -> show `403 Forbidden` + `RBAC_DENIED` in Audit Logs.
2. **0:40–1:25 — Doctor Search, Booking & Real-Time Update**:
   - Search doctors (`/doctors`), book a slot.
   - Open Doctor Portal (`/doctor`) in a second window -> click **Confirm** -> show Patient Portal updating to `CONFIRMED` **in real time without page refresh** via WebSocket.
3. **1:25–2:00 — Private S3 Report Upload (5 MB / PDF-JPG-PNG)**:
   - On `/patient`, try uploading a >5 MB or `.exe` file -> blocked.
   - Upload a valid PDF -> pre-signed PUT -> `confirm` -> download via short-lived pre-signed GET.
4. **2:00–2:35 — Razorpay TEST Failure + Success + Admin Refund**:
   - Trigger Razorpay TEST checkout -> simulate **Payment Failed** -> show `FAILED` status recorded.
   - Retry -> **Payment Success** -> show `PAID`.
   - Switch to Admin (`/admin`) -> show Daily + Status charts & issue **Refund**.
5. **2:35–3:00 — Mobile Offline Mode & Auto-Sync (Android APK)**:
   - Open CareLink APK -> turn **Airplane Mode ON** -> view cached doctors & appointments -> book an appointment -> show **"Pending sync"** badge -> turn **Internet ON** -> watch automatic sync flush!
