const { APPOINTMENT_TRANSITIONS, APPOINTMENT_STATUS, ROLES } = require('../config/constants');
const { ConflictError, ForbiddenError } = require('../utils/errors');

function assertValidTransition(currentStatus, nextStatus) {
  const allowedNext = APPOINTMENT_TRANSITIONS[currentStatus] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ConflictError(`Invalid status transition from ${currentStatus} to ${nextStatus}`);
  }
}

function assertActorCanTransition(actor, appointment, nextStatus) {
  if (actor.role === ROLES.ADMIN) {
    return;
  }

  if (actor.role === ROLES.DOCTOR && appointment.doctorId === actor.userId) {
    const doctorAllowed = [
      APPOINTMENT_STATUS.CONFIRMED,
      APPOINTMENT_STATUS.REJECTED,
      APPOINTMENT_STATUS.COMPLETED,
      APPOINTMENT_STATUS.CANCELLED,
      APPOINTMENT_STATUS.RESCHEDULED,
    ];
    if (doctorAllowed.includes(nextStatus)) return;
  }

  if (appointment.patientId === actor.userId && nextStatus === APPOINTMENT_STATUS.CANCELLED) {
    return;
  }

  throw new ForbiddenError('You are not permitted to perform this appointment transition');
}

module.exports = {
  assertValidTransition,
  assertActorCanTransition,
};
