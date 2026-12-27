# Deployment Guide — Krikbuzz Live

## Recommended Stack
- **Database**: Neon or Supabase PostgreSQL
- **Redis (optional, recommended for multi-instance WS)**: Upstash Redis
- **Backend**: Render Web Service (supports persistent WebSockets + background simulator)
- **Frontend**: Vercel (includes `frontend/vercel.json` SPA rewrites)

## 1. Database Setup
1. Provision a PostgreSQL database on Neon or Supabase.
2. Copy the connection string (`DATABASE_URL`).
3. Run migrations & seed:
   ```bash
   cd backend
   DATABASE_URL="<prod-url>" npx prisma migrate deploy
   DATABASE_URL="<prod-url>" SEED_ADMIN_EMAIL="admin@yourdomain.com" SEED_ADMIN_PASSWORD="<strong-secret>" npm run prisma:seed
   ```

## 2. Backend Deployment (Render)
- Root Directory: `backend`
- Build Command: `npm ci && npx prisma generate`
- Start Command: `npx prisma migrate deploy && node src/server.js`
- Health Check Path: `/api/health`
- Required Environment Variables:
  - `NODE_ENV=production`
  - `PORT=4000` (or Render default)
  - `DATABASE_URL=<postgres-url>`
  - `JWT_SECRET=<64-char-random-secret>`
  - `COOKIE_SECURE=true`
  - `FRONTEND_URL=https://<your-vercel-app>.vercel.app`
  - `CORS_ORIGINS=https://<your-vercel-app>.vercel.app`
  - `SIMULATOR_ENABLED=true`
  - `SIMULATOR_INTERVAL_MS=3000`
  - `GEMINI_API_KEY=<optional-gemini-key>`
  - `REDIS_URL=<optional-upstash-rediss-url>`

## 3. Frontend Deployment (Vercel)
- Root Directory: `frontend`
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment Variables:
  - `VITE_API_URL=https://<your-render-service>.onrender.com`
  - `VITE_WS_URL=https://<your-render-service>.onrender.com`

## 4. Docker Compose (All-in-One Local)
```bash
cp .env.example .env
docker compose up --build
```
- Frontend: http://localhost:5173
- Backend: http://localhost:4000
- PostgreSQL: localhost:5433
- Redis: localhost:6379
