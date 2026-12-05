const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { v4: uuidv4 } = require('uuid');
const { getEnv } = require('../config/env');
const {
  ALLOWED_REPORT_MIME_TYPES,
  MAX_REPORT_SIZE_BYTES,
  PRESIGNED_PUT_EXPIRES_SECONDS,
  PRESIGNED_GET_EXPIRES_SECONDS,
  REPORT_STATUS,
  ROLES,
} = require('../config/constants');
const { ForbiddenError, NotFoundError, ValidationError } = require('../utils/errors');
const appointmentRepo = require('../repositories/appointmentRepository');
const reportRepo = require('../repositories/reportRepository');
const { recordAudit } = require('../repositories/auditRepository');

let cachedS3Client = null;
function getS3Client() {
  if (!cachedS3Client) {
    cachedS3Client = new S3Client({ region: getEnv().awsRegion });
  }
  return cachedS3Client;
}

function sanitizeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

async function createUploadUrl(actor, input, ip = '', deps = {}) {
  const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(
    input.appointmentId
  );
  if (!appt) {
    throw new NotFoundError('Appointment not found');
  }

  const isParticipant = appt.patientId === actor.userId || appt.doctorId === actor.userId;
  if (actor.role !== ROLES.ADMIN && !isParticipant) {
    throw new ForbiddenError('Not authorized to upload reports for this appointment');
  }

  const reportId = uuidv4();
  const safeName = sanitizeFileName(input.fileName);
  const s3Key = `reports/${appt.patientId}/${appt.appointmentId}/${reportId}-${safeName}`;
  const now = new Date().toISOString();

  const report = {
    PK: `APPT#${appt.appointmentId}`,
    SK: `REPORT#${reportId}`,
    GSI1PK: `PATIENT#${appt.patientId}#REPORTS`,
    GSI1SK: `${now}#${reportId}`,
    GSI2PK: `REPORT#${reportId}`,
    GSI2SK: 'META',
    entityType: 'Report',
    reportId,
    appointmentId: appt.appointmentId,
    patientId: appt.patientId,
    doctorId: appt.doctorId,
    fileName: safeName,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    s3Key,
    status: REPORT_STATUS.PENDING_UPLOAD,
    uploadedBy: actor.userId,
    createdAt: now,
  };

  await (deps.putReport || reportRepo.putReport)(report);

  const s3 = deps.s3Client || getS3Client();
  const signFn = deps.getSignedUrl || getSignedUrl;
  const putCmd = new PutObjectCommand({
    Bucket: getEnv().reportsBucket,
    Key: s3Key,
    ContentType: input.contentType,
    ContentLength: input.sizeBytes,
  });

  const uploadUrl = await signFn(s3, putCmd, {
    expiresIn: PRESIGNED_PUT_EXPIRES_SECONDS,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'REPORT_UPLOAD_URL_ISSUED',
    targetType: 'Report',
    targetId: reportId,
    outcome: 'SUCCESS',
    metadata: { appointmentId: appt.appointmentId, contentType: input.contentType, sizeBytes: input.sizeBytes },
    ip,
  });

  return {
    reportId,
    s3Key,
    uploadUrl,
    expiresInSeconds: PRESIGNED_PUT_EXPIRES_SECONDS,
  };
}

async function confirmUpload(actor, reportId, ip = '', deps = {}) {
  const report = await (deps.getReportById || reportRepo.getReportById)(reportId);
  if (!report) {
    throw new NotFoundError('Report not found');
  }

  if (actor.role !== ROLES.ADMIN && report.uploadedBy !== actor.userId && report.patientId !== actor.userId) {
    throw new ForbiddenError('Not authorized to confirm this report');
  }

  const s3 = deps.s3Client || getS3Client();
  let head;
  try {
    head = await s3.send(
      new HeadObjectCommand({
        Bucket: getEnv().reportsBucket,
        Key: report.s3Key,
      })
    );
  } catch {
    throw new ValidationError('Uploaded file was not found in S3');
  }

  const actualSize = Number(head.ContentLength || 0);
  const actualType = head.ContentType || '';

  if (actualSize <= 0 || actualSize > MAX_REPORT_SIZE_BYTES) {
    throw new ValidationError('Uploaded file violates 5 MB size limit');
  }
  if (!ALLOWED_REPORT_MIME_TYPES.includes(actualType)) {
    throw new ValidationError('Uploaded file violates allowed MIME type policy');
  }

  const confirmed = await (deps.confirmReportAvailable || reportRepo.confirmReportAvailable)({
    appointmentId: report.appointmentId,
    reportId: report.reportId,
    sizeBytes: actualSize,
    contentType: actualType,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'REPORT_CONFIRMED',
    targetType: 'Report',
    targetId: reportId,
    outcome: 'SUCCESS',
    metadata: { sizeBytes: actualSize, contentType: actualType },
    ip,
  });

  return confirmed;
}

async function getDownloadUrl(actor, reportId, ip = '', deps = {}) {
  const report = await (deps.getReportById || reportRepo.getReportById)(reportId);
  if (!report) {
    throw new NotFoundError('Report not found');
  }
  if (report.status !== REPORT_STATUS.AVAILABLE) {
    throw new ValidationError('Report upload has not been confirmed yet');
  }

  // Admin gets metadata only (never pre-signed file URL); only patient owner or assigned doctor can download.
  if (actor.role === ROLES.ADMIN) {
    return {
      metadataOnly: true,
      report: {
        reportId: report.reportId,
        appointmentId: report.appointmentId,
        patientId: report.patientId,
        doctorId: report.doctorId,
        fileName: report.fileName,
        contentType: report.contentType,
        sizeBytes: report.sizeBytes,
        status: report.status,
      },
    };
  }

  const isAuthorized = report.patientId === actor.userId || report.doctorId === actor.userId;
  if (!isAuthorized) {
    throw new ForbiddenError('Not authorized to download this medical report');
  }

  const s3 = deps.s3Client || getS3Client();
  const signFn = deps.getSignedUrl || getSignedUrl;
  const getCmd = new GetObjectCommand({
    Bucket: getEnv().reportsBucket,
    Key: report.s3Key,
  });
  const downloadUrl = await signFn(s3, getCmd, {
    expiresIn: PRESIGNED_GET_EXPIRES_SECONDS,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'REPORT_DOWNLOAD_URL_ISSUED',
    targetType: 'Report',
    targetId: reportId,
    outcome: 'SUCCESS',
    ip,
  });

  return {
    metadataOnly: false,
    downloadUrl,
    expiresInSeconds: PRESIGNED_GET_EXPIRES_SECONDS,
    fileName: report.fileName,
    contentType: report.contentType,
  };
}

async function listReports(actor, { appointmentId, limit, cursor } = {}, deps = {}) {
  if (appointmentId) {
    const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(appointmentId);
    if (!appt) throw new NotFoundError('Appointment not found');
    if (
      actor.role !== ROLES.ADMIN &&
      appt.patientId !== actor.userId &&
      appt.doctorId !== actor.userId
    ) {
      throw new ForbiddenError('Not authorized to view reports for this appointment');
    }
    const items = await (deps.listReportsByAppointment || reportRepo.listReportsByAppointment)(
      appointmentId
    );
    return { items, nextCursor: null };
  }

  return (deps.listReportsByPatient || reportRepo.listReportsByPatient)(actor.userId, {
    limit,
    cursor,
  });
}

module.exports = {
  createUploadUrl,
  confirmUpload,
  getDownloadUrl,
  listReports,
};
