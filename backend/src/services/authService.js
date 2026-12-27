const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prisma } = require('../config/prisma');
const { env } = require('../config/env');
const { AppError } = require('../utils/errors');

const signToken = (user) =>
  jwt.sign(
    { sub: user.id, role: user.role, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

const sanitizeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  totalPoints: user.totalPoints ?? 0,
  correctPredictions: user.correctPredictions ?? 0,
  totalPredictions: user.totalPredictions ?? 0,
  createdAt: user.createdAt,
});

const signup = async ({ name, email, password }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const cleanName = name.trim();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  // Always force role = 'fan' regardless of client payload
  const user = await prisma.user.create({
    data: {
      name: cleanName,
      email: normalizedEmail,
      passwordHash,
      role: 'fan',
    },
  });

  const token = signToken(user);
  return {
    token,
    user: sanitizeUser(user),
  };
};

const login = async ({ email, password }) => {
  const normalizedEmail = email.toLowerCase().trim();

  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const token = signToken(user);
  return {
    token,
    user: sanitizeUser(user),
  };
};

const getDashboardData = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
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
  });
  if (!user) {
    throw new AppError(404, 'User not found.');
  }

  // Compute authoritative rank from DB
  const higherCount = await prisma.user.count({
    where: {
      OR: [
        { totalPoints: { gt: user.totalPoints } },
        {
          totalPoints: user.totalPoints,
          correctPredictions: { gt: user.correctPredictions },
        },
      ],
    },
  });

  const recentPredictions = await prisma.prediction.findMany({
    where: { userId },
    include: { result: true, match: { select: { id: true, title: true } } },
    orderBy: { createdAt: 'desc' },
    take: 10,
  });

  const accuracy =
    user.totalPredictions > 0
      ? Number(((user.correctPredictions / user.totalPredictions) * 100).toFixed(1))
      : 0;

  return {
    user: {
      ...user,
      rank: higherCount + 1,
      accuracy,
    },
    recentPredictions: recentPredictions.map((p) => ({
      id: p.id,
      matchId: p.matchId,
      matchTitle: p.match?.title || p.matchId,
      innings: p.innings,
      over: p.over,
      bucket: p.bucket === 'B_0_5' ? '0-5' : p.bucket === 'B_6_10' ? '6-10' : '11+',
      locked: Boolean(p.lockedAt),
      createdAt: p.createdAt,
      result: p.result
        ? {
            actualRuns: p.result.actualRuns,
            actualBucket:
              p.result.actualBucket === 'B_0_5'
                ? '0-5'
                : p.result.actualBucket === 'B_6_10'
                  ? '6-10'
                  : '11+',
            points: p.result.points,
            outcome: p.result.outcome,
            settledAt: p.result.settledAt,
          }
        : null,
    })),
  };
};

module.exports = { signup, login, getDashboardData, sanitizeUser, signToken };
