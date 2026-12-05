# CareLink Web Frontend — Instructions

Follow root instructions at `../.agents/instructions.md`.

## Stack & Conventions
- **Framework**: Next.js App Router (`src/app/`) with Tailwind CSS.
- **No Backend Logic**: NEVER put database calls, secrets, or business logic in `src/app/api/`. Talk only to API Gateway REST & WebSocket endpoints.
- **Structure**:
  - `src/app/`: Route pages (`(auth)/`, `patient/`, `doctor/`, `admin/`), layouts, loading states.
  - `src/components/`: Reusable UI primitives (Navbar, Modal, StatusBadge, Pagination).
  - `src/features/`: Feature modules (`auth`, `doctors`, `appointments`, `reports`, `prescriptions`, `payments`, `notifications`, `admin`).
  - `src/services/`: Typed API client wrappers (`apiClient.js`, endpoint modules).
  - `src/hooks/`: Custom hooks (`useAuth`, `useWebSocket`).
  - `src/lib/`: Client utilities (date TZ formatting, input validation, constants).
- **Performance & Security**: Keep client JS minimal for Lighthouse > 85, use `next/image` where applicable, escape all rendered user text, enforce role-aware route guards (in addition to backend RBAC).
