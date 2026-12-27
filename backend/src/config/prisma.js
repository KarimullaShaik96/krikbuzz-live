const { PrismaClient } = require('@prisma/client');
const { env } = require('./env');

const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__krikbuzzPrisma ||
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (!env.isProd) {
  globalForPrisma.__krikbuzzPrisma = prisma;
}

module.exports = { prisma };
