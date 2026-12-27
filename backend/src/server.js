const http = require('http');
const { env } = require('./config/env');
const { logger } = require('./config/logger');
const { prisma } = require('./config/prisma');
const { createApp } = require('./app');
const { initSocketServer } = require('./websocket/socketServer');
const { demoSimulator } = require('./simulator/demoSimulator');

const startServer = async () => {
  const app = createApp();
  const httpServer = http.createServer(app);

  // Initialize Socket.IO on /ws
  const { io, redisClients } = await initSocketServer(httpServer);

  httpServer.listen(env.port, async () => {
    logger.info(`Krikbuzz Live API listening on http://localhost:${env.port}`);
    logger.info(`WebSocket endpoint ready at ws://localhost:${env.port}/ws`);

    // Start managed background simulator for always-live demo match
    if (env.simulatorEnabled) {
      try {
        await prisma.$connect();
        await demoSimulator.startDefault();
      } catch (err) {
        logger.error('Database unavailable at startup — simulator paused until DB is reachable', {
          error: err.message,
        });
      }
    }
  });

  const gracefulShutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    await demoSimulator.stopAll();
    io.close();
    if (redisClients) {
      await Promise.allSettled([redisClients.pubClient.quit(), redisClients.subClient.quit()]);
    }
    httpServer.close(async () => {
      await prisma.$disconnect();
      logger.info('Shutdown complete.');
      process.exit(0);
    });

    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
};

startServer().catch((err) => {
  logger.error('Fatal startup error', { error: err.message, stack: err.stack });
  process.exit(1);
});
