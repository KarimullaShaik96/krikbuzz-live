const { Prisma } = require('@prisma/client');
const { logger } = require('../config/logger');
const { env } = require('../config/env');
const { AppError } = require('../utils/errors');

const notFoundHandler = (req, res, next) => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || null;

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      statusCode = 409;
      message = 'A record with these unique values already exists.';
    } else if (err.code === 'P2025') {
      statusCode = 404;
      message = 'Requested record was not found.';
    } else if (err.code === 'P2003') {
      statusCode = 400;
      message = 'Invalid reference provided.';
    }
  } else if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON payload.';
  }

  if (statusCode >= 500) {
    logger.error('Unhandled server error', {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      error: err.message,
      stack: env.isProd ? undefined : err.stack,
    });
    if (env.isProd) {
      message = 'Internal server error';
      details = null;
    }
  }

  const body = { error: message };
  if (details) body.details = details;
  if (err.code && err.isOperational) body.code = err.code;

  res.status(statusCode).json(body);
};

module.exports = { notFoundHandler, errorHandler };
