
import { Module } from '@nestjs/common';

import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { AuthModule } from '../auth/auth.module';

import { RazorpayService } from '../payments/razorpay.service';
import { RazorpayWebhookController } from '../payments/razorpay-webhook.controller';
import { RazorpayWebhookService } from '../payments/razorpay-webhook.service';

@Module({
  imports: [AuthModule],
  controllers: [
    OrdersController,
    RazorpayWebhookController,
  ],
  providers: [
    OrdersService,
    RazorpayService,
    RazorpayWebhookService,
  ],
})
export class OrdersModule {}
