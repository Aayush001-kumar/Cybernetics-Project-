const { ok, created } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { ROLES } = require('../config/constants');
const { parseJsonBody, paginationSchema } = require('../validators/common');
const {
  createPrescriptionSchema,
  updatePrescriptionSchema,
} = require('../validators/reportValidator');
const prescriptionService = require('../services/prescriptionService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

const createPrescriptionHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.DOCTOR, ROLES.ADMIN], async (event) => {
      const input = createPrescriptionSchema.parse(parseJsonBody(event));
      const data = await prescriptionService.createPrescription(
        event.user,
        input,
        getIp(event)
      );
      return created(data, undefined, getOrigin(event));
    })
  )
);

const updatePrescriptionHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.DOCTOR, ROLES.ADMIN], async (event) => {
      const prescriptionId = event?.pathParameters?.prescriptionId;
      const updates = updatePrescriptionSchema.parse(parseJsonBody(event));
      const data = await prescriptionService.updatePrescription(
        event.user,
        prescriptionId,
        updates,
        getIp(event)
      );
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

const listPrescriptionsHandler = withErrorHandler(
  requireAuth(async (event) => {
    const query = paginationSchema.parse(event?.queryStringParameters || {});
    const appointmentId = event?.queryStringParameters?.appointmentId;
    const res = await prescriptionService.listPrescriptions(event.user, {
      ...query,
      appointmentId,
    });
    return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
  })
);

module.exports = {
  createPrescriptionHandler,
  updatePrescriptionHandler,
  listPrescriptionsHandler,
};
