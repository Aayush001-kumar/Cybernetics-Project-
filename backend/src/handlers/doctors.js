const { ok, created } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth, requireRole } = require('../middleware/auth');
const { parseJsonBody } = require('../validators/common');
const { ROLES } = require('../config/constants');
const {
  createDoctorSchema,
  updateDoctorSchema,
  listDoctorsQuerySchema,
  setAvailabilitySchema,
} = require('../validators/doctorValidator');
const doctorService = require('../services/doctorService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

const listDoctorsHandler = withErrorHandler(async (event) => {
  const query = listDoctorsQuerySchema.parse(event?.queryStringParameters || {});
  const result = await doctorService.searchDoctors(query);
  return ok(result.items, { nextCursor: result.nextCursor, count: result.items.length }, 200, getOrigin(event));
});

const getDoctorHandler = withErrorHandler(async (event) => {
  const doctorId = event?.pathParameters?.doctorId;
  const data = await doctorService.getDoctorDetails(doctorId);
  return ok(data, undefined, 200, getOrigin(event));
});

const createDoctorHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN], async (event) => {
      const input = createDoctorSchema.parse(parseJsonBody(event));
      const data = await doctorService.createDoctorProfile(event.user, input, getIp(event));
      return created(data, undefined, getOrigin(event));
    })
  )
);

const updateDoctorHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN, ROLES.DOCTOR], async (event) => {
      const doctorId = event?.pathParameters?.doctorId;
      const updates = updateDoctorSchema.parse(parseJsonBody(event));
      const data = await doctorService.updateDoctorProfile(
        event.user,
        doctorId,
        updates,
        getIp(event)
      );
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

const setAvailabilityHandler = withErrorHandler(
  requireAuth(
    requireRole([ROLES.ADMIN, ROLES.DOCTOR], async (event) => {
      const doctorId = event?.pathParameters?.doctorId;
      const input = setAvailabilitySchema.parse(parseJsonBody(event));
      const data = await doctorService.setDoctorAvailability(
        event.user,
        doctorId,
        input,
        getIp(event)
      );
      return ok(data, undefined, 200, getOrigin(event));
    })
  )
);

module.exports = {
  listDoctorsHandler,
  getDoctorHandler,
  createDoctorHandler,
  updateDoctorHandler,
  setAvailabilityHandler,
};
