# Razorpay Signatures, Webhooks & Idempotency

## What It Is
Integrating Razorpay TEST mode securely on AWS Lambda: server-side order creation, HMAC-SHA256 payment verification, idempotent webhook processing, and admin refunds.

## Why We Chose It
- Evaluators test **all three** payment flows: success, failure, and refund.
- Never trusting frontend checkout callbacks prevents attackers from forging "payment succeeded" requests.

## How We Implemented It Here
- `backend/src/services/paymentService.js`:
  - `createOrder`: calculates `amountPaise` server-side from doctor's `consultationFeeInr`.
  - `verifyPayment`: verifies `HMAC-SHA256(orderId + "|" + paymentId, keySecret)` using `crypto.timingSafeEqual`.
  - `recordPaymentFailure`: stores `FAILED` status & failure reason for UI/demo auditability.
  - `handleWebhook`: verifies `x-razorpay-signature` and claims `IDEMPOTENCY#RZP#<eventId>` conditionally in DynamoDB so duplicate retries are safely ignored.
  - `refundPayment`: admin-only Razorpay refund API call + `Refund` entity + `AuditLog`.

## Common Mistakes
- Accepting `amount` from the client browser (`createOrder` must look up the doctor's fee on the server).
- Using `===` instead of `crypto.timingSafeEqual` for HMAC comparison.
- Re-processing the same Razorpay webhook multiple times without an idempotency key.

## 5 Viva Q&A
1. **Why can't we mark a payment `PAID` immediately when Razorpay Checkout closes?** A user can fake a client-side callback; Lambda must verify the HMAC-SHA256 signature using `RAZORPAY_KEY_SECRET` (which never leaves the backend).
2. **What is `crypto.timingSafeEqual`?** Constant-time buffer comparison that prevents timing side-channel attacks on HMAC signatures.
3. **How do we handle duplicate Razorpay webhooks?** Conditional write (`attribute_not_exists(PK)`) on `IDEMPOTENCY#RZP#<eventId>` with a 7-day TTL.
4. **Who can trigger a refund?** Only an authenticated `admin` via `requireRole(['admin'])`, recorded in both `Refund` and `AuditLog`.
5. **How are failed payments handled?** Recorded with `status: FAILED` and `failureReason` via `/payments/failure` or `payment.failed` webhook so the patient can retry.
