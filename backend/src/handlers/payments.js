const { ok, created } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { withRateLimit } = require('../middleware/rateLimit');
const { ROLES } = require('../config/constants');
const { parseJsonBody, paginationSchema } = require('../validators/common');
const {
  createOrderSchema,
  verifyPaymentSchema,
  recordFailureSchema,
  refundSchema,
} = require('../validators/paymentValidator');
const paymentService = require('../services/paymentService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

const createOrderHandler = withErrorHandler(
  requireAuth(
    withRateLimit('PAYMENT', async (event) => {
      const input = createOrderSchema.parse(parseJsonBody(event));
      const data = await paymentService.createOrder(event.user, input, getIp(event));
      return created(data, undefined, getOrigin(event));
    })
  )
);

const verifyPaymentHandler = withErrorHandler(
  requireAuth(
    withRateLimit('PAYMENT', async (event) => {
      const input = verifyPaymentSchema.parse(parseJsonBody(event));
      const data = await paymentService.verifyPayment(event.user, input, getIp(event));
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

const recordFailureHandler = withErrorHandler(
  requireAuth(async (event) => {
    const input = recordFailureSchema.parse(parseJsonBody(event));
    const data = await paymentService.recordPaymentFailure(event.user, input, getIp(event));
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const webhookHandler = withErrorHandler(async (event) => {
  const rawBody = typeof event.body === 'string' ? event.body : JSON.stringify(event.body || {});
  const signature =
    event?.headers?.['x-razorpay-signature'] ||
    event?.headers?.['X-Razorpay-Signature'] ||
    '';
  const eventId =
    event?.headers?.['x-razorpay-event-id'] ||
    event?.headers?.['X-Razorpay-Event-Id'] ||
    '';
  const data = await paymentService.handleWebhook(
    { rawBody, signature, eventId },
    getIp(event)
  );
  return ok(data, undefined, 200, getOrigin(event));
});

const refundHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const paymentId = event?.pathParameters?.paymentId;
      const input = refundSchema.parse(parseJsonBody(event));
      const data = await paymentService.refundPayment(
        event.user,
        paymentId,
        input,
        getIp(event)
      );
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

const listPaymentsHandler = withErrorHandler(
  requireAuth(async (event) => {
    const query = paginationSchema.parse(event?.queryStringParameters || {});
    const res = await paymentService.listPayments(event.user, query);
    return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
  })
);

module.exports = {
  createOrderHandler,
  verifyPaymentHandler,
  recordFailureHandler,
  webhookHandler,
  refundHandler,
  listPaymentsHandler,
};
