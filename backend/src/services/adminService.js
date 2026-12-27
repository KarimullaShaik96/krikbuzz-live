const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const { demoSimulator } = require('../simulator/demoSimulator');
const { commitDelivery, restartDemoMatch } = require('../simulator/cricketEngine');
const { matchPublisher } = require('../websocket/matchPublisher');

const getAdminOverview = async () => {
  const [matches, users, recentChat, predictionCount, settledCount, totalBalls] = await Promise.all([
    prisma.match.findMany({
      orderBy: [{ isDemo: 'desc' }, { updatedAt: 'desc' }],
    }),
    prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        totalPoints: true,
        correctPredictions: true,
        totalPredictions: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.chatMessage.findMany({
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.prediction.count(),
    prisma.predictionResult.count(),
    prisma.ball.count(),
  ]);

  const enrichedMatches = matches.map((m) => ({
    ...m,
    connectedFans: matchPublisher.getConnectedCount(m.id),
  }));

  return {
    stats: {
      totalUsers: users.length,
      totalMatches: matches.length,
      totalBalls,
      totalPredictions: predictionCount,
      settledPredictions: settledCount,
      simulator: demoSimulator.getStatus(),
    },
    matches: enrichedMatches,
    users,
    recentChat: recentChat.map((c) => ({
      id: c.id,
      matchId: c.matchId,
      username: c.user?.name || 'Unknown',
      email: c.user?.email || '',
      text: c.text,
      createdAt: c.createdAt,
    })),
  };
};

const triggerSimulation = async (matchId, action = 'tick', forcedOutcome = null) => {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  if (action === 'start') {
    await demoSimulator.startForMatch(matchId);
    return { status: 'simulator_started', matchId };
  }

  if (action === 'stop') {
    await prisma.match.update({ where: { id: matchId }, data: { simulatorEnabled: false } });
    await demoSimulator.stopForMatch(matchId);
    return { status: 'simulator_stopped', matchId };
  }

  if (action === 'reset') {
    const restarted = await restartDemoMatch(matchId);
    return { status: 'match_reset', matchId, cycle: restarted?.cycleNumber, nextSeq: restarted?.nextSeq };
  }

  // Default: trigger one verified delivery
  const result = await commitDelivery(matchId, forcedOutcome);
  return result;
};

const updateMatchStatus = async (matchId, status) => {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  const updated = await prisma.match.update({
    where: { id: matchId },
    data: { status },
  });

  matchPublisher.publishGlobal('match_status_changed', { matchId, status });
  return updated;
};

module.exports = {
  getAdminOverview,
  triggerSimulation,
  updateMatchStatus,
};
