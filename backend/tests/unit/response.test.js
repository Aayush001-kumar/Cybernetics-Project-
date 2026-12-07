const { ok, created, fail, resolveAllowedOrigin } = require('../../src/utils/response');
const { ValidationError, ForbiddenError } = require('../../src/utils/errors');

describe('response utils', () => {
  test('ok returns 200 with standard envelope and security headers', () => {
    const res = ok({ id: '1' }, { total: 1 });
    expect(res.statusCode).toBe(200);
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(res.headers['X-Frame-Options']).toBe('DENY');
    const parsed = JSON.parse(res.body);
    expect(parsed).toEqual({ ok: true, data: { id: '1' }, meta: { total: 1 } });
  });

  test('created returns 201', () => {
    const res = created({ id: '2' });
    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.body)).toEqual({ ok: true, data: { id: '2' } });
  });

  test('fail masks 500 error message and surfaces 4xx details', () => {
    const r500 = fail(new Error('secret db string'));
    expect(r500.statusCode).toBe(500);
    expect(JSON.parse(r500.body)).toEqual({
      ok: false,
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });

    const r400 = fail(new ValidationError('Bad input', [{ path: 'email', message: 'Invalid' }]));
    expect(r400.statusCode).toBe(400);
    expect(JSON.parse(r400.body).error.details).toHaveLength(1);

    const r403 = fail(new ForbiddenError());
    expect(r403.statusCode).toBe(403);
  });

  test('resolveAllowedOrigin matches configured origin list', () => {
    process.env.ALLOWED_ORIGIN = 'https://carelink.amplify.app,http://localhost:3000';
    expect(resolveAllowedOrigin('https://carelink.amplify.app')).toBe('https://carelink.amplify.app');
    expect(resolveAllowedOrigin('http://localhost:3000')).toBe('http://localhost:3000');
    expect(resolveAllowedOrigin('https://evil.com')).toBe('https://carelink.amplify.app');
  });

  test('fail includes matching CORS headers on 401/403/429/500 responses', () => {
    process.env.ALLOWED_ORIGIN = 'https://carelink.amplify.app,http://localhost:3000';
    const errRes = fail(new ForbiddenError(), 'https://carelink.amplify.app');
    expect(errRes.statusCode).toBe(403);
    expect(errRes.headers['Access-Control-Allow-Origin']).toBe('https://carelink.amplify.app');
    const err500 = fail(new Error('boom'), 'http://localhost:3000');
    expect(err500.statusCode).toBe(500);
    expect(err500.headers['Access-Control-Allow-Origin']).toBe('http://localhost:3000');
  });
});
