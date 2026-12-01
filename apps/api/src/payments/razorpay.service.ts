import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Razorpay = require('razorpay');
import { createHmac, timingSafeEqual } from 'crypto';

@Injectable()
export class RazorpayService {
  private readonly razorpay: Razorpay;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(private readonly configService: ConfigService) {
    this.keyId =
      this.configService.get<string>('RAZORPAY_KEY_ID') || '';

    this.keySecret =
      this.configService.get<string>('RAZORPAY_KEY_SECRET') || '';

    this.webhookSecret =
      this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') || '';

    const nodeEnv =
      this.configService.get<string>('NODE_ENV') ||
      process.env.NODE_ENV;

    if (!this.keyId || !this.keySecret) {
      throw new InternalServerErrorException(
        'Razorpay credentials are not configured.',
      );
    }

    if (nodeEnv === 'production' && !this.webhookSecret) {
      throw new InternalServerErrorException(
        'Razorpay webhook secret is not configured.',
      );
    }

    this.razorpay = new Razorpay({
      key_id: this.keyId,
      key_secret: this.keySecret,
    });
  }

  getKeyId(): string {
    return this.keyId;
  }

  async createPaymentOrder(amount: number, receipt: string) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new InternalServerErrorException(
        'Invalid payment amount.',
      );
    }

    if (
      typeof receipt !== 'string' ||
      !receipt.trim() ||
      receipt.length > 40
    ) {
      throw new InternalServerErrorException(
        'Invalid Razorpay receipt.',
      );
    }

    return this.razorpay.orders.create({
      amount,
      currency: 'INR',
      receipt,
    });
  }

  async fetchPayment(paymentId: string) {
    if (typeof paymentId !== 'string' || !paymentId.trim()) {
      throw new InternalServerErrorException(
        'Payment ID is required.',
      );
    }

    return this.razorpay.payments.fetch(paymentId);
  }

  verifyPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    if (
      !orderId ||
      !paymentId ||
      !signature ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      return false;
    }

    const expected = createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest();

    const received = Buffer.from(signature, 'hex');

    return (
      expected.length === received.length &&
      timingSafeEqual(expected, received)
    );
  }

  verifyWebhookSignature(
    rawBody: Buffer,
    signature: string,
  ): boolean {
    if (
      !this.webhookSecret ||
      !Buffer.isBuffer(rawBody) ||
      !signature ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      return false;
    }

    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest();

    const received = Buffer.from(signature, 'hex');

    return (
      expected.length === received.length &&
      timingSafeEqual(expected, received)
    );
  }
}