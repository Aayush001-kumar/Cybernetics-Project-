const SENSITIVE_KEYS = new Set([
  'password',
  'otp',
  'code',
  'token',
  'accesstoken',
  'idtoken',
  'refreshtoken',
  'jwt',
  'authorization',
  'secret',
  'razorpay_signature',
  'x-razorpay-signature',
  'reportcontent',
  'keysecret',
]);

/**
 * Recursively redact sensitive keys so secrets/PII never reach CloudWatch Logs.
 */
function redact(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redact(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function log(level, message, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...redact(meta),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  redact,
  info: (msg, meta) => log('info', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  error: (msg, meta) => log('error', msg, meta),
};
