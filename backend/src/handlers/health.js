const { ok } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');

const baseHandler = async (event) => {
  const origin = event?.headers?.origin || event?.headers?.Origin;
  return ok(
    {
      service: 'carelink-api',
      status: 'healthy',
      timestamp: new Date().toISOString(),
    },
    undefined,
    200,
    origin
  );
};

module.exports = {
  handler: withErrorHandler(baseHandler),
};
