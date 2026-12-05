# DynamoDB Single-Table Design

## What It Is
Storing all related entities (`User`, `Doctor`, `Appointment`, `Report`, `Prescription`, `Payment`, `AuditLog`, etc.) in a single DynamoDB table (`CareLinkTable`) using overloaded partition/sort keys (`PK`/`SK`) and Global Secondary Indexes (`GSI1`, `GSI2`, `GSI3`).

## Why We Chose It
- Assignment forbids MySQL/MongoDB and mandates DynamoDB single-table without `Scan`.
- Supports atomic `TransactWriteItems` across an `Appointment` and a `SlotLock` item to guarantee zero double-booking under concurrent requests.

## How We Implemented It Here
- Full access pattern table in `.agents/architecture.md`.
- `GSI1`: Patient-scoped queries & entity lookups (`PATIENT#<id>#APPTS`, `ENTITY#DOCTOR`, `EMAIL#<email>`).
- `GSI2`: Doctor-scoped queries, specialty filter, Razorpay order lookup (`DOCTOR#<id>#APPTS`, `SPECIALTY#<spec>`, `RZP_ORDER#<id>`).
- `GSI3`: Admin date-range & status chart queries (`ENTITY#APPT`, `ENTITY#PAYMENT`).
- `ttl`: Automatic expiry for `WsConnection`, `RateLimit`, and `Idempotency` items.

## Common Mistakes
- Using `ScanCommand` for listing or admin charts (slow, expensive, fails assignment rules).
- Ignoring `LastEvaluatedKey` pagination or returning raw DynamoDB keys without base64 cursor encoding.
- Forgetting that `FilterExpression` runs *after* `Limit` is evaluated.

## 5 Viva Q&A
1. **How do you prevent two patients from booking the same doctor slot at the exact same millisecond?** `TransactWriteItems` inserts both `APPT#<id>` and `SLOT#<doctorId>#<utcIso>` with `ConditionExpression: attribute_not_exists(PK)`; DynamoDB aborts the second transaction with `TransactionCanceledException`.
2. **How does cursor pagination work?** DynamoDB returns `LastEvaluatedKey`; we base64-encode it as `nextCursor` and pass it back as `ExclusiveStartKey` on the next request.
3. **How do admin charts work without `Scan`?** `GSI3` indexes all appointments under `GSI3PK = ENTITY#APPT` and `GSI3SK = <YYYY-MM-DD>#<id>`, letting us `Query` exact date ranges.
4. **Why use `PAY_PER_REQUEST` billing?** Zero idle cost and automatic scaling without manual RCU/WCU provisioning.
5. **What is `ttl` used for?** Automatically deletes expired WebSocket connections, rate-limit counters, and webhook idempotency keys at zero write cost.
