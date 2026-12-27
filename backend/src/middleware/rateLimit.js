const rateLimit = require('express-rate-limit');
const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many AI questions. Please wait a moment.' },
});

/**
 * Database-backed sliding-window rate limiter for chat:
 * Maximum 5 messages per 10 seconds per user across all server instances.
 */
const chatDbRateLimiter = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return next(new AppError(401, 'Authentication required.'));
    }

    const windowStart = new Date(Date.now() - 10 * 1000);
    const recentCount = await prisma.chatMessage.count({
      where: {
        userId,
        createdAt: { gte: windowStart },
      },
    });

    if (recentCount >= 5) {
      res.set('Retry-After', '10');
      return next(
        new AppError(429, 'Rate limit exceeded: maximum 5 messages per 10 seconds. Please wait a moment.')
      );
    }

    next();
  } catch (err) {
    next(err);
  }
};

module.exports = {
  apiLimiter,
  authLimiter,
  askLimiter,
  chatDbRateLimiter,
};
