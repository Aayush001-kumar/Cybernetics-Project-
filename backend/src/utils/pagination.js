const { ValidationError } = require('./errors');

/**
 * Encode DynamoDB LastEvaluatedKey into an opaque URL-safe base64 cursor.
 */
function encodeCursor(lastEvaluatedKey) {
  if (!lastEvaluatedKey) return null;
  return Buffer.from(JSON.stringify(lastEvaluatedKey), 'utf8').toString('base64url');
}

/**
 * Decode an opaque cursor back into DynamoDB ExclusiveStartKey.
 */
function decodeCursor(cursor) {
  if (!cursor) return undefined;
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid cursor object');
    }
    return parsed;
  } catch {
    throw new ValidationError('Invalid pagination cursor');
  }
}

module.exports = { encodeCursor, decodeCursor };
