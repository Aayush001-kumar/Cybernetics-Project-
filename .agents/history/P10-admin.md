# Feature History: P10 — Admin Analytics, RBAC & Audit Logs

- **Objective**: Implement admin-only user listing, Cognito+DynamoDB role assignment, audit logs viewer, appointment/payment oversight, and real-data daily + status-wise charts via `GSI3`.
- **Files**:
  - `backend/src/services/adminService.js`
  - `backend/src/handlers/admin.js`
  - `backend/tests/unit/admin.test.js`
- **Viva Q&A**:
  1. *How are daily appointment counts & status-wise counts computed without `Scan`?* `getAnalytics` queries `GSI3` (`GSI3PK = ENTITY#APPT`) across the requested date range (`BETWEEN :from AND :to`).
  2. *What prevents a non-admin from calling `/admin/analytics`?* `requireAuth` + `requireRole(['admin'])` checks `cognito:groups` and logs `RBAC_DENIED` on failure.
  3. *How does an admin promote a user to a doctor?* `assignUserRole` updates DynamoDB `User.role` and adds the user to Cognito group `doctor` via `AdminAddUserToGroupCommand`.
