const { GetCommand, QueryCommand, TransactWriteCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { APPOINTMENT_STATUS } = require('../config/constants');
const { ConflictError } = require('../utils/errors');
const { encodeCursor, decodeCursor } = require('../utils/pagination');

async function getAppointmentById(appointmentId, docClient = getDocClient()) {
  const res = await docClient.send(
    new GetCommand({
      TableName: getEnv().tableName,
      Key: { PK: `APPT#${appointmentId}`, SK: 'META' },
    })
  );
  return res?.Item || null;
}

async function getIdempotencyRecord(key, docClient = getDocClient()) {
  const res = await docClient.send(
    new GetCommand({
      TableName: getEnv().tableName,
      Key: { PK: `IDEMPOTENCY#${key}`, SK: 'META' },
    })
  );
  return res?.Item || null;
}

/**
 * Atomically create Appointment + SlotLock (+ optional Idempotency record).
 */
async function bookAppointmentAtomic(
  { appointment, idempotencyKey },
  docClient = getDocClient()
) {
  const tableName = getEnv().tableName;
  const transactItems = [
    {
      Put: {
        TableName: tableName,
        Item: appointment,
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    },
    {
      Put: {
        TableName: tableName,
        Item: {
          PK: `SLOT#${appointment.doctorId}#${appointment.slotStartUtc}`,
          SK: 'LOCK',
          entityType: 'SlotLock',
          appointmentId: appointment.appointmentId,
          doctorId: appointment.doctorId,
          slotStartUtc: appointment.slotStartUtc,
          createdAt: appointment.createdAt,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    },
  ];

  if (idempotencyKey) {
    transactItems.push({
      Put: {
        TableName: tableName,
        Item: {
          PK: `IDEMPOTENCY#${idempotencyKey}`,
          SK: 'META',
          entityType: 'Idempotency',
          appointmentId: appointment.appointmentId,
          ttl: Math.floor(Date.now() / 1000) + 7 * 86400,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      },
    });
  }

  try {
    await docClient.send(new TransactWriteCommand({ TransactItems: transactItems }));
    return { appointment, deduplicated: false };
  } catch (err) {
    if (err.name === 'TransactionCanceledException') {
      if (idempotencyKey) {
        const existingIdem = await getIdempotencyRecord(idempotencyKey, docClient);
        if (existingIdem?.appointmentId) {
          const existingAppt = await getAppointmentById(existingIdem.appointmentId, docClient);
          if (existingAppt) {
            return { appointment: existingAppt, deduplicated: true };
          }
        }
      }
      throw new ConflictError('Selected slot is already booked');
    }
    throw err;
  }
}

/**
 * Atomically transition appointment status and release/swap SlotLock.
 */
async function transitionAppointmentStatus(
  { appointment, nextStatus, newSlotStartUtc, notes },
  docClient = getDocClient()
) {
  const tableName = getEnv().tableName;
  const now = new Date().toISOString();
  const targetSlot = newSlotStartUtc || appointment.slotStartUtc;
  const targetDate = targetSlot.slice(0, 10);

  const transactItems = [
    {
      Update: {
        TableName: tableName,
        Key: { PK: `APPT#${appointment.appointmentId}`, SK: 'META' },
        UpdateExpression:
          'SET #status = :nextStatus, #slotStartUtc = :slot, #slotDate = :slotDate, #gsi1sk = :gsi1sk, #gsi2sk = :gsi2sk, #gsi3sk = :gsi3sk, #updatedAt = :now' +
          (notes ? ', #notes = :notes' : ''),
        ConditionExpression: '#status = :expectedStatus',
        ExpressionAttributeNames: {
          '#status': 'status',
          '#slotStartUtc': 'slotStartUtc',
          '#slotDate': 'slotDate',
          '#gsi1sk': 'GSI1SK',
          '#gsi2sk': 'GSI2SK',
          '#gsi3sk': 'GSI3SK',
          '#updatedAt': 'updatedAt',
          ...(notes ? { '#notes': 'notes' } : {}),
        },
        ExpressionAttributeValues: {
          ':nextStatus': nextStatus,
          ':expectedStatus': appointment.status,
          ':slot': targetSlot,
          ':slotDate': targetDate,
          ':gsi1sk': `${targetSlot}#${appointment.appointmentId}`,
          ':gsi2sk': `${targetSlot}#${appointment.appointmentId}`,
          ':gsi3sk': `${targetDate}#${appointment.appointmentId}`,
          ':now': now,
          ...(notes ? { ':notes': notes } : {}),
        },
      },
    },
  ];

  if (
    nextStatus === APPOINTMENT_STATUS.CANCELLED ||
    nextStatus === APPOINTMENT_STATUS.REJECTED
  ) {
    transactItems.push({
      Delete: {
        TableName: tableName,
        Key: {
          PK: `SLOT#${appointment.doctorId}#${appointment.slotStartUtc}`,
          SK: 'LOCK',
        },
      },
    });
  } else if (nextStatus === APPOINTMENT_STATUS.RESCHEDULED && newSlotStartUtc) {
    transactItems.push(
      {
        Delete: {
          TableName: tableName,
          Key: {
            PK: `SLOT#${appointment.doctorId}#${appointment.slotStartUtc}`,
            SK: 'LOCK',
          },
        },
      },
      {
        Put: {
          TableName: tableName,
          Item: {
            PK: `SLOT#${appointment.doctorId}#${newSlotStartUtc}`,
            SK: 'LOCK',
            entityType: 'SlotLock',
            appointmentId: appointment.appointmentId,
            doctorId: appointment.doctorId,
            slotStartUtc: newSlotStartUtc,
            createdAt: now,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        },
      }
    );
  }

  try {
    await docClient.send(new TransactWriteCommand({ TransactItems: transactItems }));
    return {
      ...appointment,
      status: nextStatus,
      slotStartUtc: targetSlot,
      slotDate: targetDate,
      updatedAt: now,
      ...(notes ? { notes } : {}),
    };
  } catch (err) {
    if (err.name === 'TransactionCanceledException') {
      throw new ConflictError('Appointment state changed or target slot is unavailable');
    }
    throw err;
  }
}

async function queryAppointmentsByIndex(
  { indexName, pkAttr, pkVal, skAttr, fromDate, toDate, status, limit = 20, cursor },
  docClient = getDocClient()
) {
  const names = {};
  const values = { ':pk': pkVal };
  let keyExpr = `${pkAttr} = :pk`;

  if (skAttr && fromDate && toDate) {
    keyExpr += ` AND ${skAttr} BETWEEN :from AND :to`;
    values[':from'] = `${fromDate}#`;
    values[':to'] = `${toDate}~`;
  }

  const params = {
    TableName: getEnv().tableName,
    IndexName: indexName,
    KeyConditionExpression: keyExpr,
    ExpressionAttributeValues: values,
    ScanIndexForward: false,
    Limit: limit,
    ExclusiveStartKey: decodeCursor(cursor),
  };

  if (status) {
    params.FilterExpression = '#status = :status';
    names['#status'] = 'status';
    values[':status'] = status;
  }
  if (Object.keys(names).length > 0) {
    params.ExpressionAttributeNames = names;
  }

  const res = await docClient.send(new QueryCommand(params));
  return {
    items: res?.Items || [],
    nextCursor: encodeCursor(res?.LastEvaluatedKey),
  };
}

function listAppointmentsByPatient(patientId, opts, docClient = getDocClient()) {
  return queryAppointmentsByIndex(
    {
      indexName: 'GSI1',
      pkAttr: 'GSI1PK',
      pkVal: `PATIENT#${patientId}#APPTS`,
      ...opts,
    },
    docClient
  );
}

function listAppointmentsByDoctor(doctorId, opts, docClient = getDocClient()) {
  return queryAppointmentsByIndex(
    {
      indexName: 'GSI2',
      pkAttr: 'GSI2PK',
      pkVal: `DOCTOR#${doctorId}#APPTS`,
      ...opts,
    },
    docClient
  );
}

function listAllAppointments(opts, docClient = getDocClient()) {
  return queryAppointmentsByIndex(
    {
      indexName: 'GSI3',
      pkAttr: 'GSI3PK',
      pkVal: 'ENTITY#APPT',
      skAttr: 'GSI3SK',
      ...opts,
    },
    docClient
  );
}

module.exports = {
  getAppointmentById,
  bookAppointmentAtomic,
  transitionAppointmentStatus,
  listAppointmentsByPatient,
  listAppointmentsByDoctor,
  listAllAppointments,
};
