const { mockClient } = require('aws-sdk-client-mock');
const { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const doctorHandlers = require('../../src/handlers/doctors');
const doctorService = require('../../src/services/doctorService');
const doctorRepo = require('../../src/repositories/doctorRepository');
const { buildSeedItems } = require('../../../scripts/seed');

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset();
});

describe('doctors repository & handlers', () => {
  test('listDoctorsHandler uses GSI1 for general listing and GSI2 for specialty filter', async () => {
    ddbMock.on(QueryCommand).resolves({
      Items: [{ doctorId: 'd1', name: 'Dr. Mehta', specialty: 'Cardiology', consultationFeeInr: 700 }],
    });

    const resAll = await doctorHandlers.listDoctorsHandler({
      headers: {},
      queryStringParameters: { limit: '10', q: 'mehta' },
    });
    expect(resAll.statusCode).toBe(200);
    expect(JSON.parse(resAll.body).data).toHaveLength(1);

    const resSpec = await doctorHandlers.listDoctorsHandler({
      headers: {},
      queryStringParameters: { specialty: 'Cardiology', minFee: '500', maxFee: '1000' },
    });
    expect(resSpec.statusCode).toBe(200);

    const queryCalls = ddbMock.commandCalls(QueryCommand);
    expect(queryCalls[0].args[0].input.IndexName).toBe('GSI1');
    expect(queryCalls[1].args[0].input.IndexName).toBe('GSI2');
  });

  test('getDoctorHandler returns 404 when missing and 200 with availability when present', async () => {
    ddbMock.on(GetCommand).resolves({ Item: null });
    const missing = await doctorHandlers.getDoctorHandler({
      headers: {},
      pathParameters: { doctorId: 'missing' },
    });
    expect(missing.statusCode).toBe(404);

    ddbMock.on(GetCommand).resolves({ Item: { doctorId: 'd1', name: 'Dr. Mehta' } });
    ddbMock.on(QueryCommand).resolves({ Items: [{ dayOrDate: 'MON', slots: ['09:00', '10:00'] }] });
    const found = await doctorHandlers.getDoctorHandler({
      headers: {},
      pathParameters: { doctorId: 'd1' },
    });
    expect(found.statusCode).toBe(200);
    const body = JSON.parse(found.body);
    expect(body.data.doctor.doctorId).toBe('d1');
    expect(body.data.availability).toHaveLength(1);
  });

  test('setAvailability deduplicates and sorts slots', async () => {
    ddbMock.on(PutCommand).resolves({});
    const item = await doctorRepo.setAvailability('d1', 'MON', ['14:00', '09:00', '14:00']);
    expect(item.slots).toEqual(['09:00', '14:00']);
  });

  test('doctorService enforces RBAC for create, update, and availability', async () => {
    ddbMock.on(PutCommand).resolves({});
    await expect(
      doctorService.createDoctorProfile(
        { userId: 'p1', role: 'patient' },
        { name: 'Dr X', email: 'x@t.com', specialty: 'Cardio', qualification: 'MD', experienceYears: 5, consultationFeeInr: 500, clinicAddress: 'Main St' }
      )
    ).rejects.toThrow('Only admins');

    const created = await doctorService.createDoctorProfile(
      { userId: 'a1', role: 'admin' },
      { userId: 'd1', name: 'Dr X', email: 'x@t.com', specialty: 'Cardio', qualification: 'MD', experienceYears: 5, consultationFeeInr: 500, clinicAddress: 'Main St' }
    );
    expect(created.doctorId).toBe('d1');

    ddbMock.on(GetCommand).resolves({ Item: { doctorId: 'd1', userId: 'd1', name: 'Dr X', specialty: 'Cardio', email: 'x@t.com' } });
    await expect(
      doctorService.updateDoctorProfile({ userId: 'd2', role: 'doctor' }, 'd1', { bio: 'Updated bio' })
    ).rejects.toThrow('own profile');

    const updated = await doctorService.updateDoctorProfile(
      { userId: 'd1', role: 'doctor' },
      'd1',
      { bio: 'Updated bio' }
    );
    expect(updated.bio).toBe('Updated bio');

    await expect(
      doctorService.setDoctorAvailability({ userId: 'd2', role: 'doctor' }, 'd1', { dayOrDate: 'MON', slots: ['09:00'] })
    ).rejects.toThrow('another doctor');

    const avail = await doctorService.setDoctorAvailability(
      { userId: 'd1', role: 'doctor' },
      'd1',
      { dayOrDate: 'MON', slots: ['09:00'] }
    );
    expect(avail.slots).toEqual(['09:00']);
  });
});

describe('seed script', () => {
  test('buildSeedItems produces >= 1000 valid single-table records', () => {
    const items = buildSeedItems();
    expect(items.length).toBeGreaterThanOrEqual(1000);
    expect(items.every((item) => typeof item.PK === 'string' && typeof item.SK === 'string')).toBe(true);
  });
});
