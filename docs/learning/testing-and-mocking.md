# Testing, TDD & AWS SDK Mocking

## What It Is
Automated unit testing of Lambda handlers, services, and repositories using **Jest** and **`aws-sdk-client-mock`** without calling live AWS during unit tests.

## Why We Chose It
- Unit tests run in milliseconds offline with deterministic results.
- `aws-sdk-client-mock` intercepts AWS SDK v3 `.send(Command)` calls cleanly (`mockClient(DynamoDBDocumentClient)`).
- Ensures >= 70% (target >= 80%) coverage across negative, RBAC, and validation paths.

## How We Implemented It Here
- `backend/jest.config.js` enforces 70% global coverage thresholds across branches, functions, lines, and statements.
- Tests live in `backend/tests/unit/` (e.g., `response.test.js`, `foundation.test.js`).

## Common Mistakes
- Faking coverage by ignoring files or writing assertion-free smoke tests.
- Running unit tests against production AWS tables.
- Only testing happy paths and skipping 400/401/403/409 error cases.

## 5 Viva Q&A
1. **Why mock AWS SDK instead of hitting DynamoDB in unit tests?** Unit tests verify our business logic, validation, and key construction in isolation without network latency or AWS charges.
2. **How do we verify DynamoDB commands in mocks?** `ddbMock.commandCalls(TransactWriteCommand)` lets us assert exact `PK`, `SK`, and `ConditionExpression` sent by our repository.
3. **What is TDD in our workflow?** We write tests for access patterns, state transitions, and RBAC rules alongside or before handlers, then implement until green.
4. **What does 80% branch coverage mean?** At least 80% of `if/else`, `switch`, and ternary branches in `src/` were exercised during tests.
5. **Do mocks replace integration tests?** No — we also test against the deployed AWS dev/prod stack and via Postman.
