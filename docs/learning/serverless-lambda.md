# Serverless & AWS Lambda Cold Starts

## What It Is
AWS Lambda runs backend code on demand inside ephemeral micro-containers without managing servers (no EC2). API Gateway invokes a Lambda handler with an HTTP event and returns its JSON response.

## Why We Chose It
- Assignment mandates AWS Serverless (Lambda + API Gateway + DynamoDB) and forbids EC2.
- Pay-per-request pricing fits student/startup traffic with near-zero idle cost.

## How We Implemented It Here
- Handlers live in `backend/src/handlers/` (starting with `backend/src/handlers/health.js`).
- Heavy AWS SDK clients (`DynamoDBDocumentClient` in `backend/src/utils/dynamodb.js`) are instantiated **outside** the handler (module scope) so warm invocations reuse TCP connections.
- Bundled with `esbuild` via AWS SAM (`infra/sam_template_prod.json`) for small zip size and fast cold starts.

## Common Mistakes
- Creating `new DynamoDBClient()` inside every request handler (wastes time and sockets).
- Logging full request bodies/headers (exposes JWTs/OTPs); mitigated via `backend/src/utils/logger.js`.
- Putting Express/Multer monoliths inside Lambda instead of small focused handlers + S3 pre-signed URLs.

## 5 Viva Q&A
1. **What is a cold start?** The latency on the first request when AWS provisions an execution environment, downloads code, and runs module initialization before calling `handler`.
2. **How do we reduce cold starts in CareLink?** Node.js 20 runtime, minimal `esbuild` bundles, and reusing SDK clients in module scope.
3. **Why not run Next.js API routes as our backend?** Assignment requires all APIs on Lambda + API Gateway; Next.js is hosted purely as the frontend on AWS Amplify.
4. **How does API Gateway pass data to Lambda?** Using Lambda Proxy Integration (`event.headers`, `event.pathParameters`, `event.queryStringParameters`, `event.body`, `event.requestContext.authorizer`).
5. **What happens if a Lambda throws an unhandled error?** Our `withErrorHandler` middleware (`backend/src/middleware/errorHandler.js`) catches it, logs a redacted error, and returns a safe `500` JSON envelope without leaking stack traces.
