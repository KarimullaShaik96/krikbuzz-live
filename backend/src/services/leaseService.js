const { prisma } = require('../config/prisma');
const { logger } = require('../config/logger');

/**
 * PostgreSQL-backed distributed lease so only one backend instance runs
 * the simulator loop for a given match at a time.
 */
const acquireOrRenewLease = async (matchId, holderId, leaseMs = 15000) => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + leaseMs);

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.simulatorLease.findUnique({ where: { matchId } });

      if (!existing) {
        await tx.simulatorLease.create({
          data: { matchId, holderId, expiresAt },
        });
        return true;
      }

      if (existing.holderId === holderId || existing.expiresAt <= now) {
        await tx.simulatorLease.update({
          where: { matchId },
          data: { holderId, expiresAt },
        });
        return true;
      }

      return false;
    });
  } catch (err) {
    logger.warn('Lease acquisition failed', { matchId, error: err.message });
    return false;
  }
};

const releaseLease = async (matchId, holderId) => {
  try {
    await prisma.simulatorLease.deleteMany({
      where: { matchId, holderId },
    });
  } catch {
    // Ignore cleanup errors on shutdown
  }
};

module.exports = { acquireOrRenewLease, releaseLease };
