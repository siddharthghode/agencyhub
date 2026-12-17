# CloudNotify Frontend

Minimal React 19 + Vite + TypeScript + Tailwind CSS Developer Console for **CloudNotify**, powered by React Bits UI components (`BlurText`, `ShinyText`, `SpotlightCard`, `CountUp`, `FadeContent`) and live WebSocket delivery updates.

---

## Tech Stack

- **Framework:** React 19 + Vite + TypeScript
- **Styling:** Tailwind CSS v4 + React Bits components
- **Routing:** React Router v7
- **Server State & Realtime:** TanStack Query v5 + Axios + native WebSocket hook (`useNotificationSocket`)
- **Forms & Validation:** React Hook Form + Zod
- **Charts, Icons & Toasts:** Recharts + Lucide React + Sonner
- **Testing:** Vitest + React Testing Library

---

## Local Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Default API URL in `.env.example`:

```env
VITE_API_BASE_URL=http://localhost:8000/api
```

---

## Build, Lint & Test Commands

```bash
npm test
npm run lint
npm run build
```

---

## Authentication & Live WebSockets

- **Two Console Modes (`src/features/auth/AuthContext.tsx`):**
  1. **Admin JWT:** Signs in via `POST /api/auth/login/` (access token in JS memory, refresh token in tab-scoped `sessionStorage`).
  2. **App API Key Mode:** Connects with an application `X-API-Key` (kept strictly in JS memory) for tenant-isolated metrics and delivery logs.
- **Live WebSocket Stream (`src/hooks/useNotificationSocket.ts`):**
  - Connects to `/ws/notifications/?token=...` or `?api_key=...`.
  - Automatically invalidates dashboard, delivery, and application queries and shows live `sonner` toasts on `SENT`, `FAILED`, and `SUPPRESSED` updates.
