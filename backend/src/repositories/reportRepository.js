const { PutCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { REPORT_STATUS } = require('../config/constants');
const { encodeCursor, decodeCursor } = require('../utils/pagination');

async function putReport(report, docClient = getDocClient()) {
  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: report,
    })
  );
  return report;
}

async function getReportById(reportId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI2',
      KeyConditionExpression: 'GSI2PK = :pk',
      ExpressionAttributeValues: { ':pk': `REPORT#${reportId}` },
      Limit: 1,
    })
  );
  return res?.Items?.[0] || null;
}

async function confirmReportAvailable(
  { appointmentId, reportId, sizeBytes, contentType },
  docClient = getDocClient()
) {
  const now = new Date().toISOString();
  const res = await docClient.send(
    new UpdateCommand({
      TableName: getEnv().tableName,
      Key: { PK: `APPT#${appointmentId}`, SK: `REPORT#${reportId}` },
      UpdateExpression:
        'SET #status = :avail, #size = :size, #ct = :ct, #confirmedAt = :now',
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: {
        '#status': 'status',
        '#size': 'sizeBytes',
        '#ct': 'contentType',
        '#confirmedAt': 'confirmedAt',
      },
      ExpressionAttributeValues: {
        ':avail': REPORT_STATUS.AVAILABLE,
        ':size': sizeBytes,
        ':ct': contentType,
        ':now': now,
      },
      ReturnValues: 'ALL_NEW',
    })
  );
  return res.Attributes;
}

async function listReportsByAppointment(appointmentId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `APPT#${appointmentId}`,
        ':prefix': 'REPORT#',
      },
    })
  );
  return res?.Items || [];
}

async function listReportsByPatient(
  patientId,
  { limit = 20, cursor } = {},
  docClient = getDocClient()
) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `PATIENT#${patientId}#REPORTS` },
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

async function putPrescription(prescription, docClient = getDocClient()) {
  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: prescription,
    })
  );
  return prescription;
}

async function getPrescriptionById(prescriptionId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI2',
      KeyConditionExpression: 'GSI2PK = :pk',
      ExpressionAttributeValues: { ':pk': `PRESC#${prescriptionId}` },
      Limit: 1,
    })
  );
  return res?.Items?.[0] || null;
}

async function listPrescriptionsByAppointment(appointmentId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `APPT#${appointmentId}`,
        ':prefix': 'PRESC#',
      },
    })
  );
  return res?.Items || [];
}

async function listPrescriptionsByPatient(
  patientId,
  { limit = 20, cursor } = {},
  docClient = getDocClient()
) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `PATIENT#${patientId}#PRESCS` },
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

module.exports = {
  putReport,
  getReportById,
  confirmReportAvailable,
  listReportsByAppointment,
  listReportsByPatient,
  putPrescription,
  getPrescriptionById,
  listPrescriptionsByAppointment,
  listPrescriptionsByPatient,
};
