# CareLink — Viva Cheatsheet ("If They Change 1 Rule, Which File Do I Edit?")

> Updated continuously as features are implemented.

| Rule / Configuration | Where to Edit | Notes |
|---|---|---|
| Allowed report MIME types (`PDF/JPG/PNG`) | `backend/src/config/constants.js` (to be created in P1) | Shared by upload-url validator & confirm HEAD check |
| Max report upload size (`5 MB = 5242880 bytes`) | `backend/src/config/constants.js` & `infra/sam_template_prod.json` | Checked in pre-signed PUT & `HeadObject` confirm |
| Appointment state transitions (`PENDING -> ...`) | `backend/src/models/appointmentStates.js` (P5) | Pure transition map validated server-side |
| Role names (`patient`, `doctor`, `admin`) | `backend/src/config/constants.js` & `infra/sam_template_prod.json` | Matched to Cognito User Pool Groups |
| Rate limit thresholds (requests/window) | `backend/src/middleware/rateLimit.js` & `infra/sam_template_prod.json` | API GW stage throttling + DynamoDB TTL counters |
| CORS allowed origins | `infra/sam_template_prod.json` & `backend/src/utils/response.js` | Restricted to Amplify web domain + dev origin |
| DynamoDB table & GSI names | `infra/sam_template_prod.json` & `backend/src/config/env.js` | Passed as `TABLE_NAME` env var |
| Razorpay currency / test keys | `backend/src/config/env.js` & SSM/SAM params | Never hardcoded; test mode keys only |
