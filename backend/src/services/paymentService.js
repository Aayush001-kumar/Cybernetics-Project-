const crypto = require('crypto');
const Razorpay = require('razorpay');
const { v4: uuidv4 } = require('uuid');
const { getEnv } = require('../config/env');
const { PAYMENT_STATUS, ROLES } = require('../config/constants');
const {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} = require('../utils/errors');
const appointmentRepo = require('../repositories/appointmentRepository');
const paymentRepo = require('../repositories/paymentRepository');
const { recordAudit } = require('../repositories/auditRepository');

function getRazorpayClient() {
  const { razorpayKeyId, razorpayKeySecret } = getEnv();
  if (!razorpayKeyId || !razorpayKeySecret) {
    throw new ValidationError('Razorpay credentials are not configured');
  }
  return new Razorpay({ key_id: razorpayKeyId, key_secret: razorpayKeySecret });
}

function timingSafeHexMatch(expectedHex, providedHex) {
  if (!expectedHex || !providedHex || expectedHex.length !== providedHex.length) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(expectedHex, 'utf8'),
    Buffer.from(providedHex, 'utf8')
  );
}

function verifyRazorpaySignature({ orderId, paymentId, signature, secret }) {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexMatch(expected, signature);
}

function verifyWebhookSignature({ rawBody, signature, webhookSecret }) {
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexMatch(expected, signature);
}

async function createOrder(actor, { appointmentId }, ip = '', deps = {}) {
  const appt = await (deps.getAppointmentById || appointmentRepo.getAppointmentById)(
    appointmentId
  );
  if (!appt) {
    throw new NotFoundError('Appointment not found');
  }
  if (actor.role !== ROLES.ADMIN && appt.patientId !== actor.userId) {
    throw new ForbiddenError('Only the booking patient can pay for this appointment');
  }

  // Always compute amount server-side from doctor consultationFeeInr.
  const amountPaise = Math.max(100, Number(appt.consultationFeeInr || 500) * 100);
  const paymentId = uuidv4();
  const rzp = deps.razorpay || getRazorpayClient();

  const rzpOrder = await rzp.orders.create({
    amount: amountPaise,
    currency: 'INR',
    receipt: `rcpt_${paymentId.slice(0, 24)}`,
    notes: { appointmentId, patientId: appt.patientId },
  });

  const now = new Date().toISOString();
  const payment = {
    PK: `APPT#${appointmentId}`,
    SK: `PAYMENT#${paymentId}`,
    GSI1PK: `PATIENT#${appt.patientId}#PAYMENTS`,
    GSI1SK: `${now}#${paymentId}`,
    GSI2PK: `RZP_ORDER#${rzpOrder.id}`,
    GSI2SK: 'META',
    GSI3PK: 'ENTITY#PAYMENT',
    GSI3SK: `${now}#${paymentId}`,
    entityType: 'Payment',
    paymentId,
    appointmentId,
    patientId: appt.patientId,
    doctorId: appt.doctorId,
    amountPaise,
    currency: 'INR',
    razorpayOrderId: rzpOrder.id,
    status: PAYMENT_STATUS.CREATED,
    createdAt: now,
    updatedAt: now,
  };

  await (deps.putPayment || paymentRepo.putPayment)(payment);
  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'PAYMENT_ORDER_CREATED',
    targetType: 'Payment',
    targetId: paymentId,
    outcome: 'SUCCESS',
    metadata: { appointmentId, amountPaise, razorpayOrderId: rzpOrder.id },
    ip,
  });

  return {
    payment,
    razorpayKeyId: getEnv().razorpayKeyId,
  };
}

