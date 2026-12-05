const { mockClient } = require('aws-sdk-client-mock');
const {
  CognitoIdentityProviderClient,
  SignUpCommand,
  ConfirmSignUpCommand,
  AdminAddUserToGroupCommand,
  AdminGetUserCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
} = require('@aws-sdk/client-cognito-identity-provider');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');

const { requireAuth, requireRole, extractBearerToken } = require('../../src/middleware/auth');
const { withRateLimit } = require('../../src/middleware/rateLimit');
const authService = require('../../src/services/authService');
const authHandlers = require('../../src/handlers/auth');

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  cognitoMock.reset();
  ddbMock.reset();
  process.env.COGNITO_USER_POOL_ID = 'ap-south-1_testpool';
  process.env.COGNITO_CLIENT_ID = 'testclientid';
});

describe('auth & RBAC middleware', () => {
  test('extractBearerToken parses Bearer header', () => {
    expect(extractBearerToken({ headers: { Authorization: 'Bearer tok123' } })).toBe('tok123');
    expect(extractBearerToken({ headers: {} })).toBeNull();
  });

  test('requireAuth rejects missing or invalid token and attaches user on valid token', async () => {
    const protectedFn = requireAuth(
      async (event) => event.user,
      async (tok) => {
        if (tok === 'good') {
          return { sub: 'u1', email: 'U1@test.com', name: 'U1', 'cognito:groups': ['doctor'] };
        }
        throw new Error('bad');
      }
    );

    await expect(protectedFn({ headers: {} })).rejects.toThrow('Missing Bearer token');
    await expect(protectedFn({ headers: { Authorization: 'Bearer bad' } })).rejects.toThrow(
      'Invalid or expired token'
    );
    const user = await protectedFn({ headers: { Authorization: 'Bearer good' } });
    expect(user.role).toBe('doctor');
  });

  test('requireRole blocks non-admin and writes RBAC_DENIED audit', async () => {
    const audits = [];
    const adminFn = requireRole(
      ['admin'],
      async () => 'secret-admin-data',
      async (entry) => audits.push(entry)
    );

    await expect(
      adminFn({ user: { userId: 'p1', role: 'patient', roles: ['patient'] }, path: '/admin/stats' })
    ).rejects.toThrow('Insufficient permissions');
    expect(audits).toHaveLength(1);
    expect(audits[0].action).toBe('RBAC_DENIED');

    const res = await adminFn({
      user: { userId: 'a1', role: 'admin', roles: ['admin'] },
      path: '/admin/stats',
    });
    expect(res).toBe('secret-admin-data');
  });

  test('withRateLimit throws 429 when limit exceeded', async () => {
    const limited = withRateLimit(
      'AUTH',
      async () => 'ok',
      async () => ({ count: 99, allowed: false })
    );
    await expect(limited({ headers: {} })).rejects.toThrow('Too many requests');
  });
});

