const { z } = require('zod');
const constants = require('../../src/config/constants');
const { getDocClient } = require('../../src/utils/dynamodb');
const logger = require('../../src/utils/logger');
const { hasDangerousPayload, escapeHtml, normalizeSearchQuery } = require('../../src/utils/sanitize');
const { handler: healthHandler } = require('../../src/handlers/health');
const { withErrorHandler } = require('../../src/middleware/errorHandler');
const { safeString, paginationSchema, parseJsonBody } = require('../../src/validators/common');
const {
  AppError,
  UnauthorizedError,
  NotFoundError,
  ConflictError,
  RateLimitError,
} = require('../../src/utils/errors');

describe('constants & dynamodb client', () => {
  test('exposes immutable domain constants', () => {
    expect(constants.ROLES.PATIENT).toBe('patient');
    expect(constants.MAX_REPORT_SIZE_BYTES).toBe(5 * 1024 * 1024);
    expect(constants.APPOINTMENT_TRANSITIONS.PENDING).toContain('CONFIRMED');
  });

  test('getDocClient returns cached singleton', () => {
    const c1 = getDocClient();
    const c2 = getDocClient();
    expect(c1).toBe(c2);
  });
});

describe('errors, logger & sanitize', () => {
  test('domain error classes set status and code', () => {
    expect(new UnauthorizedError().statusCode).toBe(401);
    expect(new NotFoundError().statusCode).toBe(404);
    expect(new ConflictError().statusCode).toBe(409);
    expect(new RateLimitError().statusCode).toBe(429);
    expect(new AppError('boom', 502, 'BAD_GATEWAY').statusCode).toBe(502);
  });

  test('logger info/warn/error redact sensitive fields', () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    logger.info('login', { password: '123', items: [{ otp: '456', id: 1 }] });
    logger.warn('rate', { token: 'jwt-val' });
    logger.error('fail', { secret: 'xyz' });

    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(errSpy).toHaveBeenCalledTimes(1);
    expect(logSpy.mock.calls[0][0]).toContain('[REDACTED]');
    expect(logSpy.mock.calls[0][0]).not.toContain('123');
    expect(errSpy.mock.calls[0][0]).toContain('[REDACTED]');

    logSpy.mockRestore();
    errSpy.mockRestore();
  });

  test('sanitize helpers handle non-strings and XSS vectors', () => {
    expect(hasDangerousPayload(null)).toBe(false);
    expect(hasDangerousPayload('<script>alert(1)</script>')).toBe(true);
    expect(hasDangerousPayload('<img src=x onerror=alert(1)>')).toBe(true);
    expect(hasDangerousPayload('javascript:alert(1)')).toBe(true);
    expect(hasDangerousPayload('Dr. Priya Sharma, MD')).toBe(false);
    expect(escapeHtml(123)).toBe(123);
    expect(escapeHtml(`"<b>hi</b>' &`)).toBe('&quot;&lt;b&gt;hi&lt;/b&gt;&#39; &amp;');
    expect(normalizeSearchQuery(null)).toBe('');
    expect(normalizeSearchQuery('  CardioLogy  ')).toBe('cardiology');
  });
});

describe('validators/common', () => {
  test('safeString rejects XSS and accepts valid text', () => {
    const schema = safeString({ min: 2, max: 50 });
    expect(schema.parse('  John Doe  ')).toBe('John Doe');
    expect(() => schema.parse('<script>x</script>')).toThrow();
  });

  test('paginationSchema applies defaults and bounds', () => {
    expect(paginationSchema.parse({})).toEqual({ limit: 20 });
    expect(paginationSchema.parse({ limit: '10', cursor: 'abc' })).toEqual({
      limit: 10,
      cursor: 'abc',
    });
  });

  test('parseJsonBody parses object, JSON string, empty, and throws on malformed JSON', () => {
    expect(parseJsonBody({})).toEqual({});
    expect(parseJsonBody({ body: { a: 1 } })).toEqual({ a: 1 });
    expect(parseJsonBody({ body: '{"ok":true}' })).toEqual({ ok: true });
    expect(() => parseJsonBody({ body: '{bad' })).toThrow('Malformed JSON request body');
  });
});

describe('health handler & errorHandler', () => {
  test('health handler returns 200 healthy', async () => {
    const res = await healthHandler({ headers: {} });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(body.data.status).toBe('healthy');
  });

  test('withErrorHandler maps ZodError, AppError 5xx, and unhandled errors', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const zodWrapped = withErrorHandler(async () => {
      z.object({ email: z.string().email() }).parse({ email: 'bad' });
    });
    const resZod = await zodWrapped({ headers: {} });
    expect(resZod.statusCode).toBe(400);

    const app500Wrapped = withErrorHandler(async () => {
      throw new AppError('downstream fail', 503, 'SERVICE_UNAVAILABLE');
    });
    const resApp500 = await app500Wrapped({ headers: {} });
    expect(resApp500.statusCode).toBe(503);

    const rawWrapped = withErrorHandler(async () => {
      throw new Error('unexpected crash');
    });
    const resRaw = await rawWrapped({ headers: {} });
    expect(resRaw.statusCode).toBe(500);

    errSpy.mockRestore();
  });
});
