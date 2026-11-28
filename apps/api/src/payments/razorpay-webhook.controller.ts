
import {
  Controller,
  Post,
  Req,
  Headers,
  BadRequestException,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';

import { Request } from 'express';
import { RazorpayService } from './razorpay.service';
import { RazorpayWebhookService } from './razorpay-webhook.service';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

@Controller('payments/razorpay')
export class RazorpayWebhookController {
  private readonly logger = new Logger(RazorpayWebhookController.name);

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
      this.logger.warn('Webhook rejected: missing body or required headers.');

      throw new BadRequestException(
        'Missing webhook body or required headers.',
      );
    }

    // Verify Razorpay webhook signature using the original raw request body.
    const isValid = this.razorpayService.verifyWebhookSignature(
      rawBody,
      signature,
    );

    if (!isValid) {
      this.logger.warn('Webhook rejected: invalid signature.');

      throw new BadRequestException(
        'Invalid Razorpay webhook signature.',
      );
    }

    const payload = req.body;
    const event = payload?.event;

    if (typeof event !== 'string' || !event) {
      this.logger.warn('Webhook rejected: invalid event payload.');

      throw new BadRequestException('Invalid webhook event.');
    }

    this.logger.log(
      `Signature verified. Event: ${event}, Event ID: ${eventId}`,
    );

    // Process the verified webhook event.
    const result = await this.webhookService.handleWebhook(
      eventId,
      event,
      payload,
    );

    this.logger.log(
      `Successfully processed event: ${event}, Event ID: ${eventId}`,
    );

    return result;
  }
}
