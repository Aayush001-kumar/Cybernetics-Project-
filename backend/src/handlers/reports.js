const { ok, created } = require('../utils/response');
const { withErrorHandler } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');
const { withRateLimit } = require('../middleware/rateLimit');
const { parseJsonBody, paginationSchema } = require('../validators/common');
const { uploadUrlSchema } = require('../validators/reportValidator');
const reportService = require('../services/reportService');

function getOrigin(event) {
  return event?.headers?.origin || event?.headers?.Origin;
}

function getIp(event) {
  return event?.requestContext?.identity?.sourceIp || '';
}

const createUploadUrlHandler = withErrorHandler(
  requireAuth(
    withRateLimit('UPLOAD', async (event) => {
      const input = uploadUrlSchema.parse(parseJsonBody(event));
      const data = await reportService.createUploadUrl(event.user, input, getIp(event));
      return created(data, undefined, getOrigin(event));
    })
  )
);

const confirmUploadHandler = withErrorHandler(
  requireAuth(async (event) => {
    const reportId = event?.pathParameters?.reportId;
    const data = await reportService.confirmUpload(event.user, reportId, getIp(event));
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const getDownloadUrlHandler = withErrorHandler(
  requireAuth(async (event) => {
    const reportId = event?.pathParameters?.reportId;
    const data = await reportService.getDownloadUrl(event.user, reportId, getIp(event));
    return ok(data, undefined, 200, getOrigin(event));
  })
);

const listReportsHandler = withErrorHandler(
  requireAuth(async (event) => {
    const query = paginationSchema.parse(event?.queryStringParameters || {});
    const appointmentId = event?.queryStringParameters?.appointmentId;
    const res = await reportService.listReports(event.user, { ...query, appointmentId });
    return ok(res.items, { nextCursor: res.nextCursor }, 200, getOrigin(event));
  })
);

module.exports = {
  createUploadUrlHandler,
  confirmUploadHandler,
  getDownloadUrlHandler,
  listReportsHandler,
};
