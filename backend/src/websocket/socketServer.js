const { Server } = require('socket.io');
const { env } = require('../config/env');
const { logger } = require('../config/logger');
const { prisma } = require('../config/prisma');
const { parseCookies } = require('../utils/cookies');
const { loadUserFromToken } = require('../middleware/auth');
const { serializeBall } = require('../utils/cricket');
const { matchPublisher } = require('./matchPublisher');

const REPLAY_BATCH_SIZE = 200;

const setupRedisAdapter = async (io) => {
  if (!env.redisUrl) {
    logger.info('Redis URL not set — using in-memory Socket.IO adapter.');
    return null;
  }

  try {
    const { createClient } = require('redis');
    const { createAdapter } = require('@socket.io/redis-adapter');

    const pubClient = createClient({ url: env.redisUrl });
    const subClient = pubClient.duplicate();

    pubClient.on('error', (err) => logger.warn('Redis pub client error', { error: err.message }));
    subClient.on('error', (err) => logger.warn('Redis sub client error', { error: err.message }));

    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    logger.info('Socket.IO Redis Pub/Sub adapter enabled.');
    return { pubClient, subClient };
  } catch (err) {
    logger.warn('Failed to initialize Redis adapter — continuing in single-instance mode', {
      error: err.message,
    });
    return null;
  }
};

/**
 * Replays missed deliveries in ascending sequence order from PostgreSQL
 * while buffering concurrent live deliveries for a zero-gap, zero-duplicate handoff.
 */
const replayAndSubscribe = async (socket, matchId, sinceSeq) => {
  // Step 1: Register replay buffer BEFORE reading PostgreSQL
  matchPublisher.beginReplay(matchId, socket, sinceSeq);

  try {
    // Step 2: Stream missed deliveries in ascending seq batches
    let cursor = sinceSeq;
    let totalReplayed = 0;

    while (socket.connected) {
      const balls = await prisma.ball.findMany({
        where: {
          matchId,
          seq: { gt: cursor },
        },
        include: { commentary: true },
        orderBy: { seq: 'asc' },
        take: REPLAY_BATCH_SIZE,
      });

      if (balls.length === 0) break;

      for (const ball of balls) {
        if (!socket.connected) break;
        matchPublisher.sendReplayBall(matchId, socket.id, serializeBall(ball));
        cursor = ball.seq;
        totalReplayed += 1;
      }

      if (balls.length < REPLAY_BATCH_SIZE) break;
    }

    // Step 3: Drain buffered live events & atomically switch to live room
    if (socket.connected) {
      matchPublisher.completeReplay(matchId, socket);
      if (totalReplayed > 0) {
        logger.debug('Socket replay completed', { socketId: socket.id, matchId, sinceSeq, totalReplayed });
      }
    } else {
      matchPublisher.removeClient(matchId, socket.id);
    }
  } catch (err) {
    logger.error('Socket replay failed', { socketId: socket.id, matchId, error: err.message });
    matchPublisher.removeClient(matchId, socket.id);
    if (socket.connected) {
      socket.emit('ws_error', { message: 'Failed to synchronize match history. Please reconnect.' });
    }
  }
};

const initSocketServer = async (httpServer) => {
  const io = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: env.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
    pingInterval: 20000,
    pingTimeout: 15000,
    maxHttpBufferSize: 1e6,
  });

  const redisClients = await setupRedisAdapter(io);
  matchPublisher.attachIo(io);

  // Authenticate from HttpOnly cookie OR handshake.auth.token (never from URL query string!)
  io.use(async (socket, next) => {
    try {
      let token = socket.handshake.auth?.token || null;

      if (!token && socket.handshake.headers?.authorization?.startsWith('Bearer ')) {
        token = socket.handshake.headers.authorization.slice(7).trim();
      }

      if (!token && socket.handshake.headers?.cookie) {
        const cookies = parseCookies(socket.handshake.headers.cookie);
        token = cookies[env.cookieName] || null;
      }

      if (token) {
        try {
          const user = await loadUserFromToken(token);
          socket.user = user || null;
        } catch {
          // Reject invalid explicitly supplied token if authRequired is set
          socket.user = null;
          if (socket.handshake.auth?.token) {
            return next(new Error('Invalid authentication token'));
          }
        }
      } else {
        socket.user = null;
      }

      next();
    } catch (err) {
      next(err);
    }
  });

  io.on('connection', async (socket) => {
    const queryMatchId = typeof socket.handshake.query?.matchId === 'string'
      ? socket.handshake.query.matchId.trim()
      : null;

    const rawSince = socket.handshake.query?.since;
    const sinceSeq = rawSince !== undefined && rawSince !== ''
      ? Math.max(0, parseInt(String(rawSince), 10) || 0)
      : null;

    const activeMatches = new Set();

    const joinMatch = async (matchId, since) => {
      if (!matchId || typeof matchId !== 'string') return;
      const cleanId = matchId.trim();

      // Leave previous replay state if re-subscribing
      if (activeMatches.has(cleanId)) {
        matchPublisher.removeClient(cleanId, socket.id);
        socket.leave(matchPublisher.getRoomName(cleanId));
      }

      activeMatches.add(cleanId);

      if (since !== null && since !== undefined && Number.isFinite(since)) {
        await replayAndSubscribe(socket, cleanId, Math.max(0, since));
      } else {
        // Default: replay latest 24 balls? No — start at current head cleanly without missed events
        const latest = await prisma.ball.findFirst({
          where: { matchId: cleanId },
          orderBy: { seq: 'desc' },
          select: { seq: true },
        });
        const headSeq = latest ? latest.seq : 0;
        await replayAndSubscribe(socket, cleanId, headSeq);
      }
    };

    if (queryMatchId) {
      await joinMatch(queryMatchId, sinceSeq);
    }

    socket.on('subscribe', async (payload = {}) => {
      const mId = typeof payload.matchId === 'string' ? payload.matchId.trim() : null;
      const sSeq = payload.since !== undefined && payload.since !== null
        ? Math.max(0, parseInt(String(payload.since), 10) || 0)
        : null;
      if (mId) {
        await joinMatch(mId, sSeq);
      }
    });

    socket.on('unsubscribe', (payload = {}) => {
      const mId = typeof payload.matchId === 'string' ? payload.matchId.trim() : null;
      if (mId) {
        activeMatches.delete(mId);
        matchPublisher.removeClient(mId, socket.id);
        socket.leave(matchPublisher.getRoomName(mId));
      }
    });

    socket.on('disconnect', () => {
      for (const mId of activeMatches) {
        matchPublisher.removeClient(mId, socket.id);
      }
      activeMatches.clear();
    });
  });

  return { io, redisClients };
};

module.exports = { initSocketServer };
