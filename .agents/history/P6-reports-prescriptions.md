# Feature History: P6 — Private S3 Reports & Prescriptions

- **Objective**: Implement private S3 pre-signed PUT/GET workflow with `HeadObject` size/MIME confirmation, patient/doctor authorization (admin metadata-only), and doctor draft/publish prescriptions.
- **Files**:
  - `backend/src/validators/reportValidator.js`
  - `backend/src/repositories/reportRepository.js`
  - `backend/src/services/{reportService,prescriptionService}.js`
  - `backend/src/handlers/{reports,prescriptions}.js`
  - `backend/tests/unit/reports-prescriptions.test.js`
  - `docs/learning/s3-presigned-urls.md`
- **Viva Q&A**:
  1. *Why do we use two steps (`upload-url` + `confirm`)?* Clients upload directly to private S3, then `confirm` calls `HeadObject` to prove file existence, <= 5 MB size, and PDF/JPG/PNG MIME type.
  2. *Why are published prescriptions immutable?* Medical prescriptions should not be silently altered after being shared with the patient.
  3. *Can an admin download patient medical reports?* No — `getDownloadUrl` returns `metadataOnly: true` for admins.
