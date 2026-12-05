# Real-Time Updates via API Gateway WebSocket

## What It Is
Bidirectional WebSocket API (`wss://`) managed by AWS API Gateway v2 (`CareLinkWebSocketApi`) with `$connect`, `$disconnect`, and `$default` Lambda routes backed by DynamoDB connection tracking.

## Why We Chose It
- Evaluators check real-time appointment status updates **without page refresh**.
- Serverless WebSockets require zero persistent Node.js servers or EC2 instances.

## How We Implemented It Here
- `backend/src/handlers/websocket.js`:
  - `$connect`: verifies Cognito JWT from `?token=...`, stores `WS#<userId>` / `CONN#<connectionId>` with a 2-hour `ttl`.
  - `$disconnect`: removes the connection via `GSI1` (`CONN#<connectionId>`).
- `backend/src/services/notificationService.js`: `pushRealtimeEvent` sends a minimal non-sensitive event (`{ type: "APPOINTMENT_UPDATED", appointmentId, status }`) via `ApiGatewayManagementApiClient`, cleaning up stale `410 Gone` connections automatically.

## Common Mistakes
- Pushing sensitive patient health details or JWTs over WebSocket payloads instead of sending an event ID and letting the client refetch over authenticated HTTPS.
- Leaving dead `connectionId` rows forever (mitigated via DynamoDB `ttl` + `410 GoneException` cleanup).

## 5 Viva Q&A
1. **How is the WebSocket connection authenticated?** `$connect` extracts the Cognito JWT from the `?token=` query string and verifies it via `aws-jwt-verify` before accepting the socket.
2. **Why don't we send full prescription or report data over the WebSocket?** Sending minimal non-sensitive notifications (`appointmentId`, `status`) avoids leaking PHI on WebSocket frames and forces clients to refetch over authorized REST endpoints.
3. **What happens if a user opens 2 browser tabs?** Both `connectionId` items sit under `PK = WS#<userId>`; `pushRealtimeEvent` fans out to every active tab.
4. **How are closed/crashed tabs cleaned up?** `$disconnect` removes the item, stale `410 GoneException` deletes it on push, and DynamoDB `ttl` expires orphaned connections after 2 hours.
5. **What SDK client pushes messages back to browsers?** `@aws-sdk/client-apigatewaymanagementapi` (`PostToConnectionCommand`) pointing at `https://<api-id>.execute-api.<region>.amazonaws.com/<stage>`.
