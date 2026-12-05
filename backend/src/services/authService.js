const {
  CognitoIdentityProviderClient,
  SignUpCommand,
  ConfirmSignUpCommand,
  AdminAddUserToGroupCommand,
  AdminGetUserCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
} = require('@aws-sdk/client-cognito-identity-provider');
const { getEnv } = require('../config/env');
const { ROLES } = require('../config/constants');
const {
  ValidationError,
  UnauthorizedError,
  ConflictError,
} = require('../utils/errors');
const userRepo = require('../repositories/userRepository');
const { recordAudit } = require('../repositories/auditRepository');

let cachedCognitoClient = null;
function getCognitoClient() {
  if (!cachedCognitoClient) {
    cachedCognitoClient = new CognitoIdentityProviderClient({
      region: getEnv().awsRegion,
    });
  }
  return cachedCognitoClient;
}

function mapCognitoError(err) {
  const name = err?.name || '';
  if (name === 'UsernameExistsException') {
    return new ConflictError('An account with this email already exists');
  }
  if (name === 'CodeMismatchException' || name === 'ExpiredCodeException') {
    return new ValidationError('Invalid or expired verification code');
  }
  if (name === 'NotAuthorizedException' || name === 'UserNotFoundException') {
    return new UnauthorizedError('Invalid credentials or OTP');
  }
  if (name === 'InvalidParameterException' || name === 'InvalidPasswordException') {
    return new ValidationError(err.message || 'Invalid authentication parameters');
  }
  return err;
}

async function registerPatient({ name, email, password, phone = '', ip = '' }, deps = {}) {
  const cognito = deps.cognitoClient || getCognitoClient();
  const env = getEnv();
  const emailLower = email.trim().toLowerCase();

  try {
    const res = await cognito.send(
      new SignUpCommand({
        ClientId: env.cognitoClientId,
        Username: emailLower,
        Password: password,
        UserAttributes: [
          { Name: 'email', Value: emailLower },
          { Name: 'name', Value: name },
        ],
      })
    );

    const userId = res.UserSub;
    await (deps.createUserIfAbsent || userRepo.createUserIfAbsent)({
      userId,
      email: emailLower,
      name,
      role: ROLES.PATIENT,
      phone,
    });
    await (deps.upsertPatientProfile || userRepo.upsertPatientProfile)(userId, {});
    await (deps.recordAudit || recordAudit)({
      actorId: userId,
      actorRole: ROLES.PATIENT,
      action: 'USER_REGISTER',
      targetType: 'User',
      targetId: userId,
      outcome: 'SUCCESS',
      ip,
    });

    return {
      userId,
      email: emailLower,
      userConfirmed: Boolean(res.UserConfirmed),
      message: 'Verification code sent to your email',
    };
  } catch (err) {
    throw mapCognitoError(err);
  }
}

async function confirmSignUp({ email, code, ip = '' }, deps = {}) {
  const cognito = deps.cognitoClient || getCognitoClient();
  const env = getEnv();
  const emailLower = email.trim().toLowerCase();

  try {
    await cognito.send(
      new ConfirmSignUpCommand({
        ClientId: env.cognitoClientId,
        Username: emailLower,
        ConfirmationCode: code,
      })
    );

    // Assign default non-privileged 'patient' group in Cognito.
    await cognito.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: env.cognitoUserPoolId,
        Username: emailLower,
        GroupName: ROLES.PATIENT,
      })
    );

    const user = await (deps.getUserByEmail || userRepo.getUserByEmail)(emailLower);
    await (deps.recordAudit || recordAudit)({
      actorId: user?.userId || emailLower,
      actorRole: ROLES.PATIENT,
      action: 'USER_CONFIRM_SIGNUP',
      targetType: 'User',
      targetId: user?.userId || emailLower,
      outcome: 'SUCCESS',
      ip,
    });

    return { verified: true, email: emailLower };
  } catch (err) {
    throw mapCognitoError(err);
  }
}

