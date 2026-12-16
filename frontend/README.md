# AgencyHub Frontend

React + Vite + TypeScript + Tailwind CSS SaaS frontend for **AgencyHub**, connected to the Django REST Framework API (`/api/v1/`).

---

## Tech Stack

- **Framework:** React 19 + Vite + TypeScript
- **Styling:** Tailwind CSS v4 + React Bits-inspired minimal UI primitives (`SpotlightCard`, `CountUp`, `FadeContent`)
- **Routing:** React Router v7
- **Server State & HTTP:** TanStack Query v5 + Axios (centralized request/response interceptors)
- **Forms & Validation:** React Hook Form + Zod
- **Charts & Icons:** Recharts + Lucide React
- **Notifications:** Sonner
- **Testing:** Vitest + React Testing Library

---

## Local Setup

### 1. Install Dependencies

```bash
cd frontend
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

Default API URL:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

### 3. Start Development Server

```bash
npm run dev
```

Runs on `http://localhost:5173`. Ensure the Django backend is running on `http://localhost:8000` with `CORS_ALLOWED_ORIGINS` allowing `http://localhost:5173`.

---

## Build, Lint & Test Commands

```bash
# Run unit & integration tests (Vitest + React Testing Library)
npm test

# Lint TypeScript/React code
npm run lint

# Type-check & build production bundle into dist/
npm run build
```

---

## API Integration & Authentication Architecture

- **Centralized Axios Client (`src/api/client.ts`):**
  - Attaches `Authorization: Bearer <access>` on outgoing requests.
  - Handles `401 Unauthorized` responses via a single-flight `refreshPromise` mutex calling `POST /api/v1/auth/refresh/` with `_retry` guard to prevent infinite refresh loops.
  - Clears session state and redirects to `/login` if refresh fails.
- **Token Storage Tradeoffs (`src/utils/tokenStorage.ts`):**
  - Because the Phase 2 Django SimpleJWT backend returns tokens in JSON response bodies (rather than `HttpOnly` cookies), the **access token is kept exclusively in JavaScript memory** (never `localStorage`) and the **refresh token is kept in tab-scoped `sessionStorage`** so page reloads can silently rotate tokens while minimizing persistence compared to `localStorage`.
  - **Recommended Future Hardening:** Move refresh tokens to `HttpOnly; Secure; SameSite=Lax` cookies on the Django backend in production.
- **DRF Pagination & Errors:**
  - List hooks handle `{ count, next, previous, results }` envelopes cleanly.
  - `getApiErrorMessage()` parses the backend's `{ error: { code, message, details } }` envelope.

---

## Known Backend Dependencies & Limitations

1. **Dashboard Website Status Breakdown:** `/api/v1/dashboard/` currently returns `websites_by_cms` in `charts` rather than `websites_by_status`. The Dashboard page computes the Website Status Distribution chart from `GET /api/v1/websites/?page_size=100`; adding `websites_by_status` directly to `DashboardView` in Django would remove that extra call for large datasets (>100 sites).
2. **Manager Staff Assignee Picker:** `GET /api/v1/auth/users/` is restricted to `ADMIN` on the backend (`IsAdminRole`). When logged in as `ADMIN`, the ticket assignment dropdown loads active staff; when logged in as `MANAGER`, the UI falls back to entering a staff user UUID (or filling their own user ID). Adding a read-only `/api/v1/auth/staff/` summary endpoint for `MANAGER` users is recommended in a future backend update.
3. **Metadata-Only Views:** Infrastructure (`/infrastructure`) and Backups (`/backups`) display tracked database metadata only—no live EC2 start/stop or S3 upload/restore actions are exposed yet.
