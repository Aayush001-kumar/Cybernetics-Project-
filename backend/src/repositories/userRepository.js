const { GetCommand, PutCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { ROLES } = require('../config/constants');
const { encodeCursor, decodeCursor } = require('../utils/pagination');

async function getUserById(userId, docClient = getDocClient()) {
  const res = await docClient.send(
    new GetCommand({
      TableName: getEnv().tableName,
      Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
    })
  );
  return res?.Item || null;
}

async function getUserByEmail(email, docClient = getDocClient()) {
  const emailLower = email.trim().toLowerCase();
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `EMAIL#${emailLower}` },
      Limit: 1,
    })
  );
  return res?.Items?.[0] || null;
}

async function createUserIfAbsent(
  { userId, email, name, role = ROLES.PATIENT, phone = '' },
  docClient = getDocClient()
) {
  const emailLower = email.trim().toLowerCase();
  const now = new Date().toISOString();
  const item = {
    PK: `USER#${userId}`,
    SK: 'PROFILE',
    GSI1PK: `EMAIL#${emailLower}`,
    GSI1SK: `USER#${userId}`,
    GSI2PK: 'ENTITY#USER',
    GSI2SK: `${now}#${userId}`,
    entityType: 'User',
    userId,
    email: emailLower,
    name: name || emailLower.split('@')[0],
    role,
    phone,
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };

  try {
    await docClient.send(
      new PutCommand({
        TableName: getEnv().tableName,
        Item: item,
        ConditionExpression: 'attribute_not_exists(PK)',
      })
    );
    return item;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      return getUserById(userId, docClient);
    }
    throw err;
  }
}

async function getPatientProfile(userId, docClient = getDocClient()) {
  const res = await docClient.send(
    new GetCommand({
      TableName: getEnv().tableName,
      Key: { PK: `USER#${userId}`, SK: 'PATIENT_PROFILE' },
    })
  );
  return res?.Item || null;
}

async function upsertPatientProfile(userId, updates, docClient = getDocClient()) {
  const now = new Date().toISOString();
  const existing = await getPatientProfile(userId, docClient);
  const item = {
    PK: `USER#${userId}`,
    SK: 'PATIENT_PROFILE',
    entityType: 'PatientProfile',
    userId,
    dob: existing?.dob || '',
    gender: existing?.gender || '',
    bloodGroup: existing?.bloodGroup || '',
    allergies: existing?.allergies || '',
    emergencyContact: existing?.emergencyContact || '',
    notes: existing?.notes || '',
    ...updates,
    updatedAt: now,
  };

  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: item,
    })
  );
  return item;
}

async function updateUserRole(userId, role, docClient = getDocClient()) {
  const now = new Date().toISOString();
  const res = await docClient.send(
    new UpdateCommand({
      TableName: getEnv().tableName,
      Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
      UpdateExpression: 'SET #role = :role, #updatedAt = :updatedAt',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: { '#role': 'role', '#updatedAt': 'updatedAt' },
      ExpressionAttributeValues: { ':role': role, ':updatedAt': now },
      ReturnValues: 'ALL_NEW',
    })
  );
  return res.Attributes;
}

async function listUsers({ limit = 20, cursor, role } = {}, docClient = getDocClient()) {
  const params = {
    TableName: getEnv().tableName,
    IndexName: 'GSI2',
    KeyConditionExpression: 'GSI2PK = :pk',
    ExpressionAttributeValues: { ':pk': 'ENTITY#USER' },
    ScanIndexForward: false,
    Limit: limit,
    ExclusiveStartKey: decodeCursor(cursor),
  };

  if (role) {
    params.FilterExpression = '#role = :role';
    params.ExpressionAttributeNames = { '#role': 'role' };
    params.ExpressionAttributeValues[':role'] = role;
  }

  const res = await docClient.send(new QueryCommand(params));
  return {
    items: res.Items || [],
    nextCursor: encodeCursor(res.LastEvaluatedKey),
  };
}

module.exports = {
  getUserById,
  getUserByEmail,
  createUserIfAbsent,
  getPatientProfile,
  upsertPatientProfile,
  updateUserRole,
  listUsers,
};
