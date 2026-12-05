const { CognitoJwtVerifier } = require('aws-jwt-verify');
const { getEnv } = require('../config/env');
const notifRepo = require('../repositories/notificationRepository');

let cachedVerifier = null;
function getVerifier() {
  if (!cachedVerifier) {
    const { cognitoUserPoolId, cognitoClientId } = getEnv();
    cachedVerifier = CognitoJwtVerifier.create({
      userPoolId: cognitoUserPoolId,
      tokenUse: 'id',
      clientId: cognitoClientId,
    });
  }
  return cachedVerifier;
}

async function connectHandler(event, deps = {}) {
  const connectionId = event?.requestContext?.connectionId;
  const token = event?.queryStringParameters?.token;

  if (!connectionId || !token) {
    return { statusCode: 401, body: 'Unauthorized' };
  }

  try {
    const verify = deps.verifyJwt || ((t) => getVerifier().verify(t));
    const payload = await verify(token);
    await (deps.putWsConnection || notifRepo.putWsConnection)({
      userId: payload.sub,
      connectionId,
    });
    return { statusCode: 200, body: 'Connected' };
  } catch {
    return { statusCode: 401, body: 'Unauthorized' };
  }
}

async function disconnectHandler(event, deps = {}) {
  const connectionId = event?.requestContext?.connectionId;
  if (connectionId) {
    await (deps.deleteWsConnection || notifRepo.deleteWsConnection)(connectionId).catch(() => {});
  }
  return { statusCode: 200, body: 'Disconnected' };
}

async function defaultHandler() {
  return { statusCode: 200, body: JSON.stringify({ ok: true, message: 'CareLink WS alive' }) };
}

module.exports = {
  connectHandler,
  disconnectHandler,
  defaultHandler,
};
