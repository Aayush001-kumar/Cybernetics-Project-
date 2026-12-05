const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} = require('@aws-sdk/client-apigatewaymanagementapi');
const { v4: uuidv4 } = require('uuid');
const { getEnv } = require('../config/env');
const { ForbiddenError, NotFoundError } = require('../utils/errors');
const logger = require('../utils/logger');
const notifRepo = require('../repositories/notificationRepository');

let cachedSes = null;
function getSesClient() {
  if (!cachedSes) {
    cachedSes = new SESClient({ region: getEnv().awsRegion });
  }
  return cachedSes;
}

let cachedApiMgmt = null;
function getWsManagementClient() {
  const endpoint = getEnv().wsEndpoint;
  if (!endpoint) return null;
  if (!cachedApiMgmt) {
    cachedApiMgmt = new ApiGatewayManagementApiClient({ endpoint });
  }
  return cachedApiMgmt;
}

async function sendEmailNotification({ toEmail, subject, textBody }, deps = {}) {
  const fromEmail = getEnv().sesFromEmail;
  if (!toEmail || !fromEmail) return { skipped: true };

  const ses = deps.sesClient || getSesClient();
  try {
    await ses.send(
      new SendEmailCommand({
        Source: fromEmail,
        Destination: { ToAddresses: [toEmail] },
        Message: {
          Subject: { Data: subject, Charset: 'UTF-8' },
          Body: { Text: { Data: textBody, Charset: 'UTF-8' } },
        },
      })
    );
    return { sent: true };
  } catch (err) {
    logger.warn('SES email delivery failed (possibly sandbox)', { message: err?.message });
    return { sent: false };
  }
}

async function pushRealtimeEvent(userId, eventPayload, deps = {}) {
  const wsClient = deps.wsClient || getWsManagementClient();
  if (!wsClient) return { pushed: 0 };

  const connections = await (
    deps.listUserWsConnections || notifRepo.listUserWsConnections
  )(userId);

  let pushed = 0;
  for (const conn of connections) {
    try {
      await wsClient.send(
        new PostToConnectionCommand({
          ConnectionId: conn.connectionId,
          Data: Buffer.from(JSON.stringify(eventPayload)),
        })
      );
      pushed += 1;
    } catch (err) {
      if (err?.$metadata?.httpStatusCode === 410 || err?.name === 'GoneException') {
        await (deps.deleteWsConnection || notifRepo.deleteWsConnection)(conn.connectionId).catch(
          () => {}
        );
      }
    }
  }
  return { pushed };
}

async function notifyUser(
  { userId, toEmail, type, title, message, relatedId, wsPayload },
  deps = {}
) {
  const now = new Date().toISOString();
  const notificationId = uuidv4();
  const notification = {
    PK: `USER#${userId}#NOTIFS`,
    SK: `${now}#${notificationId}`,
    GSI1PK: `NOTIF#${notificationId}`,
    GSI1SK: 'META',
    entityType: 'Notification',
    notificationId,
    userId,
    type,
    title,
    message,
    relatedId: relatedId || '',
    read: false,
    createdAt: now,
  };

  await (deps.putNotification || notifRepo.putNotification)(notification);

  if (toEmail) {
    await sendEmailNotification({ toEmail, subject: title, textBody: message }, deps);
  }

  // Push only minimal non-sensitive update over WebSocket; client refetches full resource.
  await pushRealtimeEvent(
    userId,
    wsPayload || { type, relatedId, ts: now },
    deps
  );

  return notification;
}

async function listMyNotifications(userId, query, deps = {}) {
  return (deps.listNotifications || notifRepo.listNotifications)(userId, query);
}

async function markAsRead(userId, notificationId, deps = {}) {
  const item = await (deps.getNotificationById || notifRepo.getNotificationById)(notificationId);
  if (!item) {
    throw new NotFoundError('Notification not found');
  }
  if (item.userId !== userId) {
    throw new ForbiddenError('Cannot modify another user notification');
  }
  return (deps.markNotificationRead || notifRepo.markNotificationRead)(item.PK, item.SK);
}

module.exports = {
  sendEmailNotification,
  pushRealtimeEvent,
  notifyUser,
  listMyNotifications,
  markAsRead,
};
