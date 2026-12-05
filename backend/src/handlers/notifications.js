const { ok } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');
const { paginationSchema } = require('../validators/common');
const notificationService = require('../services/notificationService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

const listNotificationsHandler = withErrorHandler(
  requireAuth(async (event) => {
    const query = paginationSchema.parse(event?.queryStringParameters || {});
    const res = await notificationService.listMyNotifications(event.user.userId, query);
    return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
  })
);

const markReadHandler = withErrorHandler(
  requireAuth(async (event) => {
    const notificationId = event?.pathParameters?.notificationId;
    const data = await notificationService.markAsRead(event.user.userId, notificationId);
    return ok(data, undefined, 200, getOrigin(event));
  })
);

module.exports = {
  listNotificationsHandler,
  markReadHandler,
};
