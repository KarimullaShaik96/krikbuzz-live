# Database Design (PostgreSQL + Prisma)

Schema source: [schema.prisma](../backend/prisma/schema.prisma)

## Core Models

| Model | Purpose | Key Constraints / Indexes |
| --- | --- | --- |
| `User` | Accounts, roles (`fan`, `admin`), points & prediction stats | `email @unique`, index on `(totalPoints DESC, correctPredictions DESC)` |
| `Match` | Match metadata, status, `cycleNumber`, monotonic `nextSeq` | `id` PK (demo match uses `"demo"`) |
| `Innings` | Per-cycle innings totals, extras, partnerships, AI summary highlights | `@@unique([matchId, cycle, number])` |
| `Batter` | Per-innings batting scorecard & crease/strike state | `@@unique([matchId, cycle, inningsNumber, name])` |
| `Bowler` | Per-innings bowling figures, maidens, extras & active bowler flag | `@@unique([matchId, cycle, inningsNumber, name])` |
| `Ball` | Immutable delivery ledger for replay & reconstruction | `@@unique([matchId, seq])`, index `(matchId, cycle, innings, over)` |
| `Commentary` | Async AI/fallback commentary per delivery | `ballId @unique`, index `(matchId, seq DESC)` |
| `Prediction` | User prediction for upcoming over (`0-5`, `6-10`, `11+`) | `@@unique([userId, matchId, cycle, innings, over])` |
| `PredictionResult` | Settled score (`exact`=10, `adjacent`=3, `wrong`=0) | `predictionId @unique` |
| `ChatMessage` | Moderated match fan chat + sliding-window rate limit backing | index `(matchId, createdAt DESC)`, index `(userId, createdAt DESC)` |
| `SimulatorLease` | Distributed single-leader lock for simulator workers | `matchId` PK |

## Transactional Integrity

- **Ball commit**: Locks predictions on over start, inserts `Ball`, updates `Batter`, `Bowler`, `Innings`, `Match.nextSeq`, and settles completed-over `Prediction` + `PredictionResult` + `User` points inside a single `prisma.$transaction`.
- **Demo cycle reset**: Increments `cycleNumber` and initializes fresh innings/players while preserving `nextSeq` so sequence numbers never regress.

## Commands

```bash
cd backend
npx prisma generate
npx prisma migrate dev --name init
npx prisma db push          # alternative for rapid local prototyping
npm run prisma:seed
```
