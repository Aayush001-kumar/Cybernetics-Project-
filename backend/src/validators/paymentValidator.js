const { z } = require('zod');
const { safeString } = require('./common');

const createOrderSchema = z.object({
  appointmentId: z.string().trim().min(2).max(128),
});

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(4).max(128),
  razorpay_payment_id: z.string().trim().min(4).max(128),
  razorpay_signature: z.string().trim().min(16).max(256),
});

const recordFailureSchema = z.object({
  razorpay_order_id: z.string().trim().min(4).max(128),
  reason: safeString({ min: 2, max: 300 }),
});

const refundSchema = z.object({
  reason: safeString({ min: 2, max: 300 }),
  amountPaise: z.coerce.number().int().min(100).optional(),
});

module.exports = {
  createOrderSchema,
  verifyPaymentSchema,
  recordFailureSchema,
  refundSchema,
};
