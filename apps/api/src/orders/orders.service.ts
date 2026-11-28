import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { RazorpayService } from '../payments/razorpay.service';
import { randomUUID } from 'crypto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
  ) {}

  // Create an application order and a Razorpay payment order.
  async createOrder(userId: string, dto: CreateOrderDto) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: true,
            design: true,
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Your cart is empty.');
    }

    for (const item of cart.items) {
      if (item.product.status !== 'ACTIVE') {
        throw new BadRequestException(
          `${item.product.name} is no longer available.`,
        );
      }
    }

    const subtotal = cart.items.reduce(
      (sum, item) =>
        sum + Number(item.unitPrice) * item.quantity,
      0,
    );

    const tax = 0;
    const total = Number((subtotal + tax).toFixed(2));
    const amountInPaise = Math.round(total * 100);

    if (
      !Number.isSafeInteger(amountInPaise) ||
      amountInPaise <= 0
    ) {
      throw new BadRequestException('Invalid order amount.');
    }

    const orderNumber = `DH-${Date.now()}-${randomUUID()
      .slice(0, 6)
      .toUpperCase()}`;

    // Create Razorpay order using the server-calculated amount.
    const razorpayOrder =
      await this.razorpayService.createPaymentOrder(
        amountInPaise,
        orderNumber,
      );

    // Save the application order without clearing the cart.
    const order = await this.prisma.order.create({
      data: {
        orderNumber,
        userId,
        subtotal,
        tax,
        total,
        shippingAddress: dto.shippingAddress,
        status: 'PENDING',
        paymentStatus: 'PENDING',
        paymentMethod: 'RAZORPAY',
        razorpayOrderId: razorpayOrder.id,

        items: {
          create: cart.items.map((item) => ({
            productId: item.productId,
            designId: item.designId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            total: Number(
              (Number(item.unitPrice) * item.quantity).toFixed(2),
            ),

            // Preserve the original cart item snapshot.
            sourceCartItemId: item.id,
            sourceCartItemUpdatedAt: item.updatedAt,
          })),
        },
      },
      include: {
        items: {
          include: {
            product: true,
            design: true,
          },
        },
      },
    });

    return {
      message: 'Payment order created successfully.',
      orderId: order.id,
      orderNumber: order.orderNumber,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: this.razorpayService.getKeyId(),
      order,
    };
  }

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

  // Verify Razorpay payment with both signature and Razorpay API.
  async verifyPayment(userId: string, dto: VerifyPaymentDto) {
    const order = await this.prisma.order.findFirst({
      where: {
        userId,
        razorpayOrderId: dto.razorpayOrderId,
      },
    });

    if (!order) {
      throw new NotFoundException('Payment order not found.');
    }

    // Verify the checkout signature first.
    const isValid =
      this.razorpayService.verifyPaymentSignature(
        dto.razorpayOrderId,
        dto.razorpayPaymentId,
        dto.razorpaySignature,
      );

    if (!isValid) {
      throw new BadRequestException('Invalid payment signature.');
    }

    // Independently fetch payment information from Razorpay.
    const payment = await this.razorpayService.fetchPayment(
      dto.razorpayPaymentId,
    );

    const expectedAmount = Math.round(
      Number(order.total) * 100,
    );

    // Confirm that the actual captured payment matches this order.
    if (
      payment.id !== dto.razorpayPaymentId ||
      payment.order_id !== dto.razorpayOrderId ||
      payment.status !== 'captured' ||
      payment.amount !== expectedAmount ||
      payment.currency !== 'INR'
    ) {
      throw new BadRequestException(
        'Payment is not captured or payment details do not match.',
      );
    }

    const updatedOrder = await this.prisma.$transaction(
      async (tx) => {
        const currentOrder = await tx.order.findFirst({
          where: {
            id: order.id,
            userId,
          },
        });

        if (!currentOrder) {
          throw new NotFoundException('Order not found.');
        }

        // Handle webhook-first confirmation or repeated requests.
        if (currentOrder.paymentStatus === 'PAID') {
          if (
            currentOrder.razorpayPaymentId !==
            dto.razorpayPaymentId
          ) {
            throw new BadRequestException(
              'This order has already been paid using a different payment.',
            );
          }

          // Safely clean up original cart items even if the webhook
          // confirmed payment before the frontend verification request.
          await this.clearPurchasedCartItems(
            tx,
            currentOrder.id,
            userId,
          );

          return tx.order.findUnique({
            where: { id: currentOrder.id },
            include: {
              items: {
                include: {
                  product: true,
                  design: true,
                },
              },
            },
          });
        }

        if (currentOrder.paymentStatus !== 'PENDING') {
          throw new BadRequestException(
            'This order is not awaiting payment.',
          );
        }

        if (currentOrder.status === 'CANCELLED') {
          throw new BadRequestException(
            'This order has been cancelled. Contact support regarding the captured payment.',
          );
        }

        // Conditional update protects against concurrent requests.
        const result = await tx.order.updateMany({
          where: {
            id: currentOrder.id,
            userId,
            paymentStatus: 'PENDING',
            status: {
              not: 'CANCELLED',
            },
          },
          data: {
            paymentStatus: 'PAID',
            paymentMethod: 'RAZORPAY',
            razorpayPaymentId: dto.razorpayPaymentId,
            razorpaySignature: dto.razorpaySignature,

            // Never move an order backwards in its fulfillment lifecycle.
            ...(currentOrder.status === 'PENDING'
              ? { status: 'CONFIRMED' as const }
              : {}),
          },
        });

        if (result.count !== 1) {
          // Another request may have confirmed the payment.
          const latestOrder = await tx.order.findUnique({
            where: { id: currentOrder.id },
          });

          if (
            latestOrder?.paymentStatus === 'PAID' &&
            latestOrder.razorpayPaymentId ===
              dto.razorpayPaymentId
          ) {
            await this.clearPurchasedCartItems(
              tx,
              currentOrder.id,
              userId,
            );

            return tx.order.findUnique({
              where: { id: currentOrder.id },
              include: {
                items: {
                  include: {
                    product: true,
                    design: true,
                  },
                },
              },
            });
          }

          throw new BadRequestException(
            'Payment has already been processed or the order is no longer awaiting payment.',
          );
        }

        // Remove only the original, unchanged cart items.
        await this.clearPurchasedCartItems(
          tx,
          currentOrder.id,
          userId,
        );

        return tx.order.findUnique({
          where: { id: currentOrder.id },
          include: {
            items: {
              include: {
                product: true,
                design: true,
              },
            },
          },
        });
      },
    );

    return {
      message: 'Payment verified successfully.',
      order: updatedOrder,
    };
  }

  // Get all orders belonging to the logged-in user.
  async getMyOrders(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      include: {
        items: {
          include: {
            product: true,
            design: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  // Get a particular order belonging to the logged-in user.
  async getOrderById(userId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        userId,
      },
      include: {
        items: {
          include: {
            product: true,
            design: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    return order;
  }
}
