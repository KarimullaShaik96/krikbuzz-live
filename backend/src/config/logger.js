const { env } = require('../config/env');

const formatLog = (level, message, meta) => {
  const ts = new Date().toISOString();
  const payload = meta ? ` ${JSON.stringify(meta)}` : '';
  return `[${ts}] [${level}] ${message}${payload}`;
};

const logger = {
  info: (msg, meta) => console.log(formatLog('INFO', msg, meta)),
  warn: (msg, meta) => console.warn(formatLog('WARN', msg, meta)),
  error: (msg, meta) => console.error(formatLog('ERROR', msg, meta)),
  debug: (msg, meta) => {
    if (!env.isProd) {
      console.log(formatLog('DEBUG', msg, meta));
    }
  },
};

module.exports = { logger };
