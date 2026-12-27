# KRIKBUZZ LIVE

**Every Ball. Every Fan. Every Moment. Powered by AI.**

Krikbuzz Live is a production-quality, full-stack real-time cricket match centre featuring persistent PostgreSQL storage, JWT + HttpOnly cookie authentication, ordered Socket.IO streaming with zero-gap reconnection replay, an always-live demo cricket simulator (`id: "demo"`), over predictions & leaderboards, AI-moderated fan chat, async AI commentary, and a database-grounded Ask the Match AI assistant.

## Features

- **Always-Live Demo Match (`demo`)** — Background simulator generates realistic deliveries every 3 seconds with wides, no-balls, byes, leg-byes, boundaries, sixes, wickets, strike rotation, maidens, innings transitions, and monotonic demo restarts.
- **Ordered WebSocket Streaming (`/ws`)** — Single per-match publisher buffers live events during PostgreSQL replay so reconnecting fans never miss or duplicate a ball. Optional Redis Pub/Sub adapter included.
- **Smart Over Predictions & Leaderboard** — Predict `0-5`, `6-10`, or `11+` runs before the over begins. Exact: `10 pts`, Adjacent: `3 pts`, Miss: `0 pts`. Locked and settled transactionally on the backend.
- **AI-Moderated Fan Chat** — Real-time match chat with PostgreSQL-backed rate limiting (5 messages / 10 seconds per user) and structured moderation rejecting abusive content with HTTP `422`.
- **Async AI Commentary (Gemini + Fallback)** — Non-blocking ball commentary stored after broadcast so live scores are never delayed.
- **Ask the Match AI (Zero Fabrication)** — Queries verified PostgreSQL statistics first and explicitly refuses unsupported topics (e.g., weather, toss, tickets).
- **Admin Console** — Server-enforced RBAC to inspect users/chat, trigger test deliveries, start/stop simulator, reset cycle, and update match status.
- **Bonus Features Included**:
  - **PWA & Offline Scorecard** (`manifest.json`, `sw.js`, cached latest scorecard)
  - **Browser Wicket Notifications** (opt-in Notification API)
  - **AI Innings Summary** (3 verified highlights when an innings concludes)
  - **Voice Ask the Match** (Web Speech recognition & speech synthesis)

## Architecture

```mermaid
flowchart LR
  FE["React + Vite + Tailwind (Vercel)"] -->|REST /api/*| BE["Express + Prisma (Render)"]
  FE <-->|Socket.IO /ws| BE
  SIM["Demo Simulator (Lease-locked)"] --> ENG["Transactional Cricket Engine"]
  ENG --> PG[("PostgreSQL")]
  ENG --> PUB["Ordered MatchPublisher"] --> FE
  PUB -.->|Optional| REDIS[("Redis Pub/Sub")]
  ENG -.->|Async| AI["Google Gemini AI + Fallbacks"]
  AI --> PG
```

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Axios, Socket.IO Client, Recharts, Lucide React, React Hot Toast
- **Backend**: Node.js, Express, Socket.IO, Prisma ORM, JWT, bcryptjs, Zod, Helmet, express-rate-limit
- **Database**: PostgreSQL (+ optional Redis for multi-instance Socket.IO)
- **AI**: Google Gemini API (`@google/generative-ai`) with deterministic safe fallbacks

## Quick Start (Local)

### Option A: Docker Compose (Recommended)
```bash
cp .env.example .env
docker compose up --build -d
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npm run prisma:seed
```

### Option B: Local Node.js + PostgreSQL
1. **Start PostgreSQL** (or only the DB container via `docker compose up -d postgres redis`).
2. **Configure env files**:
   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
   Set `DATABASE_URL`, `JWT_SECRET`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and optional `GEMINI_API_KEY` in `backend/.env`.
3. **Install, migrate & seed backend**:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma migrate dev --name init
   npm run prisma:seed
   npm run dev
   ```
4. **Install & start frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

- Local Frontend: `http://localhost:5173`
- Local Backend: `http://localhost:4000`
- WebSocket Path: `ws://localhost:4000/ws`
- Health Check: `http://localhost:4000/api/health`

## Testing

```bash
cd backend
npm test          # Vitest unit, API contract & ordered WS handoff tests
npm run test:load # 50 concurrent WebSocket client load test (requires running backend + DB)
```

## Documentation

- [System Architecture & Scalability](./docs/architecture.md)
- [Database Schema & Transactions](./docs/database.md)
- [REST API & WebSocket Reference](./docs/api.md)
- [Deployment Guide (Vercel + Render + Neon/Supabase)](./docs/deployment.md)

## Security Notes

- Never commit `.env` files.
- `SEED_ADMIN_PASSWORD` has no hardcoded default in `seed.js`; set it via environment variables.
- Gemini API keys are strictly server-side; safe deterministic fallbacks activate when `GEMINI_API_KEY` is unset.
