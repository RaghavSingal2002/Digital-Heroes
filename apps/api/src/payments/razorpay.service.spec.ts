import { ConfigService } from '@nestjs/config';
import { InternalServerErrorException } from '@nestjs/common';
import { createHmac } from 'crypto';
import Razorpay = require('razorpay');
import { RazorpayService } from './razorpay.service';

jest.mock('razorpay', () =>
  jest.fn().mockImplementation(() => ({
    orders: {
      create: jest.fn(),
    },
    payments: {
      fetch: jest.fn(),
    },
  })),
);

describe('RazorpayService', () => {
  const keyId = 'rzp_test_example';
  const keySecret = 'test_key_secret';
  const webhookSecret = 'test_webhook_secret';

  const createConfig = (
    values: Record<string, string | undefined> = {},
  ) =>
    ({
      get: jest.fn((key: string) => values[key]),
    }) as unknown as ConfigService;

  const createService = (
    values: Record<string, string | undefined> = {},
  ) =>
    new RazorpayService(
      createConfig({
        RAZORPAY_KEY_ID: keyId,
        RAZORPAY_KEY_SECRET: keySecret,
        RAZORPAY_WEBHOOK_SECRET: webhookSecret,
        ...values,
      }),
    );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should initialize with valid credentials', () => {
    const service = createService();

    expect(service).toBeInstanceOf(RazorpayService);
    expect(service.getKeyId()).toBe(keyId);
    expect(Razorpay).toHaveBeenCalled();
  });

  it('should reject missing Razorpay checkout credentials', () => {
    expect(
      () => createService({ RAZORPAY_KEY_ID: '' }),
    ).toThrow(InternalServerErrorException);

    expect(
      () => createService({ RAZORPAY_KEY_SECRET: '' }),
    ).toThrow(InternalServerErrorException);
  });

  it('should reject missing webhook secret in production', () => {
    expect(() =>
      createService({
        NODE_ENV: 'production',
        RAZORPAY_WEBHOOK_SECRET: '',
      }),
    ).toThrow('Razorpay webhook secret is not configured.');
  });

  it('should initialize without webhook secret outside production', () => {
    const service = createService({
      NODE_ENV: 'test',
      RAZORPAY_WEBHOOK_SECRET: '',
    });

    expect(service).toBeInstanceOf(RazorpayService);
  });

  it('should verify a valid payment signature', () => {
    const service = createService();
    const orderId = 'order_test_123';
    const paymentId = 'pay_test_123';

    const signature = createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      service.verifyPaymentSignature(
        orderId,
        paymentId,
        signature,
      ),
    ).toBe(true);
  });

  it('should reject an invalid payment signature', () => {
    const service = createService();

    expect(
      service.verifyPaymentSignature(
        'order_test_123',
        'pay_test_123',
        'invalid-signature',
      ),
    ).toBe(false);
  });

  it('should reject a tampered payment signature', () => {
    const service = createService();
    const signature = createHmac('sha256', keySecret)
      .update('order_test_123|pay_test_123')
      .digest('hex');

    expect(
      service.verifyPaymentSignature(
        'order_test_123',
        'pay_different',
        signature,
      ),
    ).toBe(false);
  });

  it('should verify a valid webhook signature', () => {
    const service = createService();
    const rawBody = Buffer.from(
      JSON.stringify({ event: 'payment.captured' }),
    );

    const signature = createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    expect(
      service.verifyWebhookSignature(rawBody, signature),
    ).toBe(true);
  });

  it('should reject an invalid webhook signature', () => {
    const service = createService();
    const rawBody = Buffer.from('{"event":"payment.captured"}');

    expect(
      service.verifyWebhookSignature(rawBody, 'invalid'),
    ).toBe(false);
  });

  it('should reject a webhook signature when the webhook secret is missing', () => {
    const service = createService({
      NODE_ENV: 'test',
      RAZORPAY_WEBHOOK_SECRET: '',
    });

    expect(
      service.verifyWebhookSignature(
        Buffer.from('test'),
        'a'.repeat(64),
      ),
    ).toBe(false);
  });

  it('should reject invalid payment amounts', async () => {
    const service = createService();

    await expect(
      service.createPaymentOrder(0, 'receipt_123'),
    ).rejects.toThrow('Invalid payment amount.');

    await expect(
      service.createPaymentOrder(10.5, 'receipt_123'),
    ).rejects.toThrow('Invalid payment amount.');
  });

  it('should reject invalid receipt values', async () => {
    const service = createService();

    await expect(
      service.createPaymentOrder(1000, ''),
    ).rejects.toThrow('Invalid Razorpay receipt.');

    await expect(
      service.createPaymentOrder(1000, 'a'.repeat(41)),
    ).rejects.toThrow('Invalid Razorpay receipt.');
  });

  it('should reject an empty payment ID', async () => {
    const service = createService();

    await expect(
      service.fetchPayment(''),
    ).rejects.toThrow('Payment ID is required.');
  });
});