# CareLink — Continuity Handoff

- **Current Phase**: P12 — Live Deployment (SAM deployed & seeded; Amplify Web + Expo APK next)
- **Last Completed**: Deployed `carelink-prod` in `ap-south-1`, seeded 1,400 records into `CareLinkTable-prod`, verified `/health`
- **Latest Commit**: `321ad37`
- **Last Successful Push**: `321ad37` (`origin/main` up to date)
- **Branch**: `main`
- **Deployed Stack Outputs (`ap-south-1`)**:
  - `RestApiUrl`: `https://cqi55zu0i4.execute-api.ap-south-1.amazonaws.com/prod`
  - `WebSocketUrl`: `wss://45bjcmx20d.execute-api.ap-south-1.amazonaws.com/prod`
  - `DynamoDBTableName`: `CareLinkTable-prod`
  - `ReportsBucketName`: `carelink-reports-prod-339712739604-ap-south-1`
  - `CognitoUserPoolId`: `ap-south-1_Ha9uARv1T`
  - `CognitoClientId`: `5sii8a3vpbub66ufiq278b2num`
- **EXACT Next Task**:
  1. Connect GitHub repo to **AWS Amplify Hosting** (`frontend-web` root) with the env vars above.
  2. Build Android APK via **Expo EAS** (`eas build -p android --profile preview`) pointing to `RestApiUrl` and `WebSocketUrl`.
  3. Update `AllowedOrigin` in SAM once Amplify URL is known.
