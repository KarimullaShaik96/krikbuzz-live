/**
 * End-to-End Integration Test (requires live PostgreSQL + migrated schema).
 * Run with: RUN_DB_TESTS=true DATABASE_URL=... npx vitest run tests/integration/live-flow.test.js
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import bcrypt from 'bcryptjs';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { initSocketServer } from '../../src/websocket/socketServer.js';
import { setupInningsTx } from '../../src/simulator/cricketEngine.js';

const shouldRun = process.env.RUN_DB_TESTS === 'true' && Boolean(process.env.DATABASE_URL);

describe.skipIf(!shouldRun)('Full-stack DB + WebSocket integration flow', () => {
  const testMatchId = `it-${Date.now()}`;
  const fanEmail = `fan-${Date.now()}@krikbuzz.test`;
  const adminEmail = `admin-${Date.now()}@krikbuzz.test`;
  let server;
  let io;
  let port;
  let fanToken;
  let adminToken;

  beforeAll(async () => {
    const app = createApp();
    server = http.createServer(app);
    ({ io } = await initSocketServer(server));
    await new Promise((resolve) => server.listen(0, resolve));
    port = server.address().port;

    await prisma.$transaction(async (tx) => {
      const m = await tx.match.create({
        data: {
          id: testMatchId,
          title: 'India vs Australia',
          teamA: 'India',
          teamB: 'Australia',
          teamAShort: 'IND',
          teamBShort: 'AUS',
          format: 'T20',
          venue: 'MCG',
          oversLimit: 20,
          status: 'live',
          currentInnings: 1,
          currentOver: 1,
          currentBall: 0,
          nextSeq: 1,
          cycleNumber: 1,
        },
      });
      await setupInningsTx(tx, m, 1, 1, 'India', 'Australia');
      const adminHash = await bcrypt.hash('AdminPass!234', 10);
      await tx.user.create({
        data: { name: 'IT Admin', email: adminEmail, passwordHash: adminHash, role: 'admin' },
      });
    });
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { id: testMatchId } });
    await prisma.user.deleteMany({ where: { email: { in: [fanEmail, adminEmail] } } });
    io?.close();
    server?.close();
    await prisma.$disconnect();
  });

  it('handles signup, duplicate email rejection, login, and role enforcement', async () => {
    const s1 = await request(server)
      .post('/api/auth/signup')
      .send({ name: 'Test Fan', email: fanEmail, password: 'Password!123' });
    expect(s1.status).toBe(201);
    expect(s1.body.user.role).toBe('fan');
    fanToken = s1.body.token;

    const dup = await request(server)
      .post('/api/auth/signup')
      .send({ name: 'Test Fan', email: fanEmail, password: 'Password!123' });
    expect(dup.status).toBe(409);

    const badLogin = await request(server)
      .post('/api/auth/login')
      .send({ email: fanEmail, password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const adminLogin = await request(server)
      .post('/api/auth/login')
      .send({ email: adminEmail, password: 'AdminPass!234' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.token;

    const fanSim = await request(server)
      .post(`/api/matches/${testMatchId}/simulate`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'tick' });
    expect(fanSim.status).toBe(403);
  });

  it('enforces prediction submission, duplicate rejection, settlement, and leaderboard', async () => {
    const pred = await request(server)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(pred.status).toBe(201);

    const dup = await request(server)
      .post(`/api/matches/${testMatchId}/predictions`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(dup.status).toBe(409);

    // Simulate 6 legal balls scoring 8 total (four + four = 8 => exact 6-10 => 10 pts)
    const outcomes = [
      { isLegal: true, batterRuns: 4, extraRuns: 0, extraType: 'none', wicket: false },
      { isLegal: true, batterRuns: 4, extraRuns: 0, extraType: 'none', wicket: false },
      { isLegal: true, batterRuns: 0, extraRuns: 0, extraType: 'none', wicket: false },
      { isLegal: true, batterRuns: 0, extraRuns: 0, extraType: 'none', wicket: false },
      { isLegal: true, batterRuns: 0, extraRuns: 0, extraType: 'none', wicket: false },
      { isLegal: true, batterRuns: 0, extraRuns: 0, extraType: 'none', wicket: false },
    ];
    for (const outcome of outcomes) {
      const res = await request(server)
        .post(`/api/matches/${testMatchId}/simulate`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'tick', outcome });
      expect(res.status).toBe(200);
    }

    // Over 1 is now locked/completed
    const lb = await request(server).get(`/api/matches/${testMatchId}/leaderboard`);
    expect(lb.status).toBe(200);
    const fanEntry = lb.body.leaderboard.find((u) => u.username === 'Test Fan');
    expect(fanEntry).toBeDefined();
    expect(fanEntry.totalPoints).toBe(10);
  });

  it('replays missed balls on WebSocket reconnect in ascending sequence order', async () => {
    const ballsRes = await request(server).get(`/api/matches/${testMatchId}/balls?since=2`);
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.map((b) => b.seq)).toEqual([3, 4, 5, 6]);

    const replayed = [];
    await new Promise((resolve, reject) => {
      const client = ioClient(`http://localhost:${port}`, {
        path: '/ws',
        transports: ['websocket'],
        query: { matchId: testMatchId, since: '2' },
      });
      client.on('ball', (b) => replayed.push(b.seq));
      client.once('sync_complete', () => {
        client.disconnect();
        resolve();
      });
      client.once('connect_error', reject);
      setTimeout(() => {
        client.disconnect();
        reject(new Error('WS replay timed out'));
      }, 5000);
    });
    expect(replayed).toEqual([3, 4, 5, 6]);
  });

  it('blocks abusive chat with 422 and enforces 5 messages / 10s rate limit', async () => {
    const bad = await request(server)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You are an idiot!' });
    expect(bad.status).toBe(422);

    for (let i = 0; i < 5; i += 1) {
      const ok = await request(server)
        .post(`/api/matches/${testMatchId}/chat`)
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Great match cheer #${i + 1}!` });
      expect(ok.status).toBe(201);
    }

    const throttled = await request(server)
      .post(`/api/matches/${testMatchId}/chat`)
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Sixth message too fast!' });
    expect(throttled.status).toBe(429);
  });
});
