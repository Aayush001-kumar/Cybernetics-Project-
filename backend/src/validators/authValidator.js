const { z } = require('zod');
const { safeString } = require('./common');

const registerSchema = z.object({
  name: safeString({ min: 2, max: 100 }),
  email: z.string().trim().email().max(254),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/, 'Must include an uppercase letter')
    .regex(/[a-z]/, 'Must include a lowercase letter')
    .regex(/[0-9]/, 'Must include a number'),
  phone: safeString({ min: 7, max: 20 }).optional(),
});

const confirmSignUpSchema = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
});

const loginInitiateSchema = z.object({
  email: z.string().trim().email().max(254),
});

const loginVerifySchema = z.object({
  email: z.string().trim().email().max(254),
  session: z.string().min(10).max(4096),
  code: z.string().trim().regex(/^\d{6,8}$/, 'OTP code must be 6-8 digits'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10).max(4096),
});

const updateProfileSchema = z.object({
  dob: safeString({ min: 4, max: 20 }).optional(),
  gender: z.enum(['male', 'female', 'other', '']).optional(),
  bloodGroup: safeString({ min: 1, max: 10 }).optional(),
  allergies: safeString({ min: 0, max: 300 }).optional(),
  emergencyContact: safeString({ min: 0, max: 100 }).optional(),
  notes: safeString({ min: 0, max: 1000 }).optional(),
});

module.exports = {
  registerSchema,
  confirmSignUpSchema,
  loginInitiateSchema,
  loginVerifySchema,
  refreshSchema,
  updateProfileSchema,
};