async function verifyPayment(
  actor,
  { razorpay_order_id, razorpay_payment_id, razorpay_signature },
  ip = '',
  deps = {}
) {
  const payment = await (deps.getPaymentByOrderId || paymentRepo.getPaymentByOrderId)(
    razorpay_order_id
  );
  if (!payment) {
    throw new NotFoundError('Payment order not found');
  }
  if (actor.role !== ROLES.ADMIN && payment.patientId !== actor.userId) {
    throw new ForbiddenError('Not authorized to verify this payment');
  }

  const secret = deps.razorpayKeySecret ?? getEnv().razorpayKeySecret;
  const isValid = verifyRazorpaySignature({
    orderId: razorpay_order_id,
    paymentId: razorpay_payment_id,
    signature: razorpay_signature,
    secret,
  });

  if (!isValid) {
    await (deps.updatePaymentStatus || paymentRepo.updatePaymentStatus)({
      appointmentId: payment.appointmentId,
      paymentId: payment.paymentId,
      status: PAYMENT_STATUS.FAILED,
      failureReason: 'Invalid Razorpay HMAC signature',
    });
    await (deps.recordAudit || recordAudit)({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'PAYMENT_VERIFY_FAILED',
      targetType: 'Payment',
      targetId: payment.paymentId,
      outcome: 'DENIED',
      ip,
    });
    throw new ValidationError('Invalid payment signature');
  }

  const updated = await (deps.updatePaymentStatus || paymentRepo.updatePaymentStatus)({
    appointmentId: payment.appointmentId,
    paymentId: payment.paymentId,
    status: PAYMENT_STATUS.PAID,
    razorpayPaymentId: razorpay_payment_id,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'PAYMENT_VERIFIED_PAID',
    targetType: 'Payment',
    targetId: payment.paymentId,
    outcome: 'SUCCESS',
    ip,
  });

  return updated;
}

async function recordPaymentFailure(actor, { razorpay_order_id, reason }, ip = '', deps = {}) {
  const payment = await (deps.getPaymentByOrderId || paymentRepo.getPaymentByOrderId)(
    razorpay_order_id
  );
  if (!payment) {
    throw new NotFoundError('Payment order not found');
  }
  if (actor.role !== ROLES.ADMIN && payment.patientId !== actor.userId) {
    throw new ForbiddenError('Not authorized to update this payment');
  }

  const updated = await (deps.updatePaymentStatus || paymentRepo.updatePaymentStatus)({
    appointmentId: payment.appointmentId,
    paymentId: payment.paymentId,
    status: PAYMENT_STATUS.FAILED,
    failureReason: reason,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'PAYMENT_FAILED',
    targetType: 'Payment',
    targetId: payment.paymentId,
    outcome: 'SUCCESS',
    metadata: { reason },
    ip,
  });

  return updated;
}

async function handleWebhook({ rawBody, signature, eventId }, ip = '', deps = {}) {
  const webhookSecret = deps.razorpayWebhookSecret ?? getEnv().razorpayWebhookSecret;
  if (!verifyWebhookSignature({ rawBody, signature, webhookSecret })) {
    throw new UnauthorizedError('Invalid Razorpay webhook signature');
  }

  const payload = JSON.parse(rawBody);
  const resolvedEventId = eventId || `${payload.event}_${payload.created_at || Date.now()}`;
  const claimed = await (deps.claimWebhookIdempotency || paymentRepo.claimWebhookIdempotency)(
    resolvedEventId
  );

  if (!claimed) {
    return { processed: true, deduplicated: true, eventId: resolvedEventId };
  }

  const payEntity = payload?.payload?.payment?.entity;
  if (payEntity?.order_id) {
    const payment = await (deps.getPaymentByOrderId || paymentRepo.getPaymentByOrderId)(
      payEntity.order_id
    );
    if (payment) {
      if (payload.event === 'payment.captured') {
        await (deps.updatePaymentStatus || paymentRepo.updatePaymentStatus)({
          appointmentId: payment.appointmentId,
          paymentId: payment.paymentId,
          status: PAYMENT_STATUS.PAID,
          razorpayPaymentId: payEntity.id,
        });
      } else if (payload.event === 'payment.failed') {
        await (deps.updatePaymentStatus || paymentRepo.updatePaymentStatus)({
          appointmentId: payment.appointmentId,
          paymentId: payment.paymentId,
          status: PAYMENT_STATUS.FAILED,
          failureReason: payEntity.error_description || 'Payment failed via webhook',
        });
      }
    }
  }

  await (deps.recordAudit || recordAudit)({
    actorId: 'razorpay-webhook',
    actorRole: 'system',
    action: `WEBHOOK_${payload.event || 'UNKNOWN'}`,
    targetType: 'Webhook',
    targetId: resolvedEventId,
    outcome: 'SUCCESS',
    ip,
  });

  return { processed: true, deduplicated: false, eventId: resolvedEventId };
}

