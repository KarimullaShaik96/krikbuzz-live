# Krikbuzz Live — System Architecture

## Overview

Krikbuzz Live separates authoritative match state, real-time ordered delivery, and asynchronous AI enrichment so live scores are never delayed or hallucinated.

```mermaid
flowchart LR
  subgraph Client["React + Vite Frontend (Vercel)"]
    UI["Live Match Centre / Predictions / Leaderboard / Chat / Ask AI"]
    WSClient["Socket.IO Client (/ws)"]
  end

  subgraph Backend["Node.js + Express Backend (Render)"]
    API["REST API (/api/*)"]
    Auth["JWT + Cookie + Role RBAC"]
    Sim["Demo Cricket Simulator (3s lease-locked)"]
    Engine["Transactional Cricket Engine"]
    Pub["MatchPublisher (Ordered Replay/Live Buffer)"]
    WS["Socket.IO Server (/ws)"]
    AI["AI Services (Gemini + Safe Fallbacks)"]
  end

  subgraph Data["Persistence & Scaling"]
    PG[("PostgreSQL + Prisma ORM")]
    Redis[("Redis Pub/Sub (Optional)")]
  end

  UI -->|HTTPS / JSON| API
  WSClient <-->|WebSocket| WS
  API --> Auth --> PG
  Sim --> Engine --> PG
  Engine -->|Commit First| Pub --> WS
  Pub -.->|Optional Multi-Instance| Redis
  Engine -.->|Async Non-Blocking| AI
  AI --> PG
```

## Key Correctness Guarantees

1. **Monotonic Sequence Numbers** — Every committed delivery receives a strictly increasing `seq` (`@@unique([matchId, seq])`). When the `demo` match loops into a new cycle, `cycleNumber` increments while `nextSeq` keeps rising forever.
2. **Zero-Gap / Zero-Duplicate Reconnection Replay** — On `/ws?matchId=<id>&since=<seq>`, `MatchPublisher.beginReplay()` buffers live events *before* PostgreSQL is queried. Historical balls are emitted ascending, buffered live events are drained & deduplicated against `lastSentSeq`, and the socket atomically joins the live room.
3. **Single-Leader Simulator Lease** — `SimulatorLease` table in PostgreSQL ensures only one backend replica ticks the `demo` match at a time.
4. **Non-Blocking AI Commentary** — Score updates commit and broadcast before Gemini commentary generation runs via `setImmediate`.
5. **Grounded Ask the Match AI** — Statistical questions run deterministic PostgreSQL queries first. Unsupported topics (weather, toss, tickets, personal info) are explicitly refused.
6. **DB-Backed Chat Rate Limiting** — Max 5 messages per 10 seconds per user enforced via indexed PostgreSQL count (`ChatMessage`).

## Scaling to 100,000 Concurrent Fans

- **Horizontal API / WS tier**: Run multiple stateless Node.js pods behind a sticky/WebSocket-aware L7 load balancer (ALB / Cloudflare / NGINX) with `@socket.io/redis-adapter` backed by Upstash/managed Redis.
- **Dedicated simulator worker**: Isolate the `demoSimulator` loop into a single worker process (still guarded by `SimulatorLease`).
- **Database connection pooling**: Place PgBouncer (or Neon/Supabase pooler) in front of PostgreSQL with read replicas for `/api/matches/:id`, `/balls?since=`, and `/leaderboard`.
- **Event fan-out & backpressure**: Compact ball JSON payloads (~300 bytes), per-socket monotonic cursor checks, and Edge caching for static/initial snapshot reads.
- **AI request queue**: Offload Gemini commentary and moderation calls to a Redis-backed worker queue (e.g., BullMQ) with circuit breakers and rate caps.
- **Observability**: Track delivery commit-to-emit latency (p50/p95/p99), WS active connections, replay buffer sizes, DB pool saturation, and Gemini error/fallback rates.
