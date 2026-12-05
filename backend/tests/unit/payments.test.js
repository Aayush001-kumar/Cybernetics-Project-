const crypto = require('crypto');
const { mockClient } = require('aws-sdk-client-mock');
const {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} = require('@aws-sdk/lib-dynamodb');
const paymentService = require('../../src/services/paymentService');

const ddbMock = mockClient(DynamoDBDocumentClient);

beforeEach(() => {
  ddbMock.reset();
});

describe('Razorpay payment service (order, verify, failure, webhook, refund)', () => {
  const secret = 'rzp_test_secret_123';
  const webhookSecret = 'whsec_test_123';

  test('createOrder computes amountPaise server-side and saves Payment + lookup', async () => {
    ddbMock.on(GetCommand).resolves({
      Item: { appointmentId: 'appt-1', patientId: 'pat-1', doctorId: 'doc-1', consultationFeeInr: 750 },
    });
    ddbMock.on(TransactWriteCommand).resolves({});
    ddbMock.on(PutCommand).resolves({});

    const res = await paymentService.createOrder(
      { userId: 'pat-1', role: 'patient' },
      { appointmentId: 'appt-1' },
      '',
      {
        razorpay: {
          orders: { create: async (opts) => ({ id: 'order_rzp_1', amount: opts.amount }) },
        },
      }
    );

    expect(res.payment.amountPaise).toBe(75000);
    expect(res.payment.razorpayOrderId).toBe('order_rzp_1');
  });

  test('verifyPayment marks PAID on valid HMAC and FAILED on tampered signature', async () => {
    const orderId = 'order_rzp_1';
    const paymentId = 'pay_rzp_1';
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    ddbMock.on(QueryCommand).resolves({
      Items: [{ paymentId: 'p1', appointmentId: 'appt-1', patientId: 'pat-1', status: 'CREATED' }],
    });
    ddbMock.on(UpdateCommand).resolves({
      Attributes: { paymentId: 'p1', status: 'PAID' },
    });
    ddbMock.on(PutCommand).resolves({});

    const paid = await paymentService.verifyPayment(
      { userId: 'pat-1', role: 'patient' },
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSig,
      },
      '',
      { razorpayKeySecret: secret }
    );
    expect(paid.status).toBe('PAID');

    await expect(
      paymentService.verifyPayment(
        { userId: 'pat-1', role: 'patient' },
        {
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: '0'.repeat(64),
        },
        '',
        { razorpayKeySecret: secret }
      )
    ).rejects.toThrow('Invalid payment signature');
  });

  test('recordPaymentFailure persists failure reason', async () => {
    ddbMock.on(QueryCommand).resolves({
      Items: [{ paymentId: 'p1', appointmentId: 'appt-1', patientId: 'pat-1', status: 'CREATED' }],
    });
    ddbMock.on(UpdateCommand).resolves({
      Attributes: { paymentId: 'p1', status: 'FAILED', failureReason: 'Insufficient funds' },
    });
    ddbMock.on(PutCommand).resolves({});

    const res = await paymentService.recordPaymentFailure(
      { userId: 'pat-1', role: 'patient' },
      { razorpay_order_id: 'order_1', reason: 'Insufficient funds' }
    );
    expect(res.status).toBe('FAILED');
    expect(res.failureReason).toBe('Insufficient funds');
  });

  test('handleWebhook verifies signature and deduplicates repeated event IDs', async () => {
    const rawBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1' } } },
    });
    const sig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(QueryCommand).resolves({
      Items: [{ paymentId: 'p1', appointmentId: 'appt-1', status: 'CREATED' }],
    });
    ddbMock.on(UpdateCommand).resolves({ Attributes: { status: 'PAID' } });

    const first = await paymentService.handleWebhook(
      { rawBody, signature: sig, eventId: 'evt_1' },
      '',
      { razorpayWebhookSecret: webhookSecret }
    );
    expect(first.deduplicated).toBe(false);

    const dupErr = new Error('exists');
    dupErr.name = 'ConditionalCheckFailedException';
    ddbMock.on(PutCommand).rejects(dupErr);

    const second = await paymentService.handleWebhook(
      { rawBody, signature: sig, eventId: 'evt_1' },
      '',
      { razorpayWebhookSecret: webhookSecret }
    );
    expect(second.deduplicated).toBe(true);
  });

  test('refundPayment allows admin only and processes refund via Razorpay', async () => {
    await expect(
      paymentService.refundPayment({ userId: 'pat-1', role: 'patient' }, 'p1', { reason: 'Cancel' })
    ).rejects.toThrow('Only admins');

    ddbMock
      .on(GetCommand)
      .resolvesOnce({ Item: { paymentId: 'p1', appointmentId: 'appt-1' } })
      .resolvesOnce({
        Item: {
          paymentId: 'p1',
          appointmentId: 'appt-1',
          patientId: 'pat-1',
          amountPaise: 50000,
          razorpayPaymentId: 'pay_rzp_1',
          status: 'PAID',
        },
      });
    ddbMock.on(PutCommand).resolves({});
    ddbMock.on(UpdateCommand).resolves({ Attributes: { status: 'REFUNDED' } });

    const res = await paymentService.refundPayment(
      { userId: 'adm-1', role: 'admin' },
      'p1',
      { reason: 'Doctor unavailable' },
      '',
      {
        razorpay: {
          payments: { refund: async () => ({ id: 'rfnd_123' }) },
        },
      }
    );
    expect(res.paymentStatus).toBe('REFUNDED');
    expect(res.refund.razorpayRefundId).toBe('rfnd_123');
  });
});
