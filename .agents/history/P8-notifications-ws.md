# Feature History: P8 — Notifications (In-App, SES & WebSocket)

- **Objective**: Implement in-app notifications in DynamoDB, Amazon SES email notifications, and API Gateway WebSocket `$connect`/`$disconnect`/`$default` + live status push notifications.
- **Files**:
  - `backend/src/repositories/notificationRepository.js`
  - `backend/src/services/notificationService.js`
  - `backend/src/handlers/{notifications,websocket}.js`
  - `backend/src/services/appointmentService.js` (hooked booking & status change notifications)
  - `backend/tests/unit/notifications-ws.test.js`
  - `docs/learning/websocket-realtime.md`
- **Viva Q&A**:
  1. *What happens if SES sandbox rejects an unverified recipient?* `sendEmailNotification` logs a sanitized warning and does not fail the appointment transaction.
  2. *How are stale WebSocket connections removed?* `$disconnect` cleans up via `GSI1`, `410 GoneException` deletes immediately on push, and `ttl` auto-expires after 2h.
  3. *Why keep WebSocket payloads minimal?* Avoids sending PHI over sockets; clients refetch over authenticated HTTPS.
