const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const { S3Client, HeadObjectCommand } = require('@aws-sdk/client-s3');

jest.mock('aws-jwt-verify', () => ({
  CognitoJwtVerifier: {
    create: jest.fn(() => ({
      verify: jest.fn(async (token) => {
        if (token === 'patient-jwt') {
          return { sub: 'pat-1', email: 'pat@test.com', name: 'Pat', 'cognito:groups': ['patient'] };
        }
        if (token === 'doctor-jwt') {
          return { sub: 'doc-1', email: 'doc@test.com', name: 'Dr. One', 'cognito:groups': ['doctor'] };
        }
        if (token === 'admin-jwt') {
          return { sub: 'adm-1', email: 'adm@test.com', name: 'Admin', 'cognito:groups': ['admin'] };
        }
        throw new Error('Invalid token');
      }),
    })),
  },
}));

const appointmentHandlers = require('../../src/handlers/appointments');
const doctorHandlers = require('../../src/handlers/doctors');
const reportHandlers = require('../../src/handlers/reports');
const prescriptionHandlers = require('../../src/handlers/prescriptions');
const paymentHandlers = require('../../src/handlers/payments');
const notificationHandlers = require('../../src/handlers/notifications');
const adminHandlers = require('../../src/handlers/admin');
const appointmentService = require('../../src/services/appointmentService');

const ddbMock = mockClient(DynamoDBDocumentClient);
const s3Mock = mockClient(S3Client);

beforeEach(() => {
  ddbMock.reset();
  s3Mock.reset();
  process.env.COGNITO_USER_POOL_ID = 'ap-south-1_testpool';
  process.env.COGNITO_CLIENT_ID = 'client123';
});

