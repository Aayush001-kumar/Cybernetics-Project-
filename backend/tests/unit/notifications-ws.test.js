const { mockClient } = require('aws-sdk-client-mock');
const { SESClient, SendEmailCommand } = require('@aws-sdk/client-ses');
const {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} = require('@aws-sdk/client-apigatewaymanagementapi');
const {
  DynamoDBDocumentClient,
  DeleteCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const notificationService = require('../../src/services/notificationService');
const notifHandlers = require('../../src/handlers/notifications');
const wsHandlers = require('../../src/handlers/websocket');

const ddbMock = mockClient(DynamoDBDocumentClient);
const sesMock = mockClient(SESClient);
const wsMock = mockClient(ApiGatewayManagementApiClient);

beforeEach(() => {
  ddbMock.reset();
  sesMock.reset();
  wsMock.reset();
});

describe('notifications & WebSocket handlers', () => {
  test('notifyUser saves DynamoDB notification, sends SES email, and pushes WebSocket event', async () => {
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({ Items: [{ connectionId: 'conn-1' }] });
    sesMock.on(SendEmailCommand).resolves({ MessageId: 'm1' });
    wsMock.on(PostToConnectionCommand).resolves({});

    const notif = await notificationService.notifyUser(
      {
        userId: 'pat-1',
        toEmail: 'pat@test.com',
        type: 'APPOINTMENT_UPDATED',
        title: 'Confirmed',
        message: 'Your visit is confirmed.',
        relatedId: 'appt-1',
      },
      { sesClient: sesMock, wsClient: wsMock }
    );

    expect(notif.notificationId).toBeTruthy();
    expect(sesMock.commandCalls(SendEmailCommand)).toHaveLength(1);
    expect(wsMock.commandCalls(PostToConnectionCommand)).toHaveLength(1);
  });

  test('pushRealtimeEvent deletes stale 410 connection automatically', async () => {
    const goneErr = new Error('Gone');
    goneErr.name = 'GoneException';
    wsMock.on(PostToConnectionCommand).rejects(goneErr);
    ddbMock
      .on(QueryCommand)
      .resolvesOnce({ Items: [{ connectionId: 'stale-conn' }] })
      .resolvesOnce({ Items: [{ PK: 'WS#u1', SK: 'CONN#stale-conn' }] });
    ddbMock.on(DeleteCommand).resolves({});

    const res = await notificationService.pushRealtimeEvent(
      'u1',
      { type: 'PING' },
      { wsClient: wsMock }
    );
    expect(res.pushed).toBe(0);
    expect(ddbMock.commandCalls(DeleteCommand)).toHaveLength(1);
  });

  test('markAsRead enforces ownership and updates read flag', async () => {
    ddbMock.on(QueryCommand).resolves({
      Items: [{ PK: 'USER#pat-1#NOTIFS', SK: '2026#n1', userId: 'pat-1' }],
    });
    ddbMock.on(UpdateCommand).resolves({ Attributes: { read: true } });

    await expect(notificationService.markAsRead('pat-2', 'n1')).rejects.toThrow('Cannot modify');
    const updated = await notificationService.markAsRead('pat-1', 'n1');
    expect(updated.read).toBe(true);
  });

  test('WebSocket $connect validates JWT and $disconnect cleans up connection', async () => {
    const noToken = await wsHandlers.connectHandler({
      requestContext: { connectionId: 'c1' },
      queryStringParameters: {},
    });
    expect(noToken.statusCode).toBe(401);

    ddbMock.on(PutCommand).resolves({});
    const okConn = await wsHandlers.connectHandler(
      { requestContext: { connectionId: 'c1' }, queryStringParameters: { token: 'good' } },
      { verifyJwt: async () => ({ sub: 'u1' }) }
    );
    expect(okConn.statusCode).toBe(200);

    ddbMock.on(QueryCommand).resolves({ Items: [{ PK: 'WS#u1', SK: 'CONN#c1' }] });
    ddbMock.on(DeleteCommand).resolves({});
    const disc = await wsHandlers.disconnectHandler({ requestContext: { connectionId: 'c1' } });
    expect(disc.statusCode).toBe(200);

    const def = await wsHandlers.defaultHandler();
    expect(def.statusCode).toBe(200);

    const unauthNotif = await notifHandlers.listNotificationsHandler({ headers: {} });
    expect(unauthNotif.statusCode).toBe(401);
  });
});