describe('authService Cognito USER_AUTH EMAIL_OTP flow', () => {
  test('registerPatient creates patient only (never admin) and maps duplicate email', async () => {
    cognitoMock.on(SignUpCommand).resolves({ UserSub: 'sub-123', UserConfirmed: false });
    ddbMock.on(GetCommand).resolves({ Item: null });
    ddbMock.on(PutCommand).resolves({});

    const res = await authService.registerPatient(
      { name: 'Riya', email: 'Riya@Test.com', password: 'Password1' },
      { cognitoClient: cognitoMock }
    );
    expect(res.userId).toBe('sub-123');
    expect(res.email).toBe('riya@test.com');

    const dupErr = new Error('exists');
    dupErr.name = 'UsernameExistsException';
    cognitoMock.on(SignUpCommand).rejects(dupErr);
    await expect(
      authService.registerPatient(
        { name: 'Riya', email: 'Riya@Test.com', password: 'Password1' },
        { cognitoClient: cognitoMock }
      )
    ).rejects.toThrow('already exists');
  });

  test('confirmSignUp assigns patient group in Cognito and handles invalid code', async () => {
    cognitoMock.on(ConfirmSignUpCommand).resolves({});
    cognitoMock.on(AdminAddUserToGroupCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({ Items: [{ userId: 'sub-123' }] });
    ddbMock.on(PutCommand).resolves({});

    const res = await authService.confirmSignUp(
      { email: 'riya@test.com', code: '123456' },
      { cognitoClient: cognitoMock }
    );
    expect(res.verified).toBe(true);
    expect(cognitoMock.commandCalls(AdminAddUserToGroupCommand)[0].args[0].input.GroupName).toBe(
      'patient'
    );

    const codeErr = new Error('mismatch');
    codeErr.name = 'CodeMismatchException';
    cognitoMock.on(ConfirmSignUpCommand).rejects(codeErr);
    await expect(
      authService.confirmSignUp({ email: 'riya@test.com', code: '000000' }, { cognitoClient: cognitoMock })
    ).rejects.toThrow('Invalid or expired verification code');
  });

  test('initiateEmailOtpLogin handles SELECT_CHALLENGE -> EMAIL_OTP', async () => {
    cognitoMock.on(InitiateAuthCommand).resolves({
      ChallengeName: 'SELECT_CHALLENGE',
      Session: 'sess-1',
    });
    cognitoMock.on(RespondToAuthChallengeCommand).resolves({
      ChallengeName: 'EMAIL_OTP',
      Session: 'sess-2',
    });
    ddbMock.on(PutCommand).resolves({});

    const res = await authService.initiateEmailOtpLogin(
      { email: 'riya@test.com' },
      { cognitoClient: cognitoMock }
    );
    expect(res.challengeName).toBe('EMAIL_OTP');
    expect(res.session).toBe('sess-2');
  });

  test('verifyEmailOtpLogin syncs missing user from Cognito and returns JWTs', async () => {
    cognitoMock.on(RespondToAuthChallengeCommand).resolves({
      AuthenticationResult: {
        IdToken: 'id-tok',
        AccessToken: 'acc-tok',
        RefreshToken: 'ref-tok',
        ExpiresIn: 3600,
      },
    });
    ddbMock.on(QueryCommand).resolves({ Items: [] });
    cognitoMock.on(AdminGetUserCommand).resolves({
      UserAttributes: [
        { Name: 'sub', Value: 'sub-new' },
        { Name: 'name', Value: 'Riya' },
      ],
    });
    ddbMock.on(PutCommand).resolves({});

    const res = await authService.verifyEmailOtpLogin(
      { email: 'riya@test.com', session: 'sess-2', code: '654321' },
      { cognitoClient: cognitoMock }
    );
    expect(res.idToken).toBe('id-tok');
    expect(res.user.userId).toBe('sub-new');
  });

  test('refreshSession, getCurrentProfile, updateCurrentProfile', async () => {
    cognitoMock.on(InitiateAuthCommand).resolves({
      AuthenticationResult: { IdToken: 'new-id', AccessToken: 'new-acc', ExpiresIn: 3600 },
    });
    const refreshed = await authService.refreshSession(
      { refreshToken: 'valid-refresh-token-123' },
      { cognitoClient: cognitoMock }
    );
    expect(refreshed.idToken).toBe('new-id');

    ddbMock.on(GetCommand).resolves({ Item: { userId: 'u1', bloodGroup: 'O+' } });
    ddbMock.on(PutCommand).resolves({});
    const prof = await authService.getCurrentProfile('u1');
    expect(prof.user.userId).toBe('u1');

    const updated = await authService.updateCurrentProfile('u1', 'patient', { notes: 'Allergic to dust' });
    expect(updated.notes).toBe('Allergic to dust');
  });
});

describe('auth handlers', () => {
  test('registerHandler rejects XSS payload and accepts valid registration', async () => {
    ddbMock.on(UpdateCommand).resolves({ Attributes: { count: 1 } });
    const badRes = await authHandlers.registerHandler({
      headers: {},
      body: JSON.stringify({
        name: '<script>alert(1)</script>',
        email: 'x@test.com',
        password: 'Password1',
      }),
    });
    expect(badRes.statusCode).toBe(400);

    cognitoMock.on(SignUpCommand).resolves({ UserSub: 'sub-h1', UserConfirmed: false });
    ddbMock.on(GetCommand).resolves({ Item: null });
    ddbMock.on(PutCommand).resolves({});

    const okRes = await authHandlers.registerHandler({
      headers: {},
      body: JSON.stringify({
        name: 'Aarav',
        email: 'aarav@test.com',
        password: 'Password1',
      }),
    });
    expect(okRes.statusCode).toBe(201);
  });

  test('confirmSignUpHandler, loginInitiateHandler, loginVerifyHandler, refreshHandler', async () => {
    ddbMock.on(UpdateCommand).resolves({ Attributes: { count: 1 } });
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({ Items: [{ userId: 'u1', role: 'patient' }] });
    cognitoMock.on(ConfirmSignUpCommand).resolves({});
    cognitoMock.on(AdminAddUserToGroupCommand).resolves({});
    cognitoMock.on(InitiateAuthCommand).resolves({
      ChallengeName: 'EMAIL_OTP',
      Session: 'sess-a',
      AuthenticationResult: { IdToken: 'id1', AccessToken: 'ac1', ExpiresIn: 3600 },
    });
    cognitoMock.on(RespondToAuthChallengeCommand).resolves({
      AuthenticationResult: { IdToken: 'id2', AccessToken: 'ac2', RefreshToken: 'rf2', ExpiresIn: 3600 },
    });

    const r1 = await authHandlers.confirmSignUpHandler({
      headers: {},
      body: JSON.stringify({ email: 'a@test.com', code: '123456' }),
    });
    expect(r1.statusCode).toBe(200);

    const r2 = await authHandlers.loginInitiateHandler({
      headers: {},
      body: JSON.stringify({ email: 'a@test.com' }),
    });
    expect(r2.statusCode).toBe(200);

    const r3 = await authHandlers.loginVerifyHandler({
      headers: {},
      body: JSON.stringify({ email: 'a@test.com', session: 'sess-long-12345', code: '123456' }),
    });
    expect(r3.statusCode).toBe(200);

    const r4 = await authHandlers.refreshHandler({
      headers: {},
      body: JSON.stringify({ refreshToken: 'refresh-token-long-123' }),
    });
    expect(r4.statusCode).toBe(200);
  });
});