async function initiateEmailOtpLogin({ email, ip = '' }, deps = {}) {
  const cognito = deps.cognitoClient || getCognitoClient();
  const env = getEnv();
  const emailLower = email.trim().toLowerCase();

  try {
    let result = await cognito.send(
      new InitiateAuthCommand({
        AuthFlow: 'USER_AUTH',
        ClientId: env.cognitoClientId,
        AuthParameters: {
          USERNAME: emailLower,
          PREFERRED_CHALLENGE: 'EMAIL_OTP',
        },
      })
    );

    // If Cognito returns SELECT_CHALLENGE, choose EMAIL_OTP immediately so client gets OTP challenge.
    if (result.ChallengeName === 'SELECT_CHALLENGE') {
      result = await cognito.send(
        new RespondToAuthChallengeCommand({
          ClientId: env.cognitoClientId,
          ChallengeName: 'SELECT_CHALLENGE',
          Session: result.Session,
          ChallengeResponses: {
            USERNAME: emailLower,
            ANSWER: 'EMAIL_OTP',
          },
        })
      );
    }

    await (deps.recordAudit || recordAudit)({
      actorId: emailLower,
      actorRole: 'unknown',
      action: 'AUTH_OTP_INITIATED',
      targetType: 'Auth',
      targetId: emailLower,
      outcome: 'SUCCESS',
      ip,
    });

    return {
      challengeName: result.ChallengeName || 'EMAIL_OTP',
      session: result.Session,
      email: emailLower,
    };
  } catch (err) {
    throw mapCognitoError(err);
  }
}

async function verifyEmailOtpLogin({ email, session, code, ip = '' }, deps = {}) {
  const cognito = deps.cognitoClient || getCognitoClient();
  const env = getEnv();
  const emailLower = email.trim().toLowerCase();

  try {
    const authRes = await cognito.send(
      new RespondToAuthChallengeCommand({
        ClientId: env.cognitoClientId,
        ChallengeName: 'EMAIL_OTP',
        Session: session,
        ChallengeResponses: {
          USERNAME: emailLower,
          EMAIL_OTP_CODE: code,
        },
      })
    );

    const tokens = authRes.AuthenticationResult;
    if (!tokens?.IdToken) {
      throw new UnauthorizedError('Authentication challenge did not yield tokens');
    }

    let user = await (deps.getUserByEmail || userRepo.getUserByEmail)(emailLower);
    if (!user) {
      const cognitoUser = await cognito.send(
        new AdminGetUserCommand({
          UserPoolId: env.cognitoUserPoolId,
          Username: emailLower,
        })
      );
      const subAttr = cognitoUser.UserAttributes?.find((a) => a.Name === 'sub');
      const nameAttr = cognitoUser.UserAttributes?.find((a) => a.Name === 'name');
      user = await (deps.createUserIfAbsent || userRepo.createUserIfAbsent)({
        userId: subAttr?.Value || emailLower,
        email: emailLower,
        name: nameAttr?.Value || emailLower.split('@')[0],
        role: ROLES.PATIENT,
      });
    }

    await (deps.recordAudit || recordAudit)({
      actorId: user.userId,
      actorRole: user.role,
      action: 'AUTH_LOGIN_SUCCESS',
      targetType: 'User',
      targetId: user.userId,
      outcome: 'SUCCESS',
      ip,
    });

    return {
      idToken: tokens.IdToken,
      accessToken: tokens.AccessToken,
      refreshToken: tokens.RefreshToken,
      expiresIn: tokens.ExpiresIn,
      user,
    };
  } catch (err) {
    throw mapCognitoError(err);
  }
}

async function refreshSession({ refreshToken }, deps = {}) {
  const cognito = deps.cognitoClient || getCognitoClient();
  const env = getEnv();
  try {
    const res = await cognito.send(
      new InitiateAuthCommand({
        AuthFlow: 'REFRESH_TOKEN_AUTH',
        ClientId: env.cognitoClientId,
        AuthParameters: { REFRESH_TOKEN: refreshToken },
      })
    );
    const tokens = res.AuthenticationResult || {};
    return {
      idToken: tokens.IdToken,
      accessToken: tokens.AccessToken,
      expiresIn: tokens.ExpiresIn,
    };
  } catch (err) {
    throw mapCognitoError(err);
  }
}

async function getCurrentProfile(userId, deps = {}) {
  const user = await (deps.getUserById || userRepo.getUserById)(userId);
  const patientProfile = await (deps.getPatientProfile || userRepo.getPatientProfile)(userId);
  return { user, patientProfile };
}

async function updateCurrentProfile(userId, actorRole, updates, ip = '', deps = {}) {
  const patientProfile = await (deps.upsertPatientProfile || userRepo.upsertPatientProfile)(
    userId,
    updates
  );
  await (deps.recordAudit || recordAudit)({
    actorId: userId,
    actorRole,
    action: 'PATIENT_PROFILE_UPDATE',
    targetType: 'PatientProfile',
    targetId: userId,
    outcome: 'SUCCESS',
    ip,
  });
  return patientProfile;
}

module.exports = {
  registerPatient,
  confirmSignUp,
  initiateEmailOtpLogin,
  verifyEmailOtpLogin,
  refreshSession,
  getCurrentProfile,
  updateCurrentProfile,
};
