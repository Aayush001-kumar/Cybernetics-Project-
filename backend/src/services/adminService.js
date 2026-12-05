const {
  CognitoIdentityProviderClient,
  AdminAddUserToGroupCommand,
} = require('@aws-sdk/client-cognito-identity-provider');
const { QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { getDocClient } = require('../utils/dynamodb');
const { getEnv } = require('../config/env');
const { APPOINTMENT_STATUS, PAYMENT_STATUS, ROLES } = require('../config/constants');
const { ForbiddenError } = require('../utils/errors');
const userRepo = require('../repositories/userRepository');
const appointmentRepo = require('../repositories/appointmentRepository');
const paymentRepo = require('../repositories/paymentRepository');
const auditRepo = require('../repositories/auditRepository');

function assertAdmin(actor) {
  if (!actor || actor.role !== ROLES.ADMIN) {
    throw new ForbiddenError('Admin access required');
  }
}

async function listUsers(actor, query, deps = {}) {
  assertAdmin(actor);
  return (deps.listUsers || userRepo.listUsers)(query);
}

async function assignUserRole(actor, userId, role, ip = '', deps = {}) {
  assertAdmin(actor);
  const updated = await (deps.updateUserRole || userRepo.updateUserRole)(userId, role);

  const env = getEnv();
  if (env.cognitoUserPoolId && updated?.email) {
    const cognito =
      deps.cognitoClient ||
      new CognitoIdentityProviderClient({ region: env.awsRegion });
    await cognito
      .send(
        new AdminAddUserToGroupCommand({
          UserPoolId: env.cognitoUserPoolId,
          Username: updated.email,
          GroupName: role,
        })
      )
      .catch(() => {});
  }

  await (deps.recordAudit || auditRepo.recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'ADMIN_ASSIGN_ROLE',
    targetType: 'User',
    targetId: userId,
    outcome: 'SUCCESS',
    metadata: { role },
    ip,
  });

  return updated;
}

async function listAuditLogs(actor, query, deps = {}) {
  assertAdmin(actor);
  return (deps.listAudits || auditRepo.listAudits)(query);
}

async function listAppointments(actor, query, deps = {}) {
  assertAdmin(actor);
  return (deps.listAllAppointments || appointmentRepo.listAllAppointments)(query);
}

async function listPayments(actor, query, deps = {}) {
  assertAdmin(actor);
  return (deps.listAllPayments || paymentRepo.listAllPayments)(query);
}

/**
 * Aggregate real daily appointment counts, status-wise counts, and payment totals via GSI3 (no Scan).
 */
async function getAnalytics(actor, { fromDate, toDate } = {}, deps = {}) {
  assertAdmin(actor);
  const docClient = deps.docClient || getDocClient();
  const tableName = getEnv().tableName;

  const statusCounts = Object.values(APPOINTMENT_STATUS).reduce((acc, s) => {
    acc[s] = 0;
    return acc;
  }, {});
  const dailyMap = {};

  let exclusiveStartKey;
  let pages = 0;
  do {
    const values = { ':pk': 'ENTITY#APPT' };
    let keyExpr = 'GSI3PK = :pk';
    if (fromDate && toDate) {
      keyExpr += ' AND GSI3SK BETWEEN :from AND :to';
      values[':from'] = `${fromDate}#`;
      values[':to'] = `${toDate}~`;
    }
    const res = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'GSI3',
        KeyConditionExpression: keyExpr,
        ExpressionAttributeValues: values,
        ExclusiveStartKey: exclusiveStartKey,
      })
    );

    for (const item of res?.Items || []) {
      const st = item.status || APPOINTMENT_STATUS.PENDING;
      statusCounts[st] = (statusCounts[st] || 0) + 1;
      const day = item.slotDate || (item.slotStartUtc ? item.slotStartUtc.slice(0, 10) : 'unknown');
      dailyMap[day] = (dailyMap[day] || 0) + 1;
    }

    exclusiveStartKey = res?.LastEvaluatedKey;
    pages += 1;
  } while (exclusiveStartKey && pages < 20);

  const dailyCounts = Object.entries(dailyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  // Payment summary via GSI3 ENTITY#PAYMENT
  const paymentSummary = {
    totalPayments: 0,
    paidCount: 0,
    failedCount: 0,
    refundedCount: 0,
    revenueInr: 0,
  };

  let payStartKey;
  let payPages = 0;
  do {
    const res = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'GSI3',
        KeyConditionExpression: 'GSI3PK = :pk',
        ExpressionAttributeValues: { ':pk': 'ENTITY#PAYMENT' },
        ExclusiveStartKey: payStartKey,
      })
    );
    for (const p of res?.Items || []) {
      paymentSummary.totalPayments += 1;
      if (p.status === PAYMENT_STATUS.PAID) {
        paymentSummary.paidCount += 1;
        paymentSummary.revenueInr += Math.round((p.amountPaise || 0) / 100);
      } else if (p.status === PAYMENT_STATUS.FAILED) {
        paymentSummary.failedCount += 1;
      } else if (
        p.status === PAYMENT_STATUS.REFUNDED ||
        p.status === PAYMENT_STATUS.PARTIALLY_REFUNDED
      ) {
        paymentSummary.refundedCount += 1;
      }
    }
    payStartKey = res?.LastEvaluatedKey;
    payPages += 1;
  } while (payStartKey && payPages < 20);

  return {
    totalAppointments: Object.values(statusCounts).reduce((a, b) => a + b, 0),
    statusCounts,
    dailyCounts,
    paymentSummary,
  };
}

module.exports = {
  listUsers,
  assignUserRole,
  listAuditLogs,
  listAppointments,
  listPayments,
  getAnalytics,
};
