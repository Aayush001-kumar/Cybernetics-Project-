const {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { encodeCursor, decodeCursor } = require('../utils/pagination');

async function putPayment(payment, docClient = getDocClient()) {
  const tableName = getEnv().tableName;
  await docClient.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Put: {
            TableName: tableName,
            Item: payment,
          },
        },
        {
          Put: {
            TableName: tableName,
            Item: {
              PK: `PAYMENT_LOOKUP#${payment.paymentId}`,
              SK: 'META',
              entityType: 'PaymentLookup',
              paymentId: payment.paymentId,
              appointmentId: payment.appointmentId,
            },
          },
        },
      ],
    })
  );
  return payment;
}

async function getPaymentById(paymentId, docClient = getDocClient()) {
  const tableName = getEnv().tableName;
  const lookup = await docClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { PK: `PAYMENT_LOOKUP#${paymentId}`, SK: 'META' },
    })
  );
  if (!lookup?.Item?.appointmentId) return null;

  const res = await docClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { PK: `APPT#${lookup.Item.appointmentId}`, SK: `PAYMENT#${paymentId}` },
    })
  );
  return res?.Item || null;
}

async function getPaymentByOrderId(razorpayOrderId, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI2',
      KeyConditionExpression: 'GSI2PK = :pk',
      ExpressionAttributeValues: { ':pk': `RZP_ORDER#${razorpayOrderId}` },
      Limit: 1,
    })
  );
  return res?.Items?.[0] || null;
}

async function updatePaymentStatus(
  { appointmentId, paymentId, status, razorpayPaymentId, failureReason },
  docClient = getDocClient()
) {
  const now = new Date().toISOString();
  const sets = ['#status = :status', '#updatedAt = :now'];
  const names = { '#status': 'status', '#updatedAt': 'updatedAt' };
  const values = { ':status': status, ':now': now };

  if (razorpayPaymentId) {
    sets.push('#rzpPayId = :rzpPayId');
    names['#rzpPayId'] = 'razorpayPaymentId';
    values[':rzpPayId'] = razorpayPaymentId;
  }
  if (failureReason) {
    sets.push('#reason = :reason');
    names['#reason'] = 'failureReason';
    values[':reason'] = failureReason;
  }

  const res = await docClient.send(
    new UpdateCommand({
      TableName: getEnv().tableName,
      Key: { PK: `APPT#${appointmentId}`, SK: `PAYMENT#${paymentId}` },
      UpdateExpression: `SET ${sets.join(', ')}`,
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: 'ALL_NEW',
    })
  );
  return res.Attributes;
}

async function putRefund(refund, docClient = getDocClient()) {
  await docClient.send(
    new PutCommand({
      TableName: getEnv().tableName,
      Item: refund,
    })
  );
  return refund;
}

async function claimWebhookIdempotency(eventId, docClient = getDocClient()) {
  try {
    await docClient.send(
      new PutCommand({
        TableName: getEnv().tableName,
        Item: {
          PK: `IDEMPOTENCY#RZP#${eventId}`,
          SK: 'META',
          entityType: 'WebhookEvent',
          eventId,
          ttl: Math.floor(Date.now() / 1000) + 7 * 86400,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      })
    );
    return true;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      return false;
    }
    throw err;
  }
}

async function listPaymentsByPatient(
  patientId,
  { limit = 20, cursor } = {},
  docClient = getDocClient()
) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk',
      ExpressionAttributeValues: { ':pk': `PATIENT#${patientId}#PAYMENTS` },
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

async function listAllPayments({ limit = 20, cursor } = {}, docClient = getDocClient()) {
  const res = await docClient.send(
    new QueryCommand({
      TableName: getEnv().tableName,
      IndexName: 'GSI3',
      KeyConditionExpression: 'GSI3PK = :pk',
      ExpressionAttributeValues: { ':pk': 'ENTITY#PAYMENT' },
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
  putPayment,
  getPaymentById,
  getPaymentByOrderId,
  updatePaymentStatus,
  putRefund,
  claimWebhookIdempotency,
  listPaymentsByPatient,
  listAllPayments,
};
