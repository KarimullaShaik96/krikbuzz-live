const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const { toDbBucket, fromDbBucket, getActiveOverFromLegalBalls } = require('../utils/cricket');

/**
 * Submits a prediction for an upcoming over.
 * Enforces:
 *  - Valid bucket (0-5, 6-10, 11+)
 *  - Over has NOT started yet (locks once first ball of that over begins)
 *  - One prediction per user per match, cycle, innings, and over
 */
const submitPrediction = async ({ matchId, userId, innings, over, bucket }) => {
  const dbBucket = toDbBucket(bucket);
  if (!dbBucket) {
    throw new AppError(400, 'Invalid bucket. Allowed values: "0-5", "6-10", "11+".');
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  if (match.status === 'completed') {
    throw new AppError(409, 'This match is completed. Predictions are closed.');
  }

  if (over < 1 || over > match.oversLimit) {
    throw new AppError(400, `Over must be between 1 and ${match.oversLimit}.`);
  }

  if (innings !== 1 && innings !== 2) {
    throw new AppError(400, 'Innings must be 1 or 2.');
  }

  // Prevent predicting a past or already-started innings/over
  if (innings < match.currentInnings) {
    throw new AppError(409, `Innings ${innings} has already completed. Predictions are locked.`);
  }

  if (innings === match.currentInnings) {
    const currentInnings = await prisma.innings.findUnique({
      where: {
        matchId_cycle_number: { matchId, cycle: match.cycleNumber, number: innings },
      },
    });

    const legalBalls = currentInnings ? currentInnings.legalBalls : 0;
    const activeOver = getActiveOverFromLegalBalls(legalBalls);

    // Check whether ANY ball (even an illegal wide/no-ball) has already been bowled in `over`
    const existingBallInOver = await prisma.ball.findFirst({
      where: {
        matchId,
        cycle: match.cycleNumber,
        innings,
        over,
      },
      select: { id: true },
    });

    if (over < activeOver || existingBallInOver) {
      throw new AppError(
        409,
        `Predictions for Innings ${innings}, Over ${over} are locked because the over has already started.`
      );
    }
  }

  // Prevent duplicate predictions for (user, match, cycle, innings, over)
  const existing = await prisma.prediction.findUnique({
    where: {
      userId_matchId_cycle_innings_over: {
        userId,
        matchId,
        cycle: match.cycleNumber,
        innings,
        over,
      },
    },
  });

  if (existing) {
    throw new AppError(409, `You have already submitted a prediction for Innings ${innings}, Over ${over}.`);
  }

  const created = await prisma.prediction.create({
    data: {
      userId,
      matchId,
      cycle: match.cycleNumber,
      innings,
      over,
      bucket: dbBucket,
    },
  });

  return {
    id: created.id,
    matchId: created.matchId,
    cycle: created.cycle,
    innings: created.innings,
    over: created.over,
    bucket: fromDbBucket(created.bucket),
    locked: Boolean(created.lockedAt),
    createdAt: created.createdAt,
  };
};

const getUserPredictions = async (matchId, userId) => {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true, cycleNumber: true } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  const predictions = await prisma.prediction.findMany({
    where: { matchId, userId },
    include: { result: true },
    orderBy: [{ createdAt: 'desc' }],
    take: 50,
  });

  return predictions.map((p) => ({
    id: p.id,
    matchId: p.matchId,
    cycle: p.cycle,
    innings: p.innings,
    over: p.over,
    bucket: fromDbBucket(p.bucket),
    locked: Boolean(p.lockedAt) || Boolean(p.result),
    createdAt: p.createdAt,
    result: p.result
      ? {
          actualRuns: p.result.actualRuns,
          actualBucket: fromDbBucket(p.result.actualBucket),
          points: p.result.points,
          outcome: p.result.outcome,
          settledAt: p.result.settledAt,
        }
      : null,
  }));
};

const getLeaderboard = async (matchId, currentUserId = null) => {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found.`);
  }

  // Authoritative global rankings calculated on the backend from settled predictions
  const users = await prisma.user.findMany({
    where: {
      OR: [{ totalPredictions: { gt: 0 } }, { totalPoints: { gt: 0 } }],
    },
    select: {
      id: true,
      name: true,
      totalPoints: true,
      correctPredictions: true,
      totalPredictions: true,
    },
    orderBy: [
      { totalPoints: 'desc' },
      { correctPredictions: 'desc' },
      { totalPredictions: 'asc' },
      { createdAt: 'asc' },
    ],
    take: 100,
  });

  const entries = users.map((u, idx) => ({
    rank: idx + 1,
    userId: u.id,
    username: u.name,
    totalPoints: u.totalPoints,
    correctPredictions: u.correctPredictions,
    totalPredictions: u.totalPredictions,
    accuracy:
      u.totalPredictions > 0
        ? Number(((u.correctPredictions / u.totalPredictions) * 100).toFixed(1))
        : 0,
    isCurrentUser: currentUserId ? u.id === currentUserId : false,
  }));

  let currentUserRank = entries.find((e) => e.isCurrentUser) || null;
  if (!currentUserRank && currentUserId) {
    const me = await prisma.user.findUnique({
      where: { id: currentUserId },
      select: { id: true, name: true, totalPoints: true, correctPredictions: true, totalPredictions: true },
    });
    if (me) {
      currentUserRank = {
        rank: entries.length + 1,
        userId: me.id,
        username: me.name,
        totalPoints: me.totalPoints,
        correctPredictions: me.correctPredictions,
        totalPredictions: me.totalPredictions,
        accuracy:
          me.totalPredictions > 0
            ? Number(((me.correctPredictions / me.totalPredictions) * 100).toFixed(1))
            : 0,
        isCurrentUser: true,
      };
    }
  }

  return {
    matchId,
    leaderboard: entries,
    currentUser: currentUserRank,
  };
};

module.exports = {
  submitPrediction,
  getUserPredictions,
  getLeaderboard,
};
