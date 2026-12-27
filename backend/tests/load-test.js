/**
 * Repeatable Load Test for Krikbuzz Live WebSocket System
 *
 * Tests 50 simultaneous WebSocket clients receiving live deliveries
 * and verifies latency (< 1000 ms), strict ordering, and reconnection replay.
 *
 * Usage:
 *   npm run test:load
 *   BASE_URL=http://localhost:4000 CLIENTS=50 DURATION_MS=15000 node tests/load-test.js
 */
const { io } = require('socket.io-client');

const BASE_URL = process.env.BASE_URL || 'http://localhost:4000';
const MATCH_ID = process.env.MATCH_ID || 'demo';
const NUM_CLIENTS = parseInt(process.env.CLIENTS || '50', 10);
const DURATION_MS = parseInt(process.env.DURATION_MS || '15000', 10);

async function run() {
  console.log(`[load-test] Connecting ${NUM_CLIENTS} WebSocket clients to ${BASE_URL}/ws (matchId=${MATCH_ID})...`);

  const stats = [];
  const sockets = [];
  const connectedPromises = [];

  for (let i = 0; i < NUM_CLIENTS; i++) {
    const clientStat = {
      id: i,
      seqs: [],
      latenciesMs: [],
      duplicates: 0,
      outOfOrder: 0,
      connected: false,
    };
    stats.push(clientStat);

    const socket = io(BASE_URL, {
      path: '/ws',
      transports: ['websocket'],
      query: { matchId: MATCH_ID },
      reconnection: true,
    });
    sockets.push(socket);

    connectedPromises.push(
      new Promise((resolve) => {
        const timeout = setTimeout(() => resolve(false), 10000);
        socket.once('sync_complete', () => {
          clearTimeout(timeout);
          clientStat.connected = true;
          resolve(true);
        });
      })
    );

    socket.on('ball', (ball) => {
      const now = Date.now();
      const created = ball.createdAt ? new Date(ball.createdAt).getTime() : now;
      const latency = Math.max(0, now - created);
      const prevSeq = clientStat.seqs.length > 0 ? clientStat.seqs[clientStat.seqs.length - 1] : -1;

      if (clientStat.seqs.includes(ball.seq)) {
        clientStat.duplicates += 1;
      } else {
        if (ball.seq <= prevSeq) clientStat.outOfOrder += 1;
        clientStat.seqs.push(ball.seq);
        clientStat.latenciesMs.push(latency);
      }
    });
  }

  const results = await Promise.all(connectedPromises);
  const connectedCount = results.filter(Boolean).length;
  console.log(`[load-test] Connected & synced: ${connectedCount}/${NUM_CLIENTS}`);

  if (connectedCount === 0) {
    console.error('[load-test] ERROR: No clients connected. Make sure the backend server and PostgreSQL are running.');
    sockets.forEach((s) => s.disconnect());
    process.exit(1);
  }

  // Test mid-run reconnect replay on 5 clients
  setTimeout(() => {
    console.log('[load-test] Simulating reconnect on 5 clients...');
    for (let i = 0; i < Math.min(5, sockets.length); i++) {
      const s = sockets[i];
      const lastSeq = stats[i].seqs.length ? stats[i].seqs[stats[i].seqs.length - 1] : 0;
      s.disconnect();
      setTimeout(() => {
        s.io.opts.query = { matchId: MATCH_ID, since: String(lastSeq) };
        s.connect();
      }, 2500);
    }
  }, Math.floor(DURATION_MS / 2));

  await new Promise((r) => setTimeout(r, DURATION_MS));

  sockets.forEach((s) => s.disconnect());

  const allLatencies = stats.flatMap((st) => st.latenciesMs).sort((a, b) => a - b);
  const totalDupes = stats.reduce((sum, st) => sum + st.duplicates, 0);
  const totalOutOfOrder = stats.reduce((sum, st) => sum + st.outOfOrder, 0);
  const avgBalls = stats.reduce((sum, st) => sum + st.seqs.length, 0) / NUM_CLIENTS;
  const p50 = allLatencies[Math.floor(allLatencies.length * 0.5)] || 0;
  const p95 = allLatencies[Math.floor(allLatencies.length * 0.95)] || 0;
  const maxLat = allLatencies[allLatencies.length - 1] || 0;

  console.log('\n[load-test] ===== SUMMARY =====');
  console.log(`Clients Connected: ${connectedCount}/${NUM_CLIENTS}`);
  console.log(`Total Balls Delivered (across all clients): ${allLatencies.length} (avg ${avgBalls.toFixed(1)}/client)`);
  console.log(`Duplicates: ${totalDupes}`);
  console.log(`Out-of-order: ${totalOutOfOrder}`);
  console.log(`Latency p50: ${p50}ms | p95: ${p95}ms | max: ${maxLat}ms`);

  const passed = connectedCount === NUM_CLIENTS && totalDupes === 0 && totalOutOfOrder === 0 && p95 < 1000;
  console.log(`Result: ${passed ? 'PASS' : 'CHECK THRESHOLDS'}`);
  process.exit(passed ? 0 : 1);
}

run().catch((err) => {
  console.error('[load-test] Fatal error:', err);
  process.exit(1);
});
