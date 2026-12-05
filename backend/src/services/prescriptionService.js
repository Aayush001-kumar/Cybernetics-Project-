const { v4: uuidv4 } = require('uuid');
const { PRESCRIPTION_STATUS, ROLES } = require('../config/constants');
const { ConflictError, ForbiddenError, NotFoundError } = require('../utils/errors');
const appointmentRepo = require('../repositories/appointmentRepository');
const reportRepo = require('../repositories/reportRepository');
const { recordAudit } = require('../repositories/auditRepository');

async function createPrescription(actor, input, ip = '', deps = {}) {
  if (actor.role !== ROLES.DOCTOR && actor.role !== ROLES.ADMIN) {
    throw new ForbiddenError('Only doctors can create prescriptions');
  }

  const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(
    input.appointmentId
  );
  if (!appt) {
    throw new NotFoundError('Appointment not found');
  }
  if (actor.role === ROLES.DOCTOR && appt.doctorId !== actor.userId) {
    throw new ForbiddenError('You can only prescribe for your own appointments');
  }

  const now = new Date().toISOString();
  const prescriptionId = uuidv4();
  const status = input.publish ? PRESCRIPTION_STATUS.PUBLISHED : PRESCRIPTION_STATUS.DRAFT;

  const item = {
    PK: `APPT#${appt.appointmentId}`,
    SK: `PRESC#${prescriptionId}`,
    GSI1PK: `PATIENT#${appt.patientId}#PRESCS`,
    GSI1SK: `${now}#${prescriptionId}`,
    GSI2PK: `PRESC#${prescriptionId}`,
    GSI2SK: 'META',
    entityType: 'Prescription',
    prescriptionId,
    appointmentId: appt.appointmentId,
    doctorId: appt.doctorId,
    doctorName: appt.doctorName || '',
    patientId: appt.patientId,
    diagnosis: input.diagnosis,
    medications: input.medications,
    notes: input.notes || '',
    status,
    createdAt: now,
    updatedAt: now,
    ...(status === PRESCRIPTION_STATUS.PUBLISHED ? { publishedAt: now } : {}),
  };

  await (deps.putPrescription || reportRepo.putPrescription)(item);
  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: `PRESCRIPTION_CREATE_${status}`,
    targetType: 'Prescription',
    targetId: prescriptionId,
    outcome: 'SUCCESS',
    ip,
  });

  return item;
}

async function updatePrescription(actor, prescriptionId, updates, ip = '', deps = {}) {
  const existing = await (deps.getPrescriptionById || reportRepo.getPrescriptionById)(
    prescriptionId
  );
  if (!existing) {
    throw new NotFoundError('Prescription not found');
  }

  if (actor.role !== ROLES.ADMIN && existing.doctorId !== actor.userId) {
    throw new ForbiddenError('Only the authoring doctor can update this prescription');
  }

  if (existing.status === PRESCRIPTION_STATUS.PUBLISHED) {
    throw new ConflictError('Published prescriptions are immutable');
  }

  const now = new Date().toISOString();
  const nextStatus = updates.publish ? PRESCRIPTION_STATUS.PUBLISHED : existing.status;

  const updated = {
    ...existing,
    diagnosis: updates.diagnosis ?? existing.diagnosis,
    medications: updates.medications ?? existing.medications,
    notes: updates.notes ?? existing.notes,
    status: nextStatus,
    updatedAt: now,
    ...(nextStatus === PRESCRIPTION_STATUS.PUBLISHED ? { publishedAt: now } : {}),
  };

  await (deps.putPrescription || reportRepo.putPrescription)(updated);
  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: `PRESCRIPTION_UPDATE_${nextStatus}`,
    targetType: 'Prescription',
    targetId: prescriptionId,
    outcome: 'SUCCESS',
    ip,
  });

  return updated;
}

async function listPrescriptions(actor, { appointmentId, limit, cursor } = {}, deps = {}) {
  if (appointmentId) {
    const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(appointmentId);
    if (!appt) throw new NotFoundError('Appointment not found');
    if (
      actor.role !== ROLES.ADMIN &&
      appt.patientId !== actor.userId &&
      appt.doctorId !== actor.userId
    ) {
      throw new ForbiddenError('Not authorized to view prescriptions for this appointment');
    }
    const items = await (
      deps.listPrescriptionsByAppointment || reportRepo.listPrescriptionsByAppointment
    )(appointmentId);

    // Patients only see PUBLISHED prescriptions; doctors/admins see drafts too.
    const visible =
      actor.role === ROLES.PATIENT
        ? items.filter((p) => p.status === PRESCRIPTION_STATUS.PUBLISHED)
        : items;
    return { items: visible, nextCursor: null };
  }

  const res = await (deps.listPrescriptionsByPatient || reportRepo.listPrescriptionsByPatient)(
    actor.userId,
    { limit, cursor }
  );
  return {
    items: res.items.filter((p) => p.status === PRESCRIPTION_STATUS.PUBLISHED),
    nextCursor: res.nextCursor,
  };
}

module.exports = {
  createPrescription,
  updatePrescription,
  listPrescriptions,
};
