const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');
const { fail } = require('../utils/response');
const logger = require('../utils/logger');

/**
 * Wraps an API Gateway Lambda handler with centralized error translation and logging.
 */
function withErrorHandler(handler) {
  return async (event, context) => {
    const origin = event?.headers?.origin || event?.headers?.Origin;
    try {
      return await handler(event, context);
    } catch (err) {
      if (err instanceof ZodError) {
        return fail(
          {
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            message: 'Invalid request input',
            details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
          },
          origin
        );
      }

      if (err instanceof AppError) {
        if (err.statusCode >= 500) {
          logger.error('AppError', { code: err.code, message: err.message });
        }
        return fail(err, origin);
      }

      logger.error('Unhandled error', { name: err?.name, message: err?.message });
      return fail({ statusCode: 500, code: 'INTERNAL_ERROR' }, origin);
    }
  };
}

module.exports = { withErrorHandler };
