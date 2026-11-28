import {
  Controller,
  Post,
  Req,
  Headers,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { Request } from 'express';
import { RazorpayService } from './razorpay.service';
import { RazorpayWebhookService } from './razorpay-webhook.service';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

@Controller('payments/razorpay')
export class RazorpayWebhookController {
  constructor(
    private readonly razorpayService: RazorpayService,
    private readonly webhookService: RazorpayWebhookService,
  ) {}

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Req() req: RawBodyRequest,
    @Headers('x-razorpay-signature') signature: string,
    @Headers('x-razorpay-event-id') eventId: string,
  ) {
    const rawBody = req.rawBody;

    if (!rawBody || !signature || !eventId) {
      throw new BadRequestException(
        'Missing webhook body or required headers.',
      );
    }

    const isValid =
      this.razorpayService.verifyWebhookSignature(
        rawBody,
        signature,
      );

    if (!isValid) {
      throw new BadRequestException(
        'Invalid Razorpay webhook signature.',
      );
    }

    const payload = req.body;
    const event = payload?.event;

    if (typeof event !== 'string' || !event) {
      throw new BadRequestException('Invalid webhook event.');
    }

    return this.webhookService.handleWebhook(
      eventId,
      event,
      payload,
    );
  }
}
