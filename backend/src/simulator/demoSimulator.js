const crypto = require('crypto');
const { env } = require('../config/env');
const { logger } = require('../config/logger');
const { prisma } = require('../config/prisma');
const { acquireOrRenewLease, releaseLease } = require('../services/leaseService');
const { commitDelivery } = require('./cricketEngine');

class DemoSimulatorService {
  constructor() {
    this.holderId = `sim-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
    this.timers = new Map();
    this.running = new Map();
    this.started = false;
  }

  async ensureDemoMatchExists() {
    const matchId = env.demoMatchId;
    const existing = await prisma.match.findUnique({ where: { id: matchId } });
    if (existing) return existing;

    const { INDIA_BATTERS, AUSTRALIA_BOWLERS } = require('./cricketEngine');
    const created = await prisma.$transaction(async (tx) => {
      const match = await tx.match.create({
        data: {
          id: matchId,
          title: 'India vs Australia',
          teamA: 'India',
          teamB: 'Australia',
          teamAShort: 'IND',
          teamBShort: 'AUS',
          format: 'T20',
          venue: 'Melbourne Cricket Ground, Melbourne',
          oversLimit: 20,
          status: 'live',
          currentInnings: 1,
          currentOver: 1,
          currentBall: 0,
          nextSeq: 1,
          cycleNumber: 1,
          isDemo: true,
          simulatorEnabled: true,
        },
      });
      await tx.innings.create({
        data: {
          matchId,
          cycle: 1,
          number: 1,
          battingTeam: 'India',
          bowlingTeam: 'Australia',
          status: 'in_progress',
        },
      });
      await tx.batter.createMany({
        data: INDIA_BATTERS.map((name, idx) => ({
          matchId,
          cycle: 1,
          inningsNumber: 1,
          name,
          order: idx + 1,
          isAtCrease: idx < 2,
          isOnStrike: idx === 0,
        })),
      });
      await tx.bowler.createMany({
        data: AUSTRALIA_BOWLERS.map((name, idx) => ({
          matchId,
          cycle: 1,
          inningsNumber: 1,
          name,
          isBowling: idx === 0,
        })),
      });
      return match;
    });
    logger.info('Auto-created missing demo match', { matchId: created.id });
    return created;
  }

  async tick(matchId) {
    if (this.running.get(matchId)) return;
    this.running.set(matchId, true);

    try {
      const hasLease = await acquireOrRenewLease(matchId, this.holderId, env.simulatorLeaseMs);
      if (!hasLease) {
        logger.debug('Another instance holds simulator lease; skipping tick', { matchId });
        return;
      }

      const match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true, simulatorEnabled: true },
      });

      if (!match || !match.simulatorEnabled) {
        return;
      }

      const result = await commitDelivery(matchId);
      if (result.status === 'ball_committed') {
        const b = result.ball;
        logger.debug('Simulated ball', {
          matchId,
          seq: b.seq,
          over: `${b.over}.${b.ball}`,
          runs: b.runs,
          extra: b.extraType,
          wicket: b.wicket,
          score: `${b.totalRuns}/${b.totalWickets}`,
        });
      }
    } catch (err) {
      logger.error('Simulator tick failed', { matchId, error: err.message });
    } finally {
      this.running.set(matchId, false);
    }
  }

  async startForMatch(matchId, intervalMs = env.simulatorIntervalMs) {
    if (this.timers.has(matchId)) return;

    await prisma.match.update({
      where: { id: matchId },
      data: { simulatorEnabled: true },
    }).catch(() => {});

    const safeInterval = Math.max(500, Math.min(intervalMs, 3000));
    const timer = setInterval(() => {
      this.tick(matchId);
    }, safeInterval);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }

    this.timers.set(matchId, timer);
    logger.info('Simulator started', { matchId, intervalMs: safeInterval, holderId: this.holderId });
  }

  async stopForMatch(matchId) {
    const timer = this.timers.get(matchId);
    if (timer) {
      clearInterval(timer);
      this.timers.delete(matchId);
    }
    await releaseLease(matchId, this.holderId);
    logger.info('Simulator stopped', { matchId });
  }

  async startDefault() {
    if (this.started || !env.simulatorEnabled) return;
    this.started = true;

    try {
      await this.ensureDemoMatchExists();
      await this.startForMatch(env.demoMatchId, env.simulatorIntervalMs);
    } catch (err) {
      logger.error('Failed to start default demo simulator', { error: err.message });
      this.started = false;
    }
  }

  async stopAll() {
    const matchIds = Array.from(this.timers.keys());
    for (const matchId of matchIds) {
      await this.stopForMatch(matchId);
    }
    this.started = false;
  }

  getStatus() {
    return {
      holderId: this.holderId,
      activeMatches: Array.from(this.timers.keys()),
      intervalMs: env.simulatorIntervalMs,
    };
  }
}

const demoSimulator = new DemoSimulatorService();

module.exports = { demoSimulator, DemoSimulatorService };
