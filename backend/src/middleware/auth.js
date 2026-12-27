const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { prisma } = require('../config/prisma');
const { AppError } = require('../utils/errors');
const { parseCookies } = require('../utils/cookies');

const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (req.cookies && req.cookies[env.cookieName]) {
    return req.cookies[env.cookieName];
  }
  const parsed = parseCookies(req.headers.cookie || '');
  return parsed[env.cookieName] || null;
};

const verifyJwt = (token) => {
  return jwt.verify(token, env.jwtSecret);
};

const loadUserFromToken = async (token) => {
  if (!token) return null;
  const decoded = verifyJwt(token);
  if (!decoded || !decoded.sub) return null;
  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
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
  return user;
};

const requireAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError(401, 'Authentication required. Please log in.'));
    }
    const user = await loadUserFromToken(token);
    if (!user) {
      return next(new AppError(401, 'Invalid or expired authentication token.'));
    }
    req.user = user;
    next();
  } catch (err) {
    return next(new AppError(401, 'Invalid or expired authentication token.'));
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    const user = await loadUserFromToken(token);
    req.user = user || null;
    next();
  } catch {
    req.user = null;
    next();
  }
};

const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError(401, 'Authentication required.'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new AppError(403, 'Forbidden: insufficient permissions.'));
  }
  next();
};

const requireAdmin = requireRole('admin');

module.exports = {
  extractToken,
  verifyJwt,
  loadUserFromToken,
  requireAuth,
  optionalAuth,
  requireRole,
  requireAdmin,
};
