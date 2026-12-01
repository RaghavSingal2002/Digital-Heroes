
import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RazorpayWebhookService } from './razorpay-webhook.service';

describe('RazorpayWebhookService', () => {
  let service: RazorpayWebhookService;

  const mockOrder = {
    id: 'app-order-123',
    userId: 'user-123',
    razorpayOrderId: 'order_123',
    razorpayPaymentId: null,
    paymentStatus: 'PENDING',
    status: 'PENDING',
    total: 499,
  };

  const txMock = {
    razorpayWebhookEvent: {
      create: jest.fn(),
    },
    order: {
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

  const prismaMock = {
    $transaction: jest.fn(),
    razorpayWebhookEvent: {
      findUnique: jest.fn(),
    },
  };

  const validPayload = {
    payload: {
      payment: {
        entity: {
          id: 'pay_123',
          order_id: 'order_123',
          amount: 49900,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    txMock.razorpayWebhookEvent.create.mockResolvedValue({
      id: 'event-record-123',
    });

    txMock.order.findUnique.mockResolvedValue({ ...mockOrder });
    txMock.order.updateMany.mockResolvedValue({ count: 1 });

    // No cart is needed for these payment-processing tests.
    txMock.cart.findUnique.mockResolvedValue(null);
    txMock.orderItem.findMany.mockResolvedValue([]);
    txMock.cartItem.deleteMany.mockResolvedValue({ count: 0 });

    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof txMock) => Promise<unknown>) =>
        callback(txMock),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RazorpayWebhookService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<RazorpayWebhookService>(
      RazorpayWebhookService,
    );
  });

  it('should process a successful captured payment', async () => {
    const result = await service.handleWebhook(
      'event_123',
      'payment.captured',
      validPayload,
    );

    expect(txMock.razorpayWebhookEvent.create).toHaveBeenCalledWith({
      data: {
        eventId: 'event_123',
        event: 'payment.captured',
      },
    });

    expect(txMock.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'app-order-123',
        paymentStatus: 'PENDING',
      },
      data: {
        paymentStatus: 'PAID',
        paymentMethod: 'RAZORPAY',
        razorpayPaymentId: 'pay_123',
        status: 'CONFIRMED',
      },
    });

    expect(result).toEqual({
      received: true,
      message: 'Payment captured and order updated successfully.',
    });
  });

  it('should handle a duplicate webhook event', async () => {
    prismaMock.$transaction.mockRejectedValue({
      code: 'P2002',
    });

    prismaMock.razorpayWebhookEvent.findUnique.mockResolvedValue({
      id: 'existing-event-123',
    });

    const result = await service.handleWebhook(
      'event_123',
      'payment.captured',
      validPayload,
    );

    expect(result).toEqual({
      received: true,
      duplicate: true,
      message: 'Webhook event already processed.',
    });

    expect(
      prismaMock.razorpayWebhookEvent.findUnique,
    ).toHaveBeenCalledWith({
      where: { eventId: 'event_123' },
      select: { id: true },
    });
  });

  it('should reject an invalid captured payment payload', async () => {
    await expect(
      service.handleWebhook(
        'event_invalid',
        'payment.captured',
        {},
      ),
    ).rejects.toThrow(BadRequestException);

    expect(txMock.order.updateMany).not.toHaveBeenCalled();
  });

  it('should reject a payment with an incorrect amount', async () => {
    const incorrectPayload = {
      payload: {
        payment: {
          entity: {
            ...validPayload.payload.payment.entity,
            amount: 10000,
          },
        },
      },
    };

    await expect(
      service.handleWebhook(
        'event_wrong_amount',
        'payment.captured',
        incorrectPayload,
      ),
    ).rejects.toThrow('Payment amount does not match the order.');

    expect(txMock.order.updateMany).not.toHaveBeenCalled();
  });

  it('should record a captured payment for a cancelled order and flag refund review', async () => {
    txMock.order.findUnique.mockResolvedValue({
      ...mockOrder,
      status: 'CANCELLED',
    });

    const result = await service.handleWebhook(
      'event_cancelled',
      'payment.captured',
      validPayload,
    );

    expect(txMock.order.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'app-order-123',
        paymentStatus: 'PENDING',
      },
      data: {
        paymentStatus: 'PAID',
        paymentMethod: 'RAZORPAY',
        razorpayPaymentId: 'pay_123',
        status: 'CANCELLED',
      },
    });

    expect(result).toEqual({
      received: true,
      paymentRecorded: true,
      refundRequired: true,
      message:
        'Payment captured for a cancelled order. Refund review is required.',
    });
  });
});
