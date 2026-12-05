const { DeleteCommand, PutCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { encodeCursor, decodeCursor } = require('../utils/pagination');

async function putNotification(notification, docClient = getDocClient()) {
  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: notification,
    })
  );
  return notification;
}

async function listNotifications(
  userId,
  { limit = 20, cursor } = {},
  docClient = getDocClient()
) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': `USER#${userId}#NOTIFS` },
      ScanIndexForward: false,
      Limit: limit,
      ExclusiveStartKey: decodeCursor(cursor),
    })
  );
  return {
    items: res?.Items || [],
    nextCursor: encodeCursor(res?.LastEvaluatedKey),
  };
}

async function getNotificationById(notificationId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `NOTIF#${notificationId}` },
      Limit: 1,
    })
  );
  return res?.Items?.[0] || null;
}

async function markNotificationRead(pk, sk, docClient = getDocClient()) {
  const res = await docClient.send(
    new UpdateCommand({
      TableName: getEnv().tableName,
      Key: { PK: pk, SK: sk },
      UpdateExpression: 'SET #read = :true',
      ExpressionAttributeNames: { '#read': 'read' },
      ExpressionAttributeValues: { ':true': true },
      ReturnValues: 'ALL_NEW',
    })
  );
  return res.Attributes;
}

async function putWsConnection({ userId, connectionId }, docClient = getDocClient()) {
  const ttl = Math.floor(Date.now() / 1000) + 7200;
  const item = {
    PK: `WS#${userId}`,
    SK: `CONN#${connectionId}`,
    GSI1PK: `CONN#${connectionId}`,
    GSI1SK: 'META',
    entityType: 'WsConnection',
    userId,
    connectionId,
    ttl,
  };
  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: item,
    })
  );
  return item;
}

async function deleteWsConnection(connectionId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `CONN#${connectionId}` },
      Limit: 1,
    })
  );
  const item = res?.Items?.[0];
  if (!item) return false;

  await docClient.send(
    new DeleteCommand({
      TableName: getEnv().tableName,
      Key: { PK: item.PK, SK: item.SK },
    })
  );
  return true;
}

async function listUserWsConnections(userId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `WS#${userId}`,
        ':prefix': 'CONN#',
      },
    })
  );
  return res?.Items || [];
}

module.exports = {
  putNotification,
  listNotifications,
  getNotificationById,
  markNotificationRead,
  putWsConnection,
  deleteWsConnection,
  listUserWsConnections,
};
