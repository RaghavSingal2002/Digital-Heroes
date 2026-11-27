import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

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

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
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

    // Save the application order. Do NOT clear the cart yet.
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

  // Verify Razorpay payment and clear the cart only after success.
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

    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('This payment has already been verified.');
    }

    if (order.paymentStatus !== 'PENDING') {
      throw new BadRequestException('This order is not awaiting payment.');
    }

    const isValid =
      this.razorpayService.verifyPaymentSignature(
        dto.razorpayOrderId,
        dto.razorpayPaymentId,
        dto.razorpaySignature,
      );

    if (!isValid) {
      throw new BadRequestException('Invalid payment signature.');
    }

    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      // Conditional update prevents two requests from confirming the
      // same pending order at the same time.
      const result = await tx.order.updateMany({
        where: {
          id: order.id,
          userId,
          paymentStatus: 'PENDING',
        },
        data: {
          paymentStatus: 'PAID',
          paymentMethod: 'RAZORPAY',
          razorpayPaymentId: dto.razorpayPaymentId,
          razorpaySignature: dto.razorpaySignature,
          status: 'CONFIRMED',
        },
      });

      if (result.count !== 1) {
        throw new BadRequestException(
          'Payment has already been processed or is no longer pending.',
        );
      }

      const cart = await tx.cart.findUnique({
        where: { userId },
        select: { id: true },
      });

      if (cart) {
        await tx.cartItem.deleteMany({
          where: { cartId: cart.id },
        });
      }

      return tx.order.findUnique({
        where: { id: order.id },
        include: {
          items: {
            include: {
              product: true,
              design: true,
            },
          },
        },
      });
    });

    return {
      message: 'Payment verified successfully.',
      order: updatedOrder,
    };
  }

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