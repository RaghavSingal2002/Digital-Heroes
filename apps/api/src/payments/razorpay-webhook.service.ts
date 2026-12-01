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

    const purchasedItems = orderItems.filter(
      (item) =>
        item.sourceCartItemId &&
        item.sourceCartItemUpdatedAt,
    );

    if (purchasedItems.length === 0) {
      return;
    }

    await Promise.all(
      purchasedItems.map((item) =>
        tx.cartItem.deleteMany({
          where: {
            id: item.sourceCartItemId!,
            cartId: cart.id,
            updatedAt: item.sourceCartItemUpdatedAt!,
          },
        }),
      ),
    );
  }

  async handleWebhook(
    eventId: string,
    event: string,
    payload: RazorpayWebhookPayload,
  ) {
    if (
      typeof eventId !== 'string' ||
      !eventId.trim() ||
      typeof event !== 'string' ||
      !event.trim()
    ) {
      throw new BadRequestException(
        'Missing webhook event information.',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.razorpayWebhookEvent.create({
          data: {
            eventId,
            event,
          },
        });

        if (event !== 'payment.captured') {
          return {
            received: true,
            message: `Webhook event ${event} recorded.`,
          };
        }

        const payment = payload?.payload?.payment?.entity;

        if (
          !payment ||
          typeof payment.id !== 'string' ||
          !payment.id.trim() ||
          typeof payment.order_id !== 'string' ||
          !payment.order_id.trim() ||
          !Number.isSafeInteger(payment.amount) ||
          payment.amount! <= 0 ||
          payment.currency !== 'INR' ||
          payment.status !== 'captured'
        ) {
          throw new BadRequestException(
            'Invalid or uncaptured payment webhook payload.',
          );
        }

        const order = await tx.order.findUnique({
          where: {
            razorpayOrderId: payment.order_id,
          },
        });

        if (!order) {
          throw new NotFoundException(
            'Matching application order was not found.',
          );
        }

        const expectedAmount = Math.round(
          Number(order.total) * 100,
        );

        if (
          !Number.isSafeInteger(expectedAmount) ||
          payment.amount !== expectedAmount
        ) {
          throw new BadRequestException(
            'Payment amount does not match the order.',
          );
        }

        if (order.paymentStatus === 'REFUNDED') {
          return {
            received: true,
            message:
              'Payment belongs to a refunded order. No changes made.',
          };
        }

        if (order.paymentStatus === 'PAID') {
          if (order.razorpayPaymentId !== payment.id) {
            throw new BadRequestException(
              'Order has already been paid using a different payment.',
            );
          }

          if (order.status !== 'CANCELLED') {
            await this.clearPurchasedCartItems(
              tx,
              order.id,
              order.userId,
            );
          }

          return {
            received: true,
            duplicate: true,
            message: 'Payment was already confirmed.',
          };
        }

        const updateResult = await tx.order.updateMany({
          where: {
            id: order.id,
            paymentStatus: 'PENDING',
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

        if (updateResult.count === 0) {
          const latestOrder = await tx.order.findUnique({
            where: { id: order.id },
          });

          if (!latestOrder) {
            throw new NotFoundException(
              'Order no longer exists.',
            );
          }

          if (latestOrder.paymentStatus === 'REFUNDED') {
            return {
              received: true,
              message: 'Order has already been refunded.',
            };
          }

          if (latestOrder.paymentStatus === 'PAID') {
            if (
              latestOrder.razorpayPaymentId !== payment.id
            ) {
              throw new BadRequestException(
                'Order has already been paid using a different payment.',
              );
            }

            if (latestOrder.status !== 'CANCELLED') {
              await this.clearPurchasedCartItems(
                tx,
                latestOrder.id,
                latestOrder.userId,
              );
            }

            return {
              received: true,
              duplicate: true,
              message: 'Payment was already confirmed.',
            };
          }

          throw new BadRequestException(
            'Order payment status changed. Manual verification is required.',
          );
        }

        if (order.status === 'CANCELLED') {
          return {
            received: true,
            paymentRecorded: true,
            refundRequired: true,
            message:
              'Payment captured for a cancelled order. Refund review is required.',
          };
        }

        await this.clearPurchasedCartItems(
          tx,
          order.id,
          order.userId,
        );

        return {
          received: true,
          message:
            'Payment captured and order updated successfully.',
        };
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const existingEvent =
          await this.prisma.razorpayWebhookEvent.findUnique({
            where: { eventId },
            select: { id: true },
          });

        if (existingEvent) {
          return {
            received: true,
            duplicate: true,
            message: 'Webhook event already processed.',
          };
        }
      }

      throw error;
    }
  }
}
