# Feature History: P7 — Razorpay TEST Payments, Webhooks & Refunds

- **Objective**: Implement Razorpay order creation (server-calculated amount), HMAC-SHA256 verification (`timingSafeEqual`), failure tracking, idempotent webhook processing, and admin refunds.
- **Files**:
  - `backend/src/validators/paymentValidator.js`
  - `backend/src/repositories/paymentRepository.js`
  - `backend/src/services/paymentService.js`
  - `backend/src/handlers/payments.js`
  - `backend/tests/unit/payments.test.js`
  - `docs/learning/razorpay-payments.md`
- **Viva Q&A**:
  1. *Why compute `amountPaise` in Lambda instead of reading it from the client?* Prevents price-tampering attacks where a client sends `amount: 1`.
  2. *How are duplicate Razorpay webhooks handled?* Conditional write on `IDEMPOTENCY#RZP#<eventId>` (`attribute_not_exists(PK)`).
  3. *What happens when a Razorpay payment fails?* Recorded via `/payments/failure` or `payment.failed` webhook with `status: FAILED` and `failureReason`.
