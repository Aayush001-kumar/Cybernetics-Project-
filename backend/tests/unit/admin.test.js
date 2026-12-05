const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const adminService = require('../../src/services/adminService');
const adminHandlers = require('../../src/handlers/admin');
const paymentHandlers = require('../../src/handlers/payments');
const paymentService = require('../../src/services/paymentService');

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset();
});

describe('adminService & RBAC', () => {
  const adminActor = { userId: 'adm-1', role: 'admin' };
  const patientActor = { userId: 'pat-1', role: 'patient' };

  test('blocks non-admin access to all admin operations', async () => {
    await expect(adminService.listUsers(patientActor, {})).rejects.toThrow('Admin access required');
    await expect(adminService.listAuditLogs(patientActor, {})).rejects.toThrow('Admin access required');
    await expect(adminService.getAnalytics(patientActor, {})).rejects.toThrow('Admin access required');
    await expect(adminService.assignUserRole(patientActor, 'u1', 'doctor')).rejects.toThrow('Admin access required');
  });

  test('getAnalytics computes daily counts, status counts, and payment summary via GSI3', async () => {
    ddbMock
      .on(QueryCommand)
      .resolvesOnce({
        Items: [
          { slotDate: '2026-12-05', status: 'PENDING' },
          { slotDate: '2026-12-05', status: 'CONFIRMED' },
          { slotDate: '2026-12-06', status: 'COMPLETED' },
        ],
      })
      .resolvesOnce({
        Items: [
          { status: 'PAID', amountPaise: 50000 },
          { status: 'FAILED', amountPaise: 50000 },
          { status: 'REFUNDED', amountPaise: 50000 },
        ],
      });

    const analytics = await adminService.getAnalytics(adminActor, {
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
    });

    expect(analytics.totalAppointments).toBe(3);
    expect(analytics.statusCounts.CONFIRMED).toBe(1);
    expect(analytics.dailyCounts).toEqual([
      { date: '2026-12-05', count: 2 },
      { date: '2026-12-06', count: 1 },
    ]);
    expect(analytics.paymentSummary).toEqual({
      totalPayments: 3,
      paidCount: 1,
      failedCount: 1,
      refundedCount: 1,
      revenueInr: 500,
    });
  });

  test('assignUserRole updates user and writes audit log', async () => {
    ddbMock.on(UpdateCommand).resolves({ Attributes: { userId: 'u1', role: 'doctor', email: 'd@t.com' } });
    ddbMock.on(PutCommand).resolves({});
    const updated = await adminService.assignUserRole(adminActor, 'u1', 'doctor');
    expect(updated.role).toBe('doctor');
  });

  test('admin & payment handlers validate auth and webhook signatures', async () => {
    const rAdmin = await adminHandlers.getAnalyticsHandler({ headers: {} });
    expect(rAdmin.statusCode).toBe(401);

    const rWebhook = await paymentHandlers.webhookHandler({
      headers: { 'x-razorpay-signature': 'bad-sig' },
      body: JSON.stringify({ event: 'payment.captured' }),
    });
    expect(rWebhook.statusCode).toBe(401);

    ddbMock.on(QueryCommand).resolves({ Items: [{ paymentId: 'p1' }] });
    const pays = await paymentService.listPayments(adminActor, { limit: 10 });
    expect(pays.items).toHaveLength(1);
  });
});
