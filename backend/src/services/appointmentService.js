const { v4: uuidv4 } = require('uuid');
const { APPOINTMENT_STATUS, ROLES } = require('../config/constants');
const { ForbiddenError, NotFoundError, ValidationError } = require('../utils/errors');
const { assertValidTransition, assertActorCanTransition } = require('../models/appointmentStates');
const doctorRepo = require('../repositories/doctorRepository');
const appointmentRepo = require('../repositories/appointmentRepository');
const { recordAudit } = require('../repositories/auditRepository');
const notificationService = require('../services/notificationService');

async function bookAppointment(actor, input, ip = '', deps = {}) {
  const doctor = await (deps.getDoctorById || doctorRepo.getDoctorById)(input.doctorId);
  if (!doctor || !doctor.active) {
    throw new NotFoundError('Doctor not found or inactive');
  }

  const slotTime = Date.parse(input.slotStartUtc);
  if (Number.isNaN(slotTime)) {
    throw new ValidationError('Invalid slotStartUtc');
  }

  const appointmentId = uuidv4();
  const now = new Date().toISOString();
  const slotDate = input.slotStartUtc.slice(0, 10);

  const appointment = {
    PK: `APPT#${appointmentId}`,
    SK: 'META',
    GSI1PK: `PATIENT#${actor.userId}#APPTS`,
    GSI1SK: `${input.slotStartUtc}#${appointmentId}`,
    GSI2PK: `DOCTOR#${doctor.doctorId}#APPTS`,
    GSI2SK: `${input.slotStartUtc}#${appointmentId}`,
    GSI3PK: 'ENTITY#APPT',
    GSI3SK: `${slotDate}#${appointmentId}`,
    entityType: 'Appointment',
    appointmentId,
    patientId: actor.userId,
    patientEmail: actor.email || '',
    patientName: actor.name || actor.email || 'Patient',
    doctorId: doctor.doctorId,
    doctorName: doctor.name,
    specialty: doctor.specialty,
    consultationFeeInr: doctor.consultationFeeInr,
    slotStartUtc: input.slotStartUtc,
    slotDate,
    status: APPOINTMENT_STATUS.PENDING,
    reason: input.reason,
    createdAt: now,
    updatedAt: now,
  };

  const result = await (deps.bookAppointmentAtomic || appointmentRepo.bookAppointmentAtomic)({
    appointment,
    idempotencyKey: input.idempotencyKey,
  });

  if (!result.deduplicated) {
    await (deps.recordAudit || recordAudit)({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'APPOINTMENT_BOOK',
      targetType: 'Appointment',
      targetId: appointmentId,
      outcome: 'SUCCESS',
      metadata: { doctorId: doctor.doctorId, slotStartUtc: input.slotStartUtc },
      ip,
    });

    await (deps.notifyUser || notificationService.notifyUser)({
      userId: doctor.userId || doctor.doctorId,
      toEmail: doctor.email,
      type: 'APPOINTMENT_BOOKED',
      title: 'New Appointment Request',
      message: `${appointment.patientName} requested an appointment on ${appointment.slotStartUtc}.`,
      relatedId: appointmentId,
      wsPayload: {
        type: 'APPOINTMENT_CREATED',
        appointmentId,
        status: appointment.status,
      },
    }).catch(() => {});
  }

  return result;
}

async function listAppointments(actor, query, deps = {}) {
  if (actor.role === ROLES.ADMIN) {
    return (deps.listAllAppointments || appointmentRepo.listAllAppointments)(query);
  }
  if (actor.role === ROLES.DOCTOR) {
    return (deps.listAppointmentsByDoctor || appointmentRepo.listAppointmentsByDoctor)(
      actor.userId,
      query
    );
  }
  return (deps.listAppointmentsByPatient || appointmentRepo.listAppointmentsByPatient)(
    actor.userId,
    query
  );
}

async function getAppointment(actor, appointmentId, deps = {}) {
  const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(appointmentId);
  if (!appt) {
    throw new NotFoundError('Appointment not found');
  }
  const isOwner = appt.patientId === actor.userId || appt.doctorId === actor.userId;
  if (actor.role !== ROLES.ADMIN && !isOwner) {
    throw new ForbiddenError('Not authorized to view this appointment');
  }
  return appt;
}

async function updateAppointmentStatus(actor, appointmentId, input, ip = '', deps = {}) {
  const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(appointmentId);
  if (!appt) {
    throw new NotFoundError('Appointment not found');
  }

  assertActorCanTransition(actor, appt, input.status);
  assertValidTransition(appt.status, input.status);

  const updated = await (
    deps.transitionAppointmentStatus || appointmentRepo.transitionAppointmentStatus
  )({
    appointment: appt,
    nextStatus: input.status,
    newSlotStartUtc: input.newSlotStartUtc,
    notes: input.notes,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: `APPOINTMENT_${input.status}`,
    targetType: 'Appointment',
    targetId: appointmentId,
    outcome: 'SUCCESS',
    metadata: { from: appt.status, to: input.status },
    ip,
  });

  if (deps.onStatusChanged) {
    await deps.onStatusChanged(updated).catch(() => {});
  }

  await (deps.notifyUser || notificationService.notifyUser)({
    userId: updated.patientId,
    toEmail: updated.patientEmail,
    type: 'APPOINTMENT_UPDATED',
    title: `Appointment ${updated.status}`,
    message: `Your appointment with ${updated.doctorName || 'Doctor'} is now ${updated.status}.`,
    relatedId: appointmentId,
    wsPayload: {
      type: 'APPOINTMENT_UPDATED',
      appointmentId,
      status: updated.status,
    },
  }).catch(() => {});

  return updated;
}

module.exports = {
  bookAppointment,
  listAppointments,
  getAppointment,
  updateAppointmentStatus,
};
