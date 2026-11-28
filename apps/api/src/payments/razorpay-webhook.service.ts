import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

interface RazorpayWebhookPayload {
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };
    };
  };
}

@Injectable()
export class RazorpayWebhookService {
  constructor(private readonly prisma: PrismaService) {}

  // Remove only the original cart items included in the paid order.
  // New or modified cart items are preserved.
  private async clearPurchasedCartItems(
    tx: Prisma.TransactionClient,
    orderId: string,
    userId: string,
  ): Promise<void> {
    const [cart, orderItems] = await Promise.all([
      tx.cart.findUnique({
        where: { userId },
        select: { id: true },
      }),

      tx.orderItem.findMany({
        where: { orderId },
        select: {
          sourceCartItemId: true,
          sourceCartItemUpdatedAt: true,
        },
      }),
    ]);

    if (!cart) {
      return;
    }

    for (const item of orderItems) {
      if (
        !item.sourceCartItemId ||
        !item.sourceCartItemUpdatedAt
      ) {
        continue;
      }

      await tx.cartItem.deleteMany({
        where: {
          id: item.sourceCartItemId,
          cartId: cart.id,
          updatedAt: item.sourceCartItemUpdatedAt,
        },
      });
    }
  }

  async handleWebhook(
    eventId: string,
    event: string,
    payload: RazorpayWebhookPayload,
  ) {
    if (!eventId || !event) {
      throw new BadRequestException(
        'Missing webhook event information.',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Store the event. Unique eventId prevents duplicate processing.
        await tx.razorpayWebhookEvent.create({
          data: {
            eventId,
            event,
          },
        });

        // Record other events without confirming an order.
        if (event !== 'payment.captured') {
          return {
            received: true,
            message: `Webhook event ${event} recorded.`,
          };
        }

        const payment = payload?.payload?.payment?.entity;

        if (
          !payment?.id ||
          !payment.order_id ||
          typeof payment.amount !== 'number' ||
          !payment.currency ||
          payment.status !== 'captured'
        ) {
          throw new BadRequestException(
            'Invalid or uncaptured payment webhook payload.',
          );
        }

        const order = await tx.order.findFirst({
          where: {
            razorpayOrderId: payment.order_id,
          },
        });

        if (!order) {
          throw new NotFoundException(
            'Matching application order was not found.',
          );
        }

        // Verify the captured amount against the server-side order.
        const expectedAmount = Math.round(
          Number(order.total) * 100,
        );

        if (
          payment.amount !== expectedAmount ||
          payment.currency !== 'INR'
        ) {
          throw new BadRequestException(
            'Payment amount or currency does not match the order.',
          );
        }

        // Never overwrite a refunded payment.
        if (order.paymentStatus === 'REFUNDED') {
          return {
            received: true,
            message: 'Payment belongs to a refunded order. No changes made.',
          };
        }

        // An already-paid order must match the same Razorpay payment.
        if (order.paymentStatus === 'PAID') {
          if (order.razorpayPaymentId !== payment.id) {
            throw new BadRequestException(
              'Order has already been paid using a different payment.',
            );
          }

          await this.clearPurchasedCartItems(
            tx,
            order.id,
            order.userId,
          );

          return {
            received: true,
            duplicate: true,
            message: 'Payment was already confirmed.',
          };
        }

        // Confirm payment without moving the order backwards.
        await tx.order.update({
          where: {
            id: order.id,
          },
          data: {
            paymentStatus: 'PAID',
            paymentMethod: 'RAZORPAY',
            razorpayPaymentId: payment.id,

            status:
              order.status === 'PENDING'
                ? 'CONFIRMED'
                : order.status,
          },
        });

        // Clean up only unchanged cart items from this order.
        await this.clearPurchasedCartItems(
          tx,
          order.id,
          order.userId,
        );

        return {
          received: true,
          message: 'Payment captured and order updated successfully.',
        };
      });
    } catch (error) {
      // Razorpay may deliver the same event more than once.
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        return {
          received: true,
          duplicate: true,
          message: 'Webhook event already processed.',
        };
      }

      throw error;
    }
  }
}
