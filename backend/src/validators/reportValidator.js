const { z } = require('zod');
const { ALLOWED_REPORT_MIME_TYPES, MAX_REPORT_SIZE_BYTES } = require('../config/constants');
const { safeString } = require('./common');

const uploadUrlSchema = z.object({
  appointmentId: z.string().trim().min(2).max(128),
  fileName: safeString({ min: 1, max: 180 }).refine(
    (name) => !name.includes('..') && !name.includes('/') && !name.includes('\\'),
    { message: 'Invalid fileName' }
  ),
  contentType: z.enum(ALLOWED_REPORT_MIME_TYPES, {
    errorMap: () => ({ message: 'Only PDF, JPG, and PNG files are allowed' }),
  }),
  sizeBytes: z.coerce
    .number()
    .int()
    .min(1, 'File cannot be empty')
    .max(MAX_REPORT_SIZE_BYTES, 'File size exceeds 5 MB limit'),
});

const medicationSchema = z.object({
  name: safeString({ min: 1, max: 120 }),
  dosage: safeString({ min: 1, max: 80 }),
  frequency: safeString({ min: 1, max: 80 }),
  duration: safeString({ min: 1, max: 80 }),
  instructions: safeString({ min: 0, max: 200 }).optional(),
});

const createPrescriptionSchema = z.object({
  appointmentId: z.string().trim().min(2).max(128),
  diagnosis: safeString({ min: 2, max: 300 }),
  medications: z.array(medicationSchema).min(1).max(20),
  notes: safeString({ min: 0, max: 1000 }).optional(),
  publish: z.boolean().optional().default(false),
});

const updatePrescriptionSchema = z.object({
  diagnosis: safeString({ min: 2, max: 300 }).optional(),
  medications: z.array(medicationSchema).min(1).max(20).optional(),
  notes: safeString({ min: 0, max: 1000 }).optional(),
  publish: z.boolean().optional(),
});

module.exports = {
  uploadUrlSchema,
  createPrescriptionSchema,
  updatePrescriptionSchema,
};
