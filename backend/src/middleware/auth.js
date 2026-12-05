const { CognitoJwtVerifier } = require('aws-jwt-verify');
const { getEnv } = require('../config/env');
const { ROLES } = require('../config/constants');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors');
const { recordAudit } = require('../repositories/auditRepository');

let cachedVerifier = null;

function getJwtVerifier() {
  if (!cachedVerifier) {
    const { cognitoUserPoolId, cognitoClientId } = getEnv();
    if (!cognitoUserPoolId || !cognitoClientId) {
      throw new UnauthorizedError('Cognito verifier is not configured');
    }
    cachedVerifier = CognitoJwtVerifier.create({
      userPoolId: cognitoUserPoolId,
      tokenUse: 'id',
      clientId: cognitoClientId,
    });
  }
  return cachedVerifier;
}

function extractBearerToken(event) {
  const authHeader =
    event?.headers?.authorization || event?.headers?.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

function resolvePrimaryRole(groups = []) {
  if (groups.includes(ROLES.ADMIN)) return ROLES.ADMIN;
  if (groups.includes(ROLES.DOCTOR)) return ROLES.DOCTOR;
  return ROLES.PATIENT;
}

/**
 * Verify Cognito ID JWT and attach event.user = { userId, email, name, roles, role }.
 */
function requireAuth(handler, verifierFn = null) {
  return async (event, context) => {
    const token = extractBearerToken(event);
    if (!token) {
      throw new UnauthorizedError('Missing Bearer token');
    }

    let payload;
    try {
      const verify = verifierFn || ((t) => getJwtVerifier().verify(t));
      payload = await verify(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }

    const groups = Array.isArray(payload['cognito:groups'])
      ? payload['cognito:groups']
      : [];

    event.user = {
      userId: payload.sub,
      email: (payload.email || '').toLowerCase(),
      name: payload.name || '',
      roles: groups,
      role: resolvePrimaryRole(groups),
    };

    return handler(event, context);
  };
}

/**
 * Enforce RBAC on authenticated routes and audit denied attempts.
 */
function requireRole(allowedRoles, handler, auditFn = recordAudit) {
  const allowed = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];

  return async (event, context) => {
    if (!event.user) {
      throw new UnauthorizedError();
    }

    const userRoles = event.user.roles.length > 0 ? event.user.roles : [event.user.role];
    const hasMatch = allowed.some((r) => userRoles.includes(r));

    if (!hasMatch) {
      const ip = event?.requestContext?.identity?.sourceIp || '';
      await auditFn({
        actorId: event.user.userId,
        actorRole: event.user.role,
        action: 'RBAC_DENIED',
        targetType: 'Route',
        targetId: event?.path || event?.resource || 'unknown',
        outcome: 'DENIED',
        metadata: { requiredRoles: allowed },
        ip,
      }).catch(() => {});

      throw new ForbiddenError('Insufficient permissions for this resource');
    }

    return handler(event, context);
  };
}

module.exports = {
  requireAuth,
  requireRole,
  extractBearerToken,
  resolvePrimaryRole,
};
