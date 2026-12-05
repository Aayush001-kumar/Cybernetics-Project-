const { z } = require('zod');
const { safeString } = require('./common');

const createDoctorSchema = z.object({
  userId: z.string().trim().min(3).max(128).optional(),
  name: safeString({ min: 2, max: 120 }),
  email: z.string().trim().email().max(254),
  specialty: safeString({ min: 2, max: 80 }),
  qualification: safeString({ min: 2, max: 120 }),
  experienceYears: z.coerce.number().int().min(0).max(70),
  consultationFeeInr: z.coerce.number().int().min(100).max(50000),
  bio: safeString({ min: 5, max: 1000 }).optional(),
  clinicAddress: safeString({ min: 5, max: 300 }),
  active: z.boolean().optional().default(true),
});

const updateDoctorSchema = createDoctorSchema.partial().omit({ userId: true, email: true });

const listDoctorsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(1024).optional(),
  specialty: safeString({ min: 1, max: 80 }).optional(),
  q: z.string().trim().max(100).optional(),
  minFee: z.coerce.number().int().min(0).optional(),
  maxFee: z.coerce.number().int().min(0).optional(),
  activeOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v !== 'false'),
});

const DAY_OR_DATE_REGEX = /^(MON|TUE|WED|THU|FRI|SAT|SUN|\d{4}-\d{2}-\d{2})$/;
const TIME_SLOT_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const setAvailabilitySchema = z.object({
  dayOrDate: z.string().trim().regex(DAY_OR_DATE_REGEX, 'Use weekday (MON..SUN) or YYYY-MM-DD'),
  slots: z
    .array(z.string().trim().regex(TIME_SLOT_REGEX, 'Slot must be HH:MM (24h UTC)'))
    .max(48),
});

module.exports = {
  createDoctorSchema,
  updateDoctorSchema,
  listDoctorsQuerySchema,
  setAvailabilitySchema,
};
