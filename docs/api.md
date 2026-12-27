# REST API & WebSocket Reference

## Health
- `GET /api/health` → `{ "status": "ok" }`

## Authentication
- `POST /api/auth/signup` — body: `{ email, password, name }` → `201` `{ token, user }` (forces `role: "fan"`, sets HttpOnly cookie)
- `POST /api/auth/login` — body: `{ email, password }` → `200` `{ token, user }` (sets HttpOnly cookie)
- `POST /api/auth/logout` — clears cookie
- `GET /api/auth/me` (auth) — returns user profile, authoritative rank, accuracy, and recent predictions

## Matches
- `GET /api/matches` — list matches with live score summaries
- `GET /api/matches/:id` — full match centre snapshot (scorecard, batting, bowling, recent balls, commentary, Recharts datasets)
- `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }` (ascending sequence order, `seq > since`)

## Predictions & Leaderboard
- `POST /api/matches/:id/predictions` (auth) — body: `{ innings, over, bucket: "0-5" | "6-10" | "11+" }`
- `GET /api/matches/:id/predictions/me` (auth) — current user's predictions & settled results
- `GET /api/matches/:id/leaderboard` (optional auth) — authoritative rankings + current user position

## Fan Chat (Rate Limit: 5 msgs / 10s, AI Moderation)
- `GET /api/matches/:id/chat?limit=60` — recent approved message history
- `POST /api/matches/:id/chat` (auth) — body: `{ text }` → `201` `{ message }` | `422` rejected by moderation | `429` rate limit exceeded

## Ask the Match AI
- `POST /api/matches/:id/ask` — body: `{ question }` → `200` `{ answer, source, grounded }`

## Admin Only
- `POST /api/matches/:id/simulate` (admin) — optional `{ action: "tick" | "start" | "stop" | "reset", outcome }`
- `GET /api/admin/overview` (admin) — platform metrics, matches, users, recent chat
- `PATCH /api/admin/matches/:id/status` (admin) — `{ status: "scheduled" | "live" | "innings_break" | "completed" }`

## WebSocket Contract (`/ws`)
Connect with Socket.IO:
```js
io(WS_URL, {
  path: '/ws',
  withCredentials: true,
  auth: token ? { token } : undefined,
  query: { matchId: 'demo', since: '124' },
});
```
Server events:
- `ball`: `{ type: "ball", seq, matchId, innings, over, ball, runs, batterRuns, extraRuns, extraType, wicket, ... }`
- `commentary`: `{ matchId, seq, ballId, text, source }`
- `sync_complete`: `{ matchId, lastSeq }`
- `wicket`: `{ matchId, seq, batter, bowler, wicketType, score, overs }`
- `predictions_settled`: `{ matchId, cycle, innings, over, actualRuns, settledCount }`
- `leaderboard_updated`: `{ matchId }`
- `chat_message`: `{ id, matchId, userId, username, role, text, createdAt }`
- `innings_complete`: `{ matchId, innings, target, matchStatus, result }`
- `innings_summary`: `{ matchId, innings, highlights: [string, string, string] }`
- `match_reset`: `{ matchId, cycle, nextSeq }`
