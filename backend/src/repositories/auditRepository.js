const { PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { v4: uuidv4 } = require('uuid');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { encodeCursor, decodeCursor } = require('../utils/pagination');
const { redact } = require('../utils/logger');

/**
 * Persist an immutable audit event in DynamoDB (who/what/when/outcome).
 */
async function recordAudit(
  { actorId = 'anonymous', actorRole = 'unknown', action, targetType, targetId = 'none', outcome = 'SUCCESS', metadata = {}, ip = '' },
  docClient = getDocClient()
) {
  const auditId = uuidv4();
  const createdAt = new Date().toISOString();
  const tableName = getEnv().tableName;

  const item = {
    PK: 'ENTITY#AUDIT',
    SK: `${createdAt}#${auditId}`,
    GSI1PK: `ACTOR#${actorId}#AUDIT`,
    GSI1SK: `${createdAt}#${auditId}`,
    GSI2PK: `TARGET#${targetId}#AUDIT`,
    GSI2SK: `${createdAt}#${auditId}`,
    entityType: 'AuditLog',
    auditId,
    actorId,
    actorRole,
    action,
    targetType,
    targetId,
    outcome,
    metadata: redact(metadata),
    ip,
    createdAt,
  };

  await docClient.send(
    new PutCommand({
      TableName: tableName,
      Item: item,
    })
  );

  return item;
}

/**
 * Query audit logs newest-first with optional actorId or targetId filter (no Scan).
 */
async function listAudits({ limit = 20, cursor, actorId, targetId } = {}, docClient = getDocClient()) {
  const tableName = getEnv().tableName;
  const exclusiveStartKey = decodeCursor(cursor);

  let params;
  if (actorId) {
    params = {
      TableName: tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `ACTOR#${actorId}#AUDIT` },
      ScanIndexForward: false,
      Limit: limit,
      ExclusiveStartKey: exclusiveStartKey,
    };
  } else if (targetId) {
    params = {
      TableName: tableName,
      IndexName: 'GSI2',
      KeyConditionExpression: 'GSI2PK = :pk',
      ExpressionAttributeValues: { ':pk': `TARGET#${targetId}#AUDIT` },
      ScanIndexForward: false,
      Limit: limit,
      ExclusiveStartKey: exclusiveStartKey,
    };
  } else {
    params = {
      TableName: tableName,
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'ENTITY#AUDIT' },
      ScanIndexForward: false,
      Limit: limit,
      ExclusiveStartKey: exclusiveStartKey,
    };
  }

  const result = await docClient.send(new QueryCommand(params));
  return {
    items: result.Items || [],
    nextCursor: encodeCursor(result.LastEvaluatedKey),
  };
}

module.exports = { recordAudit, listAudits };
