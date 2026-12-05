const { mockClient } = require('aws-sdk-client-mock');
const { S3Client, HeadObjectCommand } = require('@aws-sdk/client-s3');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const reportService = require('../../src/services/reportService');
const prescriptionService = require('../../src/services/prescriptionService');
const reportHandlers = require('../../src/handlers/reports');
const prescriptionHandlers = require('../../src/handlers/prescriptions');
const { uploadUrlSchema } = require('../../src/validators/reportValidator');
const { createAppointmentSchema, updateAppointmentStatusSchema } = require('../../src/validators/appointmentValidator');

const ddbMock = mockClient(DynamoDBDocumentClient);
const s3Mock = mockClient(S3Client);

beforeEach(() => {
  ddbMock.reset();
  s3Mock.reset();
});

describe('report validation & pre-signed S3 workflow', () => {
  const appt = {
    appointmentId: 'appt-1',
    patientId: 'pat-1',
    doctorId: 'doc-1',
  };

  test('uploadUrlSchema blocks > 5MB and non-PDF/JPG/PNG MIME types', () => {
    expect(() =>
      uploadUrlSchema.parse({
        appointmentId: 'appt-1',
        fileName: 'lab.pdf',
        contentType: 'application/pdf',
        sizeBytes: 5 * 1024 * 1024 + 1,
      })
    ).toThrow('5 MB');

    expect(() =>
      uploadUrlSchema.parse({
        appointmentId: 'appt-1',
        fileName: 'evil.exe',
        contentType: 'application/x-msdownload',
        sizeBytes: 1024,
      })
    ).toThrow();
  });

  test('appointmentValidator checks UTC ISO format and reschedule slot', () => {
    expect(() =>
      createAppointmentSchema.parse({
        doctorId: 'doc-1',
        slotStartUtc: '2026-12-10 09:00',
        reason: 'Fever',
      })
    ).toThrow();
    expect(() =>
      updateAppointmentStatusSchema.parse({ status: 'RESCHEDULED' })
    ).toThrow('newSlotStartUtc');
  });

  test('createUploadUrl issues pre-signed PUT and stores PENDING_UPLOAD', async () => {
    ddbMock.on(GetCommand).resolves({ Item: appt });
    ddbMock.on(PutCommand).resolves({});

    const res = await reportService.createUploadUrl(
      { userId: 'pat-1', role: 'patient' },
      {
        appointmentId: 'appt-1',
        fileName: 'blood test.pdf',
        contentType: 'application/pdf',
        sizeBytes: 120000,
      },
      '',
      {
        s3Client: s3Mock,
        getSignedUrl: async () => 'https://s3.signed.put/url',
      }
    );

    expect(res.uploadUrl).toBe('https://s3.signed.put/url');
    expect(res.s3Key).toMatch(/^reports\/pat-1\/appt-1\//);
  });

  test('confirmUpload verifies S3 HeadObject size/type before marking AVAILABLE', async () => {
    ddbMock.on(QueryCommand).resolves({
      Items: [
        {
          reportId: 'rep-1',
          appointmentId: 'appt-1',
          patientId: 'pat-1',
          uploadedBy: 'pat-1',
          s3Key: 'reports/pat-1/appt-1/rep-1.pdf',
          status: 'PENDING_UPLOAD',
        },
      ],
    });
    s3Mock.on(HeadObjectCommand).resolves({
      ContentLength: 2048,
      ContentType: 'application/pdf',
    });
    ddbMock.on(UpdateCommand).resolves({
      Attributes: { reportId: 'rep-1', status: 'AVAILABLE', sizeBytes: 2048 },
    });
    ddbMock.on(PutCommand).resolves({});

    const confirmed = await reportService.confirmUpload(
      { userId: 'pat-1', role: 'patient' },
      'rep-1',
      '',
      { s3Client: s3Mock }
    );
    expect(confirmed.status).toBe('AVAILABLE');

    s3Mock.on(HeadObjectCommand).resolves({
      ContentLength: 6 * 1024 * 1024,
      ContentType: 'application/pdf',
    });
    await expect(
      reportService.confirmUpload({ userId: 'pat-1', role: 'patient' }, 'rep-1', '', {
        s3Client: s3Mock,
      })
    ).rejects.toThrow('5 MB');
  });

  test('getDownloadUrl enforces patient/doctor authorization and gives admin metadata only', async () => {
    ddbMock.on(QueryCommand).resolves({
      Items: [
        {
          reportId: 'rep-1',
          appointmentId: 'appt-1',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          fileName: 'xray.png',
          contentType: 'image/png',
          sizeBytes: 50000,
          s3Key: 'reports/pat-1/appt-1/xray.png',
          status: 'AVAILABLE',
        },
      ],
    });
    ddbMock.on(PutCommand).resolves({});

    await expect(
      reportService.getDownloadUrl({ userId: 'pat-other', role: 'patient' }, 'rep-1', '', {
        s3Client: s3Mock,
      })
    ).rejects.toThrow('Not authorized');

    const adminRes = await reportService.getDownloadUrl(
      { userId: 'adm-1', role: 'admin' },
      'rep-1',
      '',
      { s3Client: s3Mock }
    );
    expect(adminRes.metadataOnly).toBe(true);
    expect(adminRes.downloadUrl).toBeUndefined();

    const docRes = await reportService.getDownloadUrl(
      { userId: 'doc-1', role: 'doctor' },
      'rep-1',
      '',
      {
        s3Client: s3Mock,
        getSignedUrl: async () => 'https://s3.signed.get/url',
      }
    );
    expect(docRes.downloadUrl).toBe('https://s3.signed.get/url');
  });

  test('listReports lists by appointment or by patient', async () => {
    ddbMock.on(GetCommand).resolves({ Item: appt });
    ddbMock.on(QueryCommand).resolves({ Items: [{ reportId: 'rep-1' }] });
    const byAppt = await reportService.listReports(
      { userId: 'pat-1', role: 'patient' },
      { appointmentId: 'appt-1' }
    );
    expect(byAppt.items).toHaveLength(1);

    const byPat = await reportService.listReports({ userId: 'pat-1', role: 'patient' }, {});
    expect(byPat.items).toHaveLength(1);
  });

  test('report and prescription handlers reject unauthenticated calls with 401', async () => {
    const r1 = await reportHandlers.listReportsHandler({ headers: {} });
    const r2 = await prescriptionHandlers.listPrescriptionsHandler({ headers: {} });
    expect(r1.statusCode).toBe(401);
    expect(r2.statusCode).toBe(401);
  });
});

describe('prescriptions draft/publish workflow', () => {
  test('doctor creates DRAFT, updates to PUBLISHED, then cannot edit published', async () => {
    ddbMock.on(GetCommand).resolves({
      Item: { appointmentId: 'appt-1', patientId: 'pat-1', doctorId: 'doc-1', doctorName: 'Dr. A' },
    });
    ddbMock.on(PutCommand).resolves({});

    const draft = await prescriptionService.createPrescription(
      { userId: 'doc-1', role: 'doctor' },
      {
        appointmentId: 'appt-1',
        diagnosis: 'Mild flu',
        medications: [{ name: 'Paracetamol', dosage: '500mg', frequency: 'BID', duration: '3d' }],
        publish: false,
      }
    );
    expect(draft.status).toBe('DRAFT');

    ddbMock.on(QueryCommand).resolves({ Items: [draft] });
    const published = await prescriptionService.updatePrescription(
      { userId: 'doc-1', role: 'doctor' },
      draft.prescriptionId,
      { publish: true }
    );
    expect(published.status).toBe('PUBLISHED');

    ddbMock.on(QueryCommand).resolves({ Items: [published] });
    await expect(
      prescriptionService.updatePrescription(
        { userId: 'doc-1', role: 'doctor' },
        draft.prescriptionId,
        { diagnosis: 'Tamper' }
      )
    ).rejects.toThrow('immutable');
  });

  test('listPrescriptions hides DRAFT prescriptions from patients', async () => {
    ddbMock.on(GetCommand).resolves({
      Item: { appointmentId: 'appt-1', patientId: 'pat-1', doctorId: 'doc-1' },
    });
    ddbMock.on(QueryCommand).resolves({
      Items: [
        { prescriptionId: 'p1', status: 'DRAFT' },
        { prescriptionId: 'p2', status: 'PUBLISHED' },
      ],
    });

    const patientView = await prescriptionService.listPrescriptions(
      { userId: 'pat-1', role: 'patient' },
      { appointmentId: 'appt-1' }
    );
    expect(patientView.items).toHaveLength(1);
    expect(patientView.items[0].prescriptionId).toBe('p2');

    const patientAll = await prescriptionService.listPrescriptions(
      { userId: 'pat-1', role: 'patient' },
      {}
    );
    expect(patientAll.items).toHaveLength(1);

    const doctorView = await prescriptionService.listPrescriptions(
      { userId: 'doc-1', role: 'doctor' },
      { appointmentId: 'appt-1' }
    );
    expect(doctorView.items).toHaveLength(2);
  });
});
