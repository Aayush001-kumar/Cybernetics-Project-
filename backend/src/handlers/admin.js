const { z } = require('zod');
const { ok } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ROLES } = require('../config/constants');
const { paginationSchema, parseJsonBody } = require('../validators/common');
const { listAppointmentsQuerySchema } = require('../validators/appointmentValidator');
const adminService = require('../services/adminService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

const assignRoleSchema = z.object({
  role: z.enum([ROLES.PATIENT, ROLES.DOCTOR, ROLES.ADMIN]),
});

const listUsersHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const q = paginationSchema.parse(event?.queryStringParameters || {});
      const role = event?.queryStringParameters?.role;
      const res = await adminService.listUsers(event.user, { ...q, role });
      return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
    })
  )
);

const assignRoleHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const userId = event?.pathParameters?.userId;
      const { role } = assignRoleSchema.parse(parseJsonBody(event));
      const data = await adminService.assignUserRole(event.user, userId, role, getIp(event));
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

const listAuditLogsHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const q = paginationSchema.parse(event?.queryStringParameters || {});
      const actorId = event?.queryStringParameters?.actorId;
      const targetId = event?.queryStringParameters?.targetId;
      const res = await adminService.listAuditLogs(event.user, { ...q, actorId, targetId });
      return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
    })
  )
);

const listAppointmentsAdminHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const q = listAppointmentsQuerySchema.parse(event?.queryStringParameters || {});
      const res = await adminService.listAppointments(event.user, q);
      return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
    })
  )
);

const listPaymentsAdminHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const q = paginationSchema.parse(event?.queryStringParameters || {});
      const res = await adminService.listPayments(event.user, q);
      return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
    })
  )
);

const getAnalyticsHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const fromDate = event?.queryStringParameters?.fromDate;
      const toDate = event?.queryStringParameters?.toDate;
      const data = await adminService.getAnalytics(event.user, { fromDate, toDate });
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

module.exports = {
  listUsersHandler,
  assignRoleHandler,
  listAuditLogsHandler,
  listAppointmentsAdminHandler,
  listPaymentsAdminHandler,
  getAnalyticsHandler,
};
