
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

  constructor(private readonly configService: ConfigService) {
    this.keyId =
      this.configService.get<string>('RAZORPAY_KEY_ID') || '';

    this.keySecret =
      this.configService.get<string>('RAZORPAY_KEY_SECRET') || '';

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

  getKeyId(): string {
    return this.keyId;
  }

  async createPaymentOrder(amount: number, receipt: string) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new InternalServerErrorException(
        'Invalid payment amount.',
      );
    }

    return this.razorpay.orders.create({
      amount,
      currency: 'INR',
      receipt,
    });
  }

  verifyPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string,
  ): boolean {
    if (!orderId || !paymentId || !signature) {
      return false;
    }

    const expectedSignature = createHmac(
      'sha256',
      this.keySecret,
    )
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    try {
      const expected = Buffer.from(expectedSignature, 'hex');
      const received = Buffer.from(signature, 'hex');

      return (
        expected.length === received.length &&
        timingSafeEqual(expected, received)
      );
    } catch {
      return false;
    }
  }
}
