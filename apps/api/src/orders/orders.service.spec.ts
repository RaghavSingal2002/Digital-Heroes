
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayService } from '../payments/razorpay.service';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: any;
  let razorpay: any;
  let tx: any;

  const userId = 'user-123';
  const orderId = 'order-123';
  const razorpayOrderId = 'rzp-order-123';
  const paymentId = 'pay-123';
  const signature = 'valid-signature';

  const cartItem = {
    id: 'cart-item-1',
    cartId: 'cart-1',
    productId: 'product-1',
    designId: null,
    quantity: 2,
    unitPrice: 499,
    updatedAt: new Date('2026-11-30T10:00:00Z'),
    product: {
      id: 'product-1',
      name: 'Custom T-Shirt',
      status: 'ACTIVE',
      basePrice: 499,
    },
    design: null,
  };

  const cart = {
    id: 'cart-1',
    userId,
    items: [cartItem],
  };

  const pendingOrder = {
    id: orderId,
    userId,
    orderNumber: 'DH-123456-ABCDEF',
    total: 998,
    status: 'PENDING',
    paymentStatus: 'PENDING',
    razorpayOrderId,
    razorpayPaymentId: null,
  };

  const capturedPayment = {
    id: paymentId,
    order_id: razorpayOrderId,
    status: 'captured',
    amount: 99800,
    currency: 'INR',
  };

  beforeEach(() => {
    tx = {
      order: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      cart: {
        findUnique: jest.fn(),
      },
      orderItem: {
        findMany: jest.fn(),
      },
      cartItem: {
        deleteMany: jest.fn(),
      },
    };

    prisma = {
      cart: {
        findUnique: jest.fn(),
      },
      order: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn(async (callback) => callback(tx)),
    };

    razorpay = {
      createPaymentOrder: jest.fn().mockResolvedValue({
        id: razorpayOrderId,
        amount: 99800,
        currency: 'INR',
      }),
      getKeyId: jest.fn().mockReturnValue('test-key-id'),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      fetchPayment: jest.fn().mockResolvedValue(capturedPayment),
    };

    service = new OrdersService(
      prisma as PrismaService,
      razorpay as RazorpayService,
    );
  });

  describe('createOrder', () => {
    const dto = {
      shippingAddress: {
        name: 'Test Customer',
        city: 'Jaipur',
        postalCode: '302001',
      },
      paymentMethod: 'RAZORPAY',
    };

    it('should reject an empty cart', async () => {
      prisma.cart.findUnique.mockResolvedValue({
        id: 'cart-1',
        items: [],
      });

      await expect(
        service.createOrder(userId, dto as any),
      ).rejects.toThrow(
        new BadRequestException('Your cart is empty.'),
      );

      expect(razorpay.createPaymentOrder).not.toHaveBeenCalled();
    });

    it('should reject when the cart does not exist', async () => {
      prisma.cart.findUnique.mockResolvedValue(null);

      await expect(
        service.createOrder(userId, dto as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject inactive products', async () => {
      prisma.cart.findUnique.mockResolvedValue({
        ...cart,
        items: [
          {
            ...cartItem,
            product: {
              ...cartItem.product,
              status: 'INACTIVE',
            },
          },
        ],
      });

      await expect(
        service.createOrder(userId, dto as any),
      ).rejects.toThrow('Custom T-Shirt is no longer available.');

      expect(razorpay.createPaymentOrder).not.toHaveBeenCalled();
    });

    it('should calculate the amount on the server and create a Razorpay order', async () => {
      prisma.cart.findUnique.mockResolvedValue(cart);

      prisma.order.create.mockResolvedValue({
        ...pendingOrder,
        items: [cartItem],
      });

      const result = await service.createOrder(userId, dto as any);

      expect(razorpay.createPaymentOrder).toHaveBeenCalledWith(
        99800,
        expect.stringMatching(/^DH-/),
      );

      expect(prisma.order.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId,
            subtotal: 998,
            total: 998,
            paymentStatus: 'PENDING',
            paymentMethod: 'RAZORPAY',
            razorpayOrderId,
            items: {
              create: [
                expect.objectContaining({
                  productId: 'product-1',
                  quantity: 2,
                  sourceCartItemId: 'cart-item-1',
                  sourceCartItemUpdatedAt: cartItem.updatedAt,
                }),
              ],
            },
          }),
        }),
      );

      expect(result.message).toBe('Payment order created successfully.');
      expect(result.razorpayOrderId).toBe(razorpayOrderId);
      expect(result.keyId).toBe('test-key-id');
    });

    it('should reject an invalid zero order amount', async () => {
      prisma.cart.findUnique.mockResolvedValue({
        ...cart,
        items: [
          {
            ...cartItem,
            quantity: 1,
            unitPrice: 0,
          },
        ],
      });

      await expect(
        service.createOrder(userId, dto as any),
      ).rejects.toThrow('Invalid order amount.');

      expect(razorpay.createPaymentOrder).not.toHaveBeenCalled();
    });
  });

  describe('verifyPayment', () => {
    const dto = {
      razorpayOrderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature,
    };

    const setupCartCleanup = () => {
      tx.cart.findUnique.mockResolvedValue({ id: 'cart-1' });
      tx.orderItem.findMany.mockResolvedValue([
        {
          sourceCartItemId: 'cart-item-1',
          sourceCartItemUpdatedAt: cartItem.updatedAt,
        },
      ]);
      tx.cartItem.deleteMany.mockResolvedValue({ count: 1 });
    };

    it('should reject when the order does not belong to the user', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow(NotFoundException);

      expect(razorpay.fetchPayment).not.toHaveBeenCalled();
    });

    it('should reject an invalid payment signature', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      razorpay.verifyPaymentSignature.mockReturnValue(false);

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow('Invalid payment signature.');

      expect(razorpay.fetchPayment).not.toHaveBeenCalled();
    });

    it('should reject payment details that do not match the order', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      razorpay.fetchPayment.mockResolvedValue({
        ...capturedPayment,
        amount: 50000,
      });

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow(
        'Payment is not captured or payment details do not match.',
      );

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should reject payments that are not captured', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      razorpay.fetchPayment.mockResolvedValue({
        ...capturedPayment,
        status: 'failed',
      });

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject payments with a different Razorpay order ID', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      razorpay.fetchPayment.mockResolvedValue({
        ...capturedPayment,
        order_id: 'different-order',
      });

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should mark a valid payment as PAID and remove original cart items', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      tx.order.findFirst.mockResolvedValue(pendingOrder);
      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const paidOrder = {
        ...pendingOrder,
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        razorpayPaymentId: paymentId,
      };

      tx.order.findUnique.mockResolvedValue(paidOrder);
      setupCartCleanup();

      const result = await service.verifyPayment(userId, dto);

      expect(tx.order.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: orderId,
            userId,
            paymentStatus: 'PENDING',
          }),
          data: expect.objectContaining({
            paymentStatus: 'PAID',
            paymentMethod: 'RAZORPAY',
            razorpayPaymentId: paymentId,
            razorpaySignature: signature,
            status: 'CONFIRMED',
          }),
        }),
      );

      expect(tx.cartItem.deleteMany).toHaveBeenCalledWith({
        where: {
          id: 'cart-item-1',
          cartId: 'cart-1',
          updatedAt: cartItem.updatedAt,
        },
      });

      expect(result.message).toBe('Payment verified successfully.');
      expect(result.order).toEqual(paidOrder);
    });

    it('should handle a repeated verification for the same successful payment', async () => {
      const alreadyPaidOrder = {
        ...pendingOrder,
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        razorpayPaymentId: paymentId,
      };

      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      tx.order.findFirst.mockResolvedValue(alreadyPaidOrder);
      tx.order.findUnique.mockResolvedValue(alreadyPaidOrder);
      setupCartCleanup();

      const result = await service.verifyPayment(userId, dto);

      expect(tx.order.updateMany).not.toHaveBeenCalled();
      expect(tx.cartItem.deleteMany).toHaveBeenCalled();
      expect(result.order).toEqual(alreadyPaidOrder);
    });

    it('should reject a different payment ID for an already paid order', async () => {
      const alreadyPaidOrder = {
        ...pendingOrder,
        paymentStatus: 'PAID',
        razorpayPaymentId: 'another-payment',
      };

      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      tx.order.findFirst.mockResolvedValue(alreadyPaidOrder);

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow(
        'This order has already been paid using a different payment.',
      );
    });

    it('should reject payment verification for a cancelled order', async () => {
      const cancelledOrder = {
        ...pendingOrder,
        status: 'CANCELLED',
      };

      prisma.order.findFirst.mockResolvedValue(cancelledOrder);
      tx.order.findFirst.mockResolvedValue(cancelledOrder);

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow(
        'This order has been cancelled. Contact support regarding the captured payment.',
      );
    });

    it('should reject an order that is not awaiting payment', async () => {
      const failedOrder = {
        ...pendingOrder,
        paymentStatus: 'FAILED',
      };

      prisma.order.findFirst.mockResolvedValue(failedOrder);
      tx.order.findFirst.mockResolvedValue(failedOrder);

      await expect(
        service.verifyPayment(userId, dto),
      ).rejects.toThrow('This order is not awaiting payment.');
    });

    it('should preserve modified cart items during cleanup', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);
      tx.order.findFirst.mockResolvedValue(pendingOrder);
      tx.order.updateMany.mockResolvedValue({ count: 1 });
      tx.order.findUnique.mockResolvedValue({
        ...pendingOrder,
        paymentStatus: 'PAID',
      });

      tx.cart.findUnique.mockResolvedValue({ id: 'cart-1' });
      tx.orderItem.findMany.mockResolvedValue([
        {
          sourceCartItemId: 'cart-item-1',
          sourceCartItemUpdatedAt: cartItem.updatedAt,
        },
      ]);
      tx.cartItem.deleteMany.mockResolvedValue({ count: 0 });

      await service.verifyPayment(userId, dto);

      expect(tx.cartItem.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: 'cart-item-1',
            updatedAt: cartItem.updatedAt,
          }),
        }),
      );
    });
  });

  describe('getMyOrders', () => {
    it('should return only the logged-in user orders', async () => {
      prisma.order.findMany.mockResolvedValue([pendingOrder]);

      const result = await service.getMyOrders(userId);

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        }),
      );

      expect(result).toEqual([pendingOrder]);
    });
  });

  describe('getOrderById', () => {
    it('should return an order belonging to the logged-in user', async () => {
      prisma.order.findFirst.mockResolvedValue(pendingOrder);

      const result = await service.getOrderById(userId, orderId);

      expect(prisma.order.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: orderId, userId },
        }),
      );

      expect(result).toEqual(pendingOrder);
    });

    it('should reject an order that does not belong to the user', async () => {
      prisma.order.findFirst.mockResolvedValue(null);

      await expect(
        service.getOrderById(userId, orderId),
      ).rejects.toThrow(
        new NotFoundException('Order not found.'),
      );
    });
  });
});
