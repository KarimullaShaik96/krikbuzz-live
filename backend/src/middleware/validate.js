const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

const validate = (schema, source = 'body') => (req, res, next) => {
  try {
    const parsed = schema.parse(req[source]);
    req[source] = parsed;
    next();
  } catch (err) {
    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new AppError(400, details[0]?.message || 'Validation error', details));
    }
    next(err);
  }
};

module.exports = { validate };
