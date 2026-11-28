import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import Razorpay = require('razorpay');

import {
  createHmac,
  timingSafeEqual,
} from 'crypto';

@Injectable()
export class RazorpayService {
  private readonly razorpay: Razorpay;
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;

  constructor(
    private readonly configService: ConfigService,
  ) {
    this.keyId =
      this.configService.get<string>('RAZORPAY_KEY_ID') || '';

    this.keySecret =
      this.configService.get<string>('RAZORPAY_KEY_SECRET') || '';

    this.webhookSecret =
      this.configService.get<string>('RAZORPAY_WEBHOOK_SECRET') || '';

    // Checkout credentials are mandatory.
    if (!this.keyId || !this.keySecret) {
      throw new InternalServerErrorException(
        'Razorpay credentials are not configured.',
      );
    }

    this.razorpay = new Razorpay({
      key_id: this.keyId,
      key_secret: this.keySecret,
    });
  }

  /**
   * Returns the public Razorpay Key ID.
   * Safe to send to the frontend.
   */
  getKeyId(): string {
    return this.keyId;
  }

  /**
   * Creates a Razorpay payment order.
   * Amount must be supplied in paise.
   */
  async createPaymentOrder(
    amount: number,
    receipt: string,
  ) {
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      throw new InternalServerErrorException(
        'Invalid payment amount.',
      );
    }

    if (!receipt || receipt.length > 40) {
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

  /**
   * Fetches payment details directly from Razorpay.
   * Used to independently verify payment status.
   */
  async fetchPayment(paymentId: string) {
    if (!paymentId) {
      throw new InternalServerErrorException(
        'Payment ID is required.',
      );
    }

    return this.razorpay.payments.fetch(paymentId);
  }

  /**
   * Verifies Razorpay Checkout payment signature.
   * Formula: HMAC_SHA256(orderId|paymentId, keySecret)
   */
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

    const expectedSignature = createHmac(
      'sha256',
      this.keySecret,
    )
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const expected = Buffer.from(
      expectedSignature,
      'hex',
    );

    const received = Buffer.from(
      signature,
      'hex',
    );

    return (
      expected.length === received.length &&
      timingSafeEqual(expected, received)
    );
  }

  /**
   * Verifies Razorpay webhook signature.
   * rawBody must be the original, unmodified HTTP request body.
   */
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

    const expectedSignature = createHmac(
      'sha256',
      this.webhookSecret,
    )
      .update(rawBody)
      .digest('hex');

    const expected = Buffer.from(
      expectedSignature,
      'hex',
    );

    const received = Buffer.from(
      signature,
      'hex',
    );

    return (
      expected.length === received.length &&
      timingSafeEqual(expected, received)
    );
  }
}