async function refundPayment(actor, paymentId, { reason, amountPaise }, ip = '', deps = {}) {
  if (actor.role !== ROLES.ADMIN) {
    throw new ForbiddenError('Only admins can issue refunds');
  }

  const payment = await (deps.getPaymentById || paymentRepo.getPaymentById)(paymentId);
  if (!payment) {
    throw new NotFoundError('Payment not found');
  }
  if (payment.status !== PAYMENT_STATUS.PAID || !payment.razorpayPaymentId) {
    throw new ConflictError('Only PAID payments can be refunded');
  }

  const refundAmount = amountPaise || payment.amountPaise;
  if (refundAmount > payment.amountPaise) {
    throw new ValidationError('Refund amount exceeds original payment amount');
  }

  const rzp = deps.razorpay || getRazorpayClient();
  const rzpRefund = await rzp.payments.refund(payment.razorpayPaymentId, {
    amount: refundAmount,
    notes: { reason, initiatedBy: actor.userId },
  });

  const refundId = uuidv4();
  const now = new Date().toISOString();
  const refundRecord = {
    PK: `APPT#${payment.appointmentId}`,
    SK: `REFUND#${refundId}`,
    GSI1PK: `PAYMENT#${payment.paymentId}#REFUNDS`,
    GSI1SK: `${now}#${refundId}`,
    entityType: 'Refund',
    refundId,
    paymentId: payment.paymentId,
    appointmentId: payment.appointmentId,
    patientId: payment.patientId,
    amountPaise: refundAmount,
    razorpayRefundId: rzpRefund.id,
    reason,
    status: 'PROCESSED',
    initiatedBy: actor.userId,
    createdAt: now,
  };

  await (deps.putRefund || paymentRepo.putRefund)(refundRecord);

  const nextPayStatus =
    refundAmount < payment.amountPaise
      ? PAYMENT_STATUS.PARTIALLY_REFUNDED
      : PAYMENT_STATUS.REFUNDED;

  await (deps.updatePaymentStatus || paymentRepo.updatePaymentStatus)({
    appointmentId: payment.appointmentId,
    paymentId: payment.paymentId,
    status: nextPayStatus,
  });

  await (deps.recordAudit || recordAudit)({
    actorId: actor.userId,
    actorRole: actor.role,
    action: 'PAYMENT_REFUNDED',
    targetType: 'Refund',
    targetId: refundId,
    outcome: 'SUCCESS',
    metadata: { paymentId, amountPaise: refundAmount, reason },
    ip,
  });

  return { refund: refundRecord, paymentStatus: nextPayStatus };
}

async function listPayments(actor, query, deps = {}) {
  if (actor.role === ROLES.ADMIN) {
    return (deps.listAllPayments || paymentRepo.listAllPayments)(query);
  }
  return (deps.listPaymentsByPatient || paymentRepo.listPaymentsByPatient)(
    actor.userId,
    query
  );
}

module.exports = {
  verifyRazorpaySignature,
  verifyWebhookSignature,
  createOrder,
  verifyPayment,
  recordPaymentFailure,
  handleWebhook,
  refundPayment,
  listPayments,
};
