const { z } = require('zod');
const { hasDangerousPayload } = require('../utils/sanitize');

/**
 * Reusable Zod string validator that rejects HTML/XSS/script injection payloads.
 */
function safeString({ min = 1, max = 500 } = {}) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((val) => !hasDangerousPayload(val), {
      message: 'Input contains disallowed HTML or script content',
    });
}

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(1024).optional(),
});

function parseJsonBody(event) {
  if (!event || !event.body) return {};
  if (typeof event.body === 'object') return event.body;
  try {
    return JSON.parse(event.body);
  } catch {
    const err = new Error('Malformed JSON request body');
    err.statusCode = 400;
    err.code = 'INVALID_JSON';
    throw err;
  }
}

module.exports = {
  safeString,
  paginationSchema,
  parseJsonBody,
};
