# Feature History: P4 — Doctors Directory, Availability & Seed Script

- **Objective**: Implement Scan-free Doctor search/filter/cursor-pagination (`GSI1` all, `GSI2` specialty), weekly/date availability, RBAC-protected doctor profile/availability mutations, and a deterministic 1,400-record seed script (`scripts/seed.js`).
- **Files**:
  - `backend/src/validators/doctorValidator.js`
  - `backend/src/repositories/doctorRepository.js`
  - `backend/src/services/doctorService.js`
  - `backend/src/handlers/doctors.js`
  - `backend/tests/unit/doctors.test.js`
  - `scripts/seed.js`
- **Tests**: 36/36 tests passed (5 suites), 92.19% statements, 80.4% branches; `node scripts/seed.js --dry-run` verified 1,400 items.
- **Viva Q&A**:
  1. *How does doctor listing avoid DynamoDB `Scan`?* Uses `QueryCommand` on `GSI1` (`ENTITY#DOCTOR`) for general queries or `GSI2` (`SPECIALTY#<spec>`) for specialty filters.
  2. *Why loop `QueryCommand` up to 10 pages when a search term `q` is passed?* DynamoDB evaluates `Limit` before `FilterExpression`, so looping ensures we return a full page of matches when sparse filters narrow a page.
  3. *What records does `scripts/seed.js` generate?* 50 doctors, 300 availability rows, 250 patients + 250 profiles, 300 appointments, 100 prescriptions, 100 payments, and 50 audit logs = 1,400 items via `BatchWriteCommand`.
