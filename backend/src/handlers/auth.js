const { ok, created } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');
const { withRateLimit } = require('../middleware/rateLimit');
const { parseJsonBody } = require('../validators/common');
const {
  registerSchema,
  confirmSignUpSchema,
  loginInitiateSchema,
  loginVerifySchema,
  refreshSchema,
  updateProfileSchema,
} = require('../validators/authValidator');
const authService = require('../services/authService');

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

const registerHandler = withErrorHandler(
  withRateLimit('AUTH', async (event) => {
    const input = registerSchema.parse(parseJsonBody(event));
    const data = await authService.registerPatient({ ...input, ip: getIp(event) });
    return created(data, undefined, getOrigin(event));
  })
);

const confirmSignUpHandler = withErrorHandler(
  withRateLimit('AUTH', async (event) => {
    const input = confirmSignUpSchema.parse(parseJsonBody(event));
    const data = await authService.confirmSignUp({ ...input, ip: getIp(event) });
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const loginInitiateHandler = withErrorHandler(
  withRateLimit('AUTH', async (event) => {
    const input = loginInitiateSchema.parse(parseJsonBody(event));
    const data = await authService.initiateEmailOtpLogin({ ...input, ip: getIp(event) });
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const loginVerifyHandler = withErrorHandler(
  withRateLimit('AUTH', async (event) => {
    const input = loginVerifySchema.parse(parseJsonBody(event));
    const data = await authService.verifyEmailOtpLogin({ ...input, ip: getIp(event) });
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const refreshHandler = withErrorHandler(
  withRateLimit('AUTH', async (event) => {
    const input = refreshSchema.parse(parseJsonBody(event));
    const data = await authService.refreshSession(input);
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const meHandler = withErrorHandler(
  requireAuth(async (event) => {
    const data = await authService.getCurrentProfile(event.user.userId);
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const updateProfileHandler = withErrorHandler(
  requireAuth(async (event) => {
    const updates = updateProfileSchema.parse(parseJsonBody(event));
    const data = await authService.updateCurrentProfile(
      event.user.userId,
      event.user.role,
      updates,
      getIp(event)
    );
    return ok(data, undefined, 200, getOrigin(event));
  })
);

module.exports = {
  registerHandler,
  confirmSignUpHandler,
  loginInitiateHandler,
  loginVerifyHandler,
  refreshHandler,
  meHandler,
  updateProfileHandler,
};
