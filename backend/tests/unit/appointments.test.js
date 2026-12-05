const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
} = require('@aws-sdk/lib-dynamodb');
const appointmentService = require('../../src/services/appointmentService');
const appointmentRepo = require('../../src/repositories/appointmentRepository');
const { assertValidTransition, assertActorCanTransition } = require('../../src/models/appointmentStates');

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset();
});

describe('appointment state machine', () => {
  test('allows valid transitions and blocks invalid transitions', () => {
    expect(() => assertValidTransition('PENDING', 'CONFIRMED')).not.toThrow();
    expect(() => assertValidTransition('CONFIRMED', 'RESCHEDULED')).not.toThrow();
    expect(() => assertValidTransition('COMPLETED', 'CONFIRMED')).toThrow('Invalid status transition');
    expect(() => assertValidTransition('CANCELLED', 'CONFIRMED')).toThrow('Invalid status transition');
  });

  test('enforces actor role permissions for transitions', () => {
    const appt = { patientId: 'pat1', doctorId: 'doc1', status: 'PENDING' };
    expect(() => assertActorCanTransition({ userId: 'pat1', role: 'patient' }, appt, 'CONFIRMED')).toThrow(
      'not permitted'
    );
    expect(() => assertActorCanTransition({ userId: 'pat1', role: 'patient' }, appt, 'CANCELLED')).not.toThrow();
    expect(() => assertActorCanTransition({ userId: 'doc2', role: 'doctor' }, appt, 'CONFIRMED')).toThrow(
      'not permitted'
    );
    expect(() => assertActorCanTransition({ userId: 'doc1', role: 'doctor' }, appt, 'CONFIRMED')).not.toThrow();
    expect(() => assertActorCanTransition({ userId: 'adm1', role: 'admin' }, appt, 'REJECTED')).not.toThrow();
  });
});

describe('appointmentService & atomic double-booking lock', () => {
  const patient = { userId: 'pat1', email: 'pat@test.com', name: 'Pat', role: 'patient' };
  const doctor = { doctorId: 'doc1', name: 'Dr. Rao', specialty: 'Cardiology', consultationFeeInr: 600, active: true };

  test('bookAppointment writes Appointment + SlotLock atomically', async () => {
    ddbMock.on(GetCommand).resolves({ Item: doctor });
    ddbMock.on(TransactWriteCommand).resolves({});
    ddbMock.on(PutCommand).resolves({});

    const res = await appointmentService.bookAppointment(patient, {
      doctorId: 'doc1',
      slotStartUtc: '2026-12-10T09:00:00.000Z',
      reason: 'Chest checkup',
    });

    expect(res.deduplicated).toBe(false);
    expect(res.appointment.status).toBe('PENDING');
    const txCalls = ddbMock.commandCalls(TransactWriteCommand);
    expect(txCalls[0].args[0].input.TransactItems).toHaveLength(2);
    expect(txCalls[0].args[0].input.TransactItems[1].Put.Item.PK).toBe(
      'SLOT#doc1#2026-12-10T09:00:00.000Z'
    );
  });

  test('bookAppointment blocks double-booking with 409 ConflictError', async () => {
    ddbMock.on(GetCommand).resolves({ Item: doctor });
    const txErr = new Error('ConditionalCheckFailed');
    txErr.name = 'TransactionCanceledException';
    ddbMock.on(TransactWriteCommand).rejects(txErr);

    await expect(
      appointmentService.bookAppointment(patient, {
        doctorId: 'doc1',
        slotStartUtc: '2026-12-10T09:00:00.000Z',
        reason: 'Double book',
      })
    ).rejects.toThrow('Selected slot is already booked');
  });

  test('bookAppointment deduplicates offline sync retries via idempotencyKey', async () => {
    const txErr = new Error('ConditionalCheckFailed');
    txErr.name = 'TransactionCanceledException';
    ddbMock.on(TransactWriteCommand).rejects(txErr);
    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: doctor })
      .resolvesOnce({ Item: { appointmentId: 'appt-existing' } })
      .resolvesOnce({ Item: { appointmentId: 'appt-existing', status: 'PENDING' } });

    const res = await appointmentService.bookAppointment(patient, {
      doctorId: 'doc1',
      slotStartUtc: '2026-12-10T09:00:00.000Z',
      reason: 'Offline sync',
      idempotencyKey: 'idem-uuid-12345',
    });

    expect(res.deduplicated).toBe(true);
    expect(res.appointment.appointmentId).toBe('appt-existing');
  });

  test('transitionAppointmentStatus releases lock on CANCELLED and swaps locks on RESCHEDULED', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});
    const appt = {
      appointmentId: 'a1',
      patientId: 'pat1',
      doctorId: 'doc1',
      slotStartUtc: '2026-12-10T09:00:00.000Z',
      slotDate: '2026-12-10',
      status: 'CONFIRMED',
    };

    await appointmentRepo.transitionAppointmentStatus({ appointment: appt, nextStatus: 'CANCELLED' });
    const cancelTx = ddbMock.commandCalls(TransactWriteCommand)[0].args[0].input.TransactItems;
    expect(cancelTx).toHaveLength(2);
    expect(cancelTx[1].Delete.Key.PK).toBe('SLOT#doc1#2026-12-10T09:00:00.000Z');

    await appointmentRepo.transitionAppointmentStatus({
      appointment: appt,
      nextStatus: 'RESCHEDULED',
      newSlotStartUtc: '2026-12-11T10:00:00.000Z',
    });
    const reschedTx = ddbMock.commandCalls(TransactWriteCommand)[1].args[0].input.TransactItems;
    expect(reschedTx).toHaveLength(3);
    expect(reschedTx[2].Put.Item.PK).toBe('SLOT#doc1#2026-12-11T10:00:00.000Z');
  });

  test('listAppointments routes queries by role (patient->GSI1, doctor->GSI2, admin->GSI3)', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [] });

    await appointmentService.listAppointments({ userId: 'p1', role: 'patient' }, { limit: 10 });
    await appointmentService.listAppointments({ userId: 'd1', role: 'doctor' }, { limit: 10 });
    await appointmentService.listAppointments(
      { userId: 'a1', role: 'admin' },
      { limit: 10, fromDate: '2026-12-01', toDate: '2026-12-10', status: 'CONFIRMED' }
    );

    const calls = ddbMock.commandCalls(QueryCommand);
    expect(calls[0].args[0].input.IndexName).toBe('GSI1');
    expect(calls[1].args[0].input.IndexName).toBe('GSI2');
    expect(calls[2].args[0].input.IndexName).toBe('GSI3');
  });
});
