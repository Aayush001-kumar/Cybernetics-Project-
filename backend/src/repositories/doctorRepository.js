const { GetCommand, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { encodeCursor, decodeCursor } = require('../utils/pagination');
const { normalizeSearchQuery } = require('../utils/sanitize');

function padFee(feeInr) {
  return String(Math.max(0, Math.floor(feeInr || 0))).padStart(7, '0');
}

async function putDoctor(doctor, docClient = getDocClient()) {
  const nameLower = doctor.name.trim().toLowerCase();
  const specialtyLower = doctor.specialty.trim().toLowerCase();
  const searchLower = `${nameLower} ${specialtyLower} ${(doctor.qualification || '').toLowerCase()} ${(doctor.clinicAddress || '').toLowerCase()}`;

  const item = {
    PK: `DOCTOR#${doctor.doctorId}`,
    SK: 'PROFILE',
    GSI1PK: 'ENTITY#DOCTOR',
    GSI1SK: `${nameLower}#${doctor.doctorId}`,
    GSI2PK: `SPECIALTY#${specialtyLower}`,
    GSI2SK: `${padFee(doctor.consultationFeeInr)}#${doctor.doctorId}`,
    entityType: 'Doctor',
    ...doctor,
    nameLower,
    specialtyLower,
    searchLower,
  };

  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: item,
    })
  );
  return item;
}

async function getDoctorById(doctorId, docClient = getDocClient()) {
  const res = await docClient.send(
    new GetCommand({
      TableName: getEnv().tableName,
      Key: { PK: `DOCTOR#${doctorId}`, SK: 'PROFILE' },
    })
  );
  return res?.Item || null;
}

/**
 * Query doctors via GSI1 (all) or GSI2 (by specialty), with safe bounded filter pagination.
 */
async function listDoctors(
  { limit = 20, cursor, specialty, q, minFee, maxFee, activeOnly = true } = {},
  docClient = getDocClient()
) {
  const tableName = getEnv().tableName;
  const search = normalizeSearchQuery(q);
  const specLower = specialty ? specialty.trim().toLowerCase() : '';

  const filterParts = [];
  const names = {};
  const values = {};

  if (specLower) {
    values[':pk'] = `SPECIALTY#${specLower}`;
  } else {
    values[':pk'] = 'ENTITY#DOCTOR';
  }

  if (activeOnly) {
    filterParts.push('#active = :active');
    names['#active'] = 'active';
    values[':active'] = true;
  }
  if (search) {
    filterParts.push('contains(#searchLower, :q)');
    names['#searchLower'] = 'searchLower';
    values[':q'] = search;
  }
  if (typeof minFee === 'number') {
    filterParts.push('#fee >= :minFee');
    names['#fee'] = 'consultationFeeInr';
    values[':minFee'] = minFee;
  }
  if (typeof maxFee === 'number') {
    filterParts.push('#fee <= :maxFee');
    names['#fee'] = 'consultationFeeInr';
    values[':fee'] = maxFee;
  }

  let exclusiveStartKey = decodeCursor(cursor);
  const collected = [];
  let pagesScanned = 0;

  do {
    const params = {
      TableName: tableName,
      IndexName: specLower ? 'GSI2' : 'GSI1',
      KeyConditionExpression: specLower ? 'GSI2PK = :pk' : 'GSI1PK = :pk',
      ExpressionAttributeValues: values,
      Limit: limit,
      ExclusiveStartKey: exclusiveStartKey,
    };

    if (filterParts.length > 0) {
      params.FilterExpression = filterParts.join(' AND ');
      params.ExpressionAttributeNames = names;
    }

    const res = await docClient.send(new QueryCommand(params));
    collected.push(...(res?.Items || []));
    exclusiveStartKey = res?.LastEvaluatedKey;
    pagesScanned += 1;
  } while (collected.length < limit && exclusiveStartKey && pagesScanned < 10);

  return {
    items: collected.slice(0, limit),
    nextCursor: encodeCursor(exclusiveStartKey),
  };
}

async function setAvailability(doctorId, dayOrDate, slots, docClient = getDocClient()) {
  const uniqueSorted = [...new Set(slots)].sort();
  const item = {
    PK: `DOCTOR#${doctorId}`,
    SK: `AVAIL#${dayOrDate}`,
    entityType: 'Availability',
    doctorId,
    dayOrDate,
    slots: uniqueSorted,
    updatedAt: new Date().toISOString(),
  };

  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: item,
    })
  );
  return item;
}

async function getAvailability(doctorId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `DOCTOR#${doctorId}`,
        ':prefix': 'AVAIL#',
      },
    })
  );
  return res?.Items || [];
}

module.exports = {
  putDoctor,
  getDoctorById,
  listDoctors,
  setAvailability,
  getAvailability,
};
