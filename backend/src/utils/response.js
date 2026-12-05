const { getEnv } = require('../config/env');

/**
 * Resolve CORS origin safely against configured allowed origins (comma-separated).
 */
function resolveAllowedOrigin(requestOrigin) {
  const configured = (getEnv().allowedOrigin || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (configured.length === 0) {
    return 'http://localhost:3000';
  }
  if (requestOrigin && configured.includes(requestOrigin)) {
    return requestOrigin;
  }
  return configured[0];
}

/**
 * Standard security + CORS headers returned on every REST Lambda response.
 */
function buildHeaders(requestOrigin, extraHeaders = {}) {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': resolveAllowedOrigin(requestOrigin),
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Idempotency-Key',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
}

function ok(data, meta = undefined, statusCode = 200, requestOrigin = undefined) {
  const body = meta ? { ok: true, data, meta } : { ok: true, data };
  return {
    statusCode,
    headers: buildHeaders(requestOrigin),
    body: JSON.stringify(body),
  };
}

function created(data, meta = undefined, requestOrigin = undefined) {
  return ok(data, meta, 201, requestOrigin);
}

function fail(err, requestOrigin = undefined) {
  const statusCode = err && err.statusCode ? err.statusCode : 500;
  const code = err && err.code ? err.code : 'INTERNAL_ERROR';
  const message =
    statusCode >= 500
      ? 'Internal server error'
      : (err && err.message) || 'Request failed';

  const errorPayload = { code, message };
  if (err && err.details && statusCode < 500) {
    errorPayload.details = err.details;
  }

  return {
    statusCode,
    headers: buildHeaders(requestOrigin),
    body: JSON.stringify({ ok: false, error: errorPayload }),
  };
}

module.exports = {
  resolveAllowedOrigin,
  buildHeaders,
  ok,
  created,
  fail,
};
