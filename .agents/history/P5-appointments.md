# Feature History: P5 — Appointments State Machine & Double-Booking Lock

- **Objective**: Implement appointment booking with atomic DynamoDB slot lock (`TransactWriteCommand`), offline idempotency deduplication, strict state machine transitions, and scoped listing across patient/doctor/admin.
- **Files**:
  - `backend/src/models/appointmentStates.js`
  - `backend/src/validators/appointmentValidator.js`
  - `backend/src/repositories/appointmentRepository.js`
  - `backend/src/services/appointmentService.js`
  - `backend/src/handlers/appointments.js`
  - `backend/tests/unit/appointments.test.js`
- **Tests**: Tested atomic booking, double-booking conflict (`409`), idempotent retry, lock release/swap on cancel/reschedule, RBAC transitions, and GSI routing.
- **Viva Q&A**:
  1. *How do you prevent double-booking without SQL locks?* A single `TransactWriteItems` writes both `APPT#<id>` and `SLOT#<doctorId>#<utcIso>` with `attribute_not_exists(PK)`; concurrent requests hit `TransactionCanceledException` -> `409 Conflict`.
  2. *What happens to the slot lock if an appointment is cancelled or rejected?* `transitionAppointmentStatus` deletes `SLOT#<doctorId>#<utcIso>` inside the same `TransactWriteItems` so another patient can book it.
  3. *Why store timestamps in UTC ISO-8601?* Avoids server timezone ambiguity and enables lexicographical sorting in DynamoDB `GSI1SK`/`GSI2SK`; clients render in local time.
