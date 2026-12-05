const { RATE_LIMITS } = require('../config/constants');
const { RateLimitError } = require('../utils/errors');
const { incrementAndCheck } = require('../repositories/rateLimitRepository');

/**
 * Per-user / per-IP rate limiting middleware backed by DynamoDB TTL counters.
 */
function withRateLimit(scope, handler, checkFn = incrementAndCheck) {
  const policy = RATE_LIMITS[scope] || RATE_LIMITS.DEFAULT;

  return async (event, context) => {
    const sourceIp =
      event?.requestContext?.identity?.sourceIp ||
      event?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      'unknown';
    const identifier = event?.user?.userId || sourceIp;

    const { allowed } = await checkFn({
      scope,
      identifier,
      limit: policy.limit,
      windowSeconds: policy.windowSeconds,
    });

    if (!allowed) {
      throw new RateLimitError();
    }

    return handler(event, context);
  };
}

module.exports = { withRateLimit };
