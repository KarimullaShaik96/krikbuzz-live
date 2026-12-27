import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';

const app = createApp();

describe('REST API contract & auth guards', () => {
  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('rejects unauthenticated access to protected endpoints', async () => {
    const pred = await request(app)
      .post('/api/matches/demo/predictions')
      .send({ innings: 1, over: 2, bucket: '6-10' });
    expect(pred.status).toBe(401);

    const chat = await request(app)
      .post('/api/matches/demo/chat')
      .send({ text: 'Hello!' });
    expect(chat.status).toBe(401);

    const sim = await request(app)
      .post('/api/matches/demo/simulate')
      .send({ action: 'tick' });
    expect(sim.status).toBe(401);

    const adminOverview = await request(app).get('/api/admin/overview');
    expect(adminOverview.status).toBe(401);

    const me = await request(app).get('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('validates signup & login payloads cleanly with 400', async () => {
    const badSignup = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'not-an-email', password: '123', name: 'A' });
    expect(badSignup.status).toBe(400);

    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'bad', password: '' });
    expect(badLogin.status).toBe(400);
  });

  it('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
  });
});
