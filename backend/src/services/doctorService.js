const { v4: uuidv4 } = require('uuid');
const { ROLES } = require('../config/constants');
const { ForbiddenError, NotFoundError } = require('../utils/errors');
const doctorRepo = require('../repositories/doctorRepository');
const { recordAudit } = require('../repositories/auditRepository');

async function createDoctorProfile(actor, input, ip = '', deps = {}) {
  if (actor.role !== ROLES.ADMIN) {
    throw new ForbiddenError('Only admins can register doctors');
  }

  const now = new Date().toISOString();
  const doctorId = input.userId || uuidv4();
  const doctor = await (deps.putDoctor || doctorRepo.putDoctor)({
    doctorId,
    userId: doctorId,
    name: input.name,
    email: input.email.trim().toLowerCase(),
    specialty: input.specialty,
    qualification: input.qualification,
    experienceYears: input.experienceYears,
    consultationFeeInr: input.consultationFeeInr,
    bio: input.bio || '',
    clinicAddress: input.clinicAddress,
    active: input.active !== false,
    createdAt: now,
    updatedAt: now,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'DOCTOR_CREATE',
    targetType: 'Doctor',
    targetId: doctorId,
    outcome: 'SUCCESS',
    ip,
  });

  return doctor;
}

async function updateDoctorProfile(actor, doctorId, updates, ip = '', deps = {}) {
  const existing = await (deps.getDoctorById || doctorRepo.getDoctorById)(doctorId);
  if (!existing) {
    throw new NotFoundError('Doctor not found');
  }

  if (actor.role !== ROLES.ADMIN && actor.userId !== existing.userId) {
    throw new ForbiddenError('Doctors can only update their own profile');
  }

  const merged = await (deps.putDoctor || doctorRepo.putDoctor)({
    ...existing,
    ...updates,
    doctorId: existing.doctorId,
    userId: existing.userId,
    email: existing.email,
    updatedAt: new Date().toISOString(),
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'DOCTOR_UPDATE',
    targetType: 'Doctor',
    targetId: doctorId,
    outcome: 'SUCCESS',
    ip,
  });

  return merged;
}

async function getDoctorDetails(doctorId, deps = {}) {
  const doctor = await (deps.getDoctorById || doctorRepo.getDoctorById)(doctorId);
  if (!doctor) {
    throw new NotFoundError('Doctor not found');
  }
  const availability = await (deps.getAvailability || doctorRepo.getAvailability)(doctorId);
  return { doctor, availability };
}

async function searchDoctors(query, deps = {}) {
  return (deps.listDoctors || doctorRepo.listDoctors)(query);
}

async function setDoctorAvailability(actor, doctorId, { dayOrDate, slots }, ip = '', deps = {}) {
  const existing = await (deps.getDoctorById || doctorRepo.getDoctorById)(doctorId);
  if (!existing) {
    throw new NotFoundError('Doctor not found');
  }

  if (actor.role !== ROLES.ADMIN && actor.userId !== existing.userId) {
    throw new ForbiddenError('Cannot modify another doctor availability');
  }

  const avail = await (deps.setAvailability || doctorRepo.setAvailability)(
    doctorId,
    dayOrDate,
    slots
  );

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'DOCTOR_AVAILABILITY_SET',
    targetType: 'Availability',
    targetId: `${doctorId}#${dayOrDate}`,
    outcome: 'SUCCESS',
    ip,
  });

  return avail;
}

module.exports = {
  createDoctorProfile,
  updateDoctorProfile,
  getDoctorDetails,
  searchDoctors,
  setDoctorAvailability,
};
