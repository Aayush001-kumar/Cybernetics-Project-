const { z } = require('zod');
const { APPOINTMENT_STATUS } = require('../config/constants');
const { safeString } = require('./common');

const UTC_ISO_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

const createAppointmentSchema = z.object({
  doctorId: z.string().trim().min(2).max(128),
  slotStartUtc: z
    .string()
    .trim()
    .regex(UTC_ISO_REGEX, 'slotStartUtc must be a UTC ISO-8601 timestamp ending in Z'),
  reason: safeString({ min: 3, max: 500 }),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

const updateAppointmentStatusSchema = z
  .object({
    status: z.enum([
      APPOINTMENT_STATUS.CONFIRMED,
      APPOINTMENT_STATUS.REJECTED,
      APPOINTMENT_STATUS.CANCELLED,
      APPOINTMENT_STATUS.COMPLETED,
      APPOINTMENT_STATUS.RESCHEDULED,
    ]),
    newSlotStartUtc: z
      .string()
      .trim()
      .regex(UTC_ISO_REGEX, 'newSlotStartUtc must be UTC ISO-8601 ending in Z')
      .optional(),
    notes: safeString({ min: 1, max: 500 }).optional(),
  })
  .refine(
    (data) => data.status !== APPOINTMENT_STATUS.RESCHEDULED || Boolean(data.newSlotStartUtc),
    { message: 'newSlotStartUtc is required when rescheduling', path: ['newSlotStartUtc'] }
  );

const listAppointmentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(1024).optional(),
  status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

module.exports = {
  createAppointmentSchema,
  updateAppointmentStatusSchema,
  listAppointmentsQuerySchema,
};