describe('Security & Handler integration tests (RBAC, XSS, rate-limit, end-to-end handlers)', () => {
  test('appointmentService getAppointment & updateAppointmentStatus enforce ownership and notify', async () => {
    const appt = {
      appointmentId: 'a1',
      patientId: 'pat-1',
      patientEmail: 'pat@test.com',
      doctorId: 'doc-1',
      doctorName: 'Dr. One',
      slotStartUtc: '2026-12-10T09:00:00.000Z',
      slotDate: '2026-12-10',
      status: 'PENDING',
    };

    ddbMock.on(GetCommand).resolves({ Item: appt });
    await expect(
      appointmentService.getAppointment({ userId: 'pat-other', role: 'patient' }, 'a1')
    ).rejects.toThrow('Not authorized');

    const own = await appointmentService.getAppointment(
      { userId: 'pat-1', role: 'patient' },
      'a1'
    );
    expect(own.appointmentId).toBe('a1');

    ddbMock.on(TransactWriteCommand).resolves({});
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({ Items: [] });

    const confirmed = await appointmentService.updateAppointmentStatus(
      { userId: 'doc-1', role: 'doctor' },
      'a1',
      { status: 'CONFIRMED', notes: 'See you soon' }
    );
    expect(confirmed.status).toBe('CONFIRMED');
  });

  test('non-admin is blocked with 403 across all admin & doctor-create endpoints', async () => {
    ddbMock.on(PutCommand).resolves({});
    const patHeaders = { Authorization: 'Bearer patient-jwt' };

    const r1 = await adminHandlers.listUsersHandler({ headers: patHeaders });
    const r2 = await adminHandlers.assignRoleHandler({
      headers: patHeaders,
      pathParameters: { userId: 'u1' },
      body: JSON.stringify({ role: 'admin' }),
    });
    const r3 = await adminHandlers.listAuditLogsHandler({ headers: patHeaders });
    const r4 = await adminHandlers.listAppointmentsAdminHandler({ headers: patHeaders });
    const r5 = await adminHandlers.listPaymentsAdminHandler({ headers: patHeaders });
    const r6 = await adminHandlers.getAnalyticsHandler({ headers: patHeaders });
    const r7 = await doctorHandlers.createDoctorHandler({
      headers: patHeaders,
      body: JSON.stringify({
        name: 'Fake Doc',
        email: 'd@t.com',
        specialty: 'Cardio',
        qualification: 'MD',
        experienceYears: 5,
        consultationFeeInr: 500,
        clinicAddress: 'Clinic 1',
      }),
    });
    const r8 = await paymentHandlers.refundHandler({
      headers: patHeaders,
      pathParameters: { paymentId: 'p1' },
      body: JSON.stringify({ reason: 'Try free refund' }),
    });

    for (const res of [r1, r2, r3, r4, r5, r6, r7, r8]) {
      expect(res.statusCode).toBe(403);
    }
  });

  test('XSS payloads fail validation (400) across appointment, doctor, and prescription handlers', async () => {
    const patHeaders = { Authorization: 'Bearer patient-jwt' };
    const docHeaders = { Authorization: 'Bearer doctor-jwt' };
    const admHeaders = { Authorization: 'Bearer admin-jwt' };

    const badAppt = await appointmentHandlers.createAppointmentHandler({
      headers: patHeaders,
      body: JSON.stringify({
        doctorId: 'doc-1',
        slotStartUtc: '2026-12-10T09:00:00.000Z',
        reason: '<script>fetch("evil")</script>',
      }),
    });
    expect(badAppt.statusCode).toBe(400);

    const badDoc = await doctorHandlers.createDoctorHandler({
      headers: admHeaders,
      body: JSON.stringify({
        name: '<img src=x onerror=alert(1)>',
        email: 'd@t.com',
        specialty: 'Cardio',
        qualification: 'MD',
        experienceYears: 5,
        consultationFeeInr: 500,
        clinicAddress: 'Main St',
      }),
    });
    expect(badDoc.statusCode).toBe(400);

    const badPresc = await prescriptionHandlers.createPrescriptionHandler({
      headers: docHeaders,
      body: JSON.stringify({
        appointmentId: 'a1',
        diagnosis: 'javascript:alert(1)',
        medications: [{ name: 'Med', dosage: '5mg', frequency: 'OD', duration: '5d' }],
      }),
    });
    expect(badPresc.statusCode).toBe(400);
  });

  test('authenticated handlers execute full happy paths cleanly', async () => {
    const patHeaders = { Authorization: 'Bearer patient-jwt' };
    const docHeaders = { Authorization: 'Bearer doctor-jwt' };
    const admHeaders = { Authorization: 'Bearer admin-jwt' };

    ddbMock.on(GetCommand).resolves({
      Item: {
        doctorId: 'doc-1',
        userId: 'doc-1',
        name: 'Dr. One',
        specialty: 'Cardiology',
        consultationFeeInr: 500,
        active: true,
        appointmentId: 'a1',
        patientId: 'pat-1',
        slotStartUtc: '2026-12-10T09:00:00.000Z',
        slotDate: '2026-12-10',
        status: 'PENDING',
      },
    });
    ddbMock.on(TransactWriteCommand).resolves({});
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({
      Items: [{ appointmentId: 'a1', reportId: 'r1', prescriptionId: 'pr1', userId: 'pat-1', PK: 'USER#pat-1#NOTIFS', SK: '2026#n1', uploadedBy: 'pat-1', patientId: 'pat-1', doctorId: 'doc-1', s3Key: 'reports/pat-1/a1/r1.pdf', status: 'AVAILABLE', contentType: 'application/pdf' }],
    });
    ddbMock.on(UpdateCommand).resolves({
      Attributes: { count: 1, status: 'AVAILABLE', read: true, role: 'doctor' },
    });
    s3Mock.on(HeadObjectCommand).resolves({ ContentLength: 1000, ContentType: 'application/pdf' });

    const createAppt = await appointmentHandlers.createAppointmentHandler({
      headers: patHeaders,
      body: JSON.stringify({
        doctorId: 'doc-1',
        slotStartUtc: '2026-12-10T09:00:00.000Z',
        reason: 'Annual checkup',
      }),
    });
    expect(createAppt.statusCode).toBe(201);

    const listAppts = await appointmentHandlers.listAppointmentsHandler({ headers: patHeaders });
    expect(listAppts.statusCode).toBe(200);

    const getAppt = await appointmentHandlers.getAppointmentHandler({
      headers: patHeaders,
      pathParameters: { appointmentId: 'a1' },
    });
    expect(getAppt.statusCode).toBe(200);

    const updAppt = await appointmentHandlers.updateAppointmentStatusHandler({
      headers: docHeaders,
      pathParameters: { appointmentId: 'a1' },
      body: JSON.stringify({ status: 'CONFIRMED' }),
    });
    expect(updAppt.statusCode).toBe(200);

    const updDoc = await doctorHandlers.updateDoctorHandler({
      headers: docHeaders,
      pathParameters: { doctorId: 'doc-1' },
      body: JSON.stringify({ bio: 'Updated cardiology bio' }),
    });
    expect(updDoc.statusCode).toBe(200);

    const setAvail = await doctorHandlers.setAvailabilityHandler({
      headers: docHeaders,
      pathParameters: { doctorId: 'doc-1' },
      body: JSON.stringify({ dayOrDate: 'MON', slots: ['09:00', '10:00'] }),
    });
    expect(setAvail.statusCode).toBe(200);

    const listNotifs = await notificationHandlers.listNotificationsHandler({ headers: patHeaders });
    expect(listNotifs.statusCode).toBe(200);

    const markNotif = await notificationHandlers.markReadHandler({
      headers: patHeaders,
      pathParameters: { notificationId: 'n1' },
    });
    expect(markNotif.statusCode).toBe(200);

    const admUsers = await adminHandlers.listUsersHandler({ headers: admHeaders });
    const admLogs = await adminHandlers.listAuditLogsHandler({ headers: admHeaders });
    const admAppts = await adminHandlers.listAppointmentsAdminHandler({ headers: admHeaders });
    const admPays = await adminHandlers.listPaymentsAdminHandler({ headers: admHeaders });
    const admAnalytics = await adminHandlers.getAnalyticsHandler({ headers: admHeaders });
    expect(admUsers.statusCode).toBe(200);
    expect(admLogs.statusCode).toBe(200);
    expect(admAppts.statusCode).toBe(200);
    expect(admPays.statusCode).toBe(200);
    expect(admAnalytics.statusCode).toBe(200);

    const listPays = await paymentHandlers.listPaymentsHandler({ headers: patHeaders });
    expect(listPays.statusCode).toBe(200);

    const listRep = await reportHandlers.listReportsHandler({ headers: patHeaders });
    const listPresc = await prescriptionHandlers.listPrescriptionsHandler({ headers: patHeaders });
    expect(listRep.statusCode).toBe(200);
    expect(listPresc.statusCode).toBe(200);
  });
});
