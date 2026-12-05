const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const auditRepo = require('../../src/repositories/auditRepository');
const rateLimitRepo = require('../../src/repositories/rateLimitRepository');
const userRepo = require('../../src/repositories/userRepository');
const { encodeCursor, decodeCursor } = require('../../src/utils/pagination');

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset();
});

describe('pagination utils', () => {
  test('encodeCursor and decodeCursor round-trip', () => {
    const key = { PK: 'USER#1', SK: 'PROFILE' };
    const token = encodeCursor(key);
    expect(decodeCursor(token)).toEqual(key);
    expect(encodeCursor(null)).toBeNull();
    expect(decodeCursor(undefined)).toBeUndefined();
    expect(() => decodeCursor('not-valid-json')).toThrow('Invalid pagination cursor');
  });
});

describe('auditRepository', () => {
  test('recordAudit writes redacted audit item', async () => {
    ddbMock.on(PutCommand).resolves({});
    const item = await auditRepo.recordAudit({
      actorId: 'u1',
      actorRole: 'patient',
      action: 'AUTH_LOGIN',
      targetType: 'User',
      targetId: 'u1',
      metadata: { otp: '123456', note: 'ok' },
    });
    expect(item.PK).toBe('ENTITY#AUDIT');
    expect(item.metadata.otp).toBe('[REDACTED]');
    expect(item.metadata.note).toBe('ok');
  });

  test('listAudits queries base table, GSI1 by actor, and GSI2 by target', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ auditId: 'a1' }], LastEvaluatedKey: { PK: 'x' } });

    const all = await auditRepo.listAudits({ limit: 10 });
    expect(all.items).toHaveLength(1);
    expect(all.nextCursor).toBeTruthy();

    await auditRepo.listAudits({ actorId: 'u1' });
    await auditRepo.listAudits({ targetId: 'appt1' });

    const calls = ddbMock.commandCalls(QueryCommand);
    expect(calls[0].args[0].input.IndexName).toBeUndefined();
    expect(calls[1].args[0].input.IndexName).toBe('GSI1');
    expect(calls[2].args[0].input.IndexName).toBe('GSI2');
  });
});

describe('rateLimitRepository', () => {
  test('incrementAndCheck enforces limit and returns allowed boolean', async () => {
    ddbMock.on(UpdateCommand).resolves({ Attributes: { count: 1 } });
    const first = await rateLimitRepo.incrementAndCheck({
      scope: 'AUTH',
      identifier: '1.2.3.4',
      limit: 5,
      windowSeconds: 60,
    });
    expect(first).toEqual({ count: 1, allowed: true });

    ddbMock.on(UpdateCommand).resolves({ Attributes: { count: 6 } });
    const sixth = await rateLimitRepo.incrementAndCheck({
      scope: 'AUTH',
      identifier: '1.2.3.4',
      limit: 5,
      windowSeconds: 60,
    });
    expect(sixth).toEqual({ count: 6, allowed: false });
  });
});

describe('userRepository', () => {
  test('createUserIfAbsent handles new and existing user', async () => {
    ddbMock.on(PutCommand).resolves({});
    const created = await userRepo.createUserIfAbsent({
      userId: 'u1',
      email: 'Alice@Example.com',
      name: 'Alice',
    });
    expect(created.email).toBe('alice@example.com');
    expect(created.role).toBe('patient');

    const condErr = new Error('exists');
    condErr.name = 'ConditionalCheckFailedException';
    ddbMock.on(PutCommand).rejects(condErr);
    ddbMock.on(GetCommand).resolves({ Item: { userId: 'u1', email: 'alice@example.com' } });

    const existing = await userRepo.createUserIfAbsent({
      userId: 'u1',
      email: 'alice@example.com',
    });
    expect(existing.userId).toBe('u1');
  });

  test('getUserByEmail, profile, updateUserRole, listUsers', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ userId: 'u1' }] });
    expect((await userRepo.getUserByEmail('Alice@Example.com')).userId).toBe('u1');

    ddbMock.on(GetCommand).resolves({ Item: { notes: 'old' } });
    ddbMock.on(PutCommand).resolves({});
    const prof = await userRepo.upsertPatientProfile('u1', { notes: 'updated' });
    expect(prof.notes).toBe('updated');

    ddbMock.on(UpdateCommand).resolves({ Attributes: { userId: 'u1', role: 'doctor' } });
    const updated = await userRepo.updateUserRole('u1', 'doctor');
    expect(updated.role).toBe('doctor');

    const list = await userRepo.listUsers({ role: 'doctor' });
    expect(list.items).toHaveLength(1);
  });
});
