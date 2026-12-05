const { ok, created } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { parseJsonBody } = require('../validators/common');
const { ROLES } = require('../config/constants');
const {
  createAppointmentSchema,
  updateAppointmentStatusSchema,
  listAppointmentsQuerySchema,
} = require('../validators/appointmentValidator');
const appointmentService = require('../services/appointmentService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

const createAppointmentHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.PATIENT, ROLES.ADMIN], async (event) => {
      const input = createAppointmentSchema.parse(parseJsonBody(event));
      const { appointment, deduplicated } = await appointmentService.bookAppointment(
        event.user,
        input,
        getIp(event)
      );
      if (deduplicated) {
        return ok(appointment, { deduplicated: true }, 200, getOrigin(event));
      }
      return created(appointment, undefined, getOrigin(event));
    })
  )
);

const listAppointmentsHandler = withErrorHandler(
  requireAuth(async (event) => {
    const query = listAppointmentsQuerySchema.parse(event?.queryStringParameters || {});
    const res = await appointmentService.listAppointments(event.user, query);
    return ok(res.items, { nextCursor: res.nextCursor, count: res.items.length }, 200, getOrigin(event));
  })
);

const getAppointmentHandler = withErrorHandler(
  requireAuth(async (event) => {
    const appointmentId = event?.pathParameters?.appointmentId;
    const appt = await appointmentService.getAppointment(event.user, appointmentId);
    return ok(appt, undefined, 200, getOrigin(event));
  })
);

const updateAppointmentStatusHandler = withErrorHandler(
  requireAuth(async (event) => {
    const appointmentId = event?.pathParameters?.appointmentId;
    const input = updateAppointmentStatusSchema.parse(parseJsonBody(event));
    const updated = await appointmentService.updateAppointmentStatus(
      event.user,
      appointmentId,
      input,
      getIp(event)
    );
    return ok(updated, undefined, 200, getOrigin(event));
  })
);

module.exports = {
  createAppointmentHandler,
  listAppointmentsHandler,
  getAppointmentHandler,
  updateAppointmentStatusHandler,
};
