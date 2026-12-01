
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus, PaymentStatus } from '@prisma/client';

describe('AdminService', () => {
  let service: AdminService;
  let prisma: any;
  let tx: any;

  const orderId = 'order-123';
  const customerId = 'customer-123';

  const pendingOrder = {
    id: orderId,
    status: OrderStatus.PENDING,
    paymentStatus: PaymentStatus.PAID,
  };

  const paidOrder = {
    id: orderId,
    status: OrderStatus.CONFIRMED,
    paymentStatus: PaymentStatus.PAID,
  };

  beforeEach(() => {
    tx = {
      order: {
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    prisma = {
      order: {
        count: jest.fn(),
        aggregate: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        updateMany: jest.fn(),
      },
      user: {
        count: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (callback) => callback(tx)),
    };

    service = new AdminService(prisma as PrismaService);
  });

  describe('getDashboard', () => {
    it('should return dashboard metrics and paid revenue', async () => {
      prisma.order.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1);

      prisma.order.aggregate.mockResolvedValue({
        _sum: { total: 12500 },
      });

      prisma.user.count
        .mockResolvedValueOnce(8)
        .mockResolvedValueOnce(6);

      const result = await service.getDashboard();

      expect(result).toEqual({
        totalOrders: 10,
        pendingOrders: 2,
        confirmedOrders: 2,
        inProductionOrders: 2,
        shippedOrders: 1,
        deliveredOrders: 2,
        cancelledOrders: 1,
        totalRevenue: 12500,
        totalCustomers: 8,
        activeCustomers: 6,
      });

      expect(prisma.order.aggregate).toHaveBeenCalledWith({
        where: { paymentStatus: PaymentStatus.PAID },
        _sum: { total: true },
      });
    });

    it('should return zero revenue when there are no paid orders', async () => {
      prisma.order.count.mockResolvedValue(0);
      prisma.order.aggregate.mockResolvedValue({
        _sum: { total: null },
      });
      prisma.user.count.mockResolvedValue(0);

      const result = await service.getDashboard();

      expect(result.totalRevenue).toBe(0);
    });
  });

  describe('getAllOrders', () => {
    it('should return paginated orders', async () => {
      const orders = [{ id: orderId }];

      prisma.order.findMany.mockResolvedValue(orders);
      prisma.order.count.mockResolvedValue(45);

      const result = await service.getAllOrders(2, 10);

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
          orderBy: { createdAt: 'desc' },
        }),
      );

      expect(result).toEqual({
        orders,
        pagination: {
          total: 45,
          page: 2,
          limit: 10,
          totalPages: 5,
        },
      });
    });

    it('should apply order status and search filters', async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      await service.getAllOrders(
        1,
        20,
        '  customer@example.com  ',
        OrderStatus.PENDING,
      );

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: OrderStatus.PENDING,
            OR: [
              {
                orderNumber: {
                  contains: 'customer@example.com',
                  mode: 'insensitive',
                },
              },
              {
                user: {
                  fullName: {
                    contains: 'customer@example.com',
                    mode: 'insensitive',
                  },
                },
              },
              {
                user: {
                  email: {
                    contains: 'customer@example.com',
                    mode: 'insensitive',
                  },
                },
              },
            ],
          },
        }),
      );
    });

    it('should normalize invalid page and limit values', async () => {
      prisma.order.findMany.mockResolvedValue([]);
      prisma.order.count.mockResolvedValue(0);

      const result = await service.getAllOrders(-5, 500);

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 100,
        }),
      );

      expect(result.pagination).toEqual({
        total: 0,
        page: 1,
        limit: 100,
        totalPages: 0,
      });
    });
  });

  describe('getOrderById', () => {
    it('should return an order by ID', async () => {
      prisma.order.findUnique.mockResolvedValue(pendingOrder);

      const result = await service.getOrderById(orderId);

      expect(result).toEqual(pendingOrder);
    });

    it('should throw when the order does not exist', async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(
        service.getOrderById(orderId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateOrderStatus', () => {
    it('should allow a paid PENDING order to become CONFIRMED', async () => {
      tx.order.findUnique
        .mockResolvedValueOnce(pendingOrder)
        .mockResolvedValueOnce({
          ...pendingOrder,
          status: OrderStatus.CONFIRMED,
        });

      tx.order.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.updateOrderStatus(orderId, {
        status: OrderStatus.CONFIRMED,
      } as any);

      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: orderId,
          status: OrderStatus.PENDING,
          paymentStatus: PaymentStatus.PAID,
        },
        data: { status: OrderStatus.CONFIRMED },
      });

      expect(result.status).toBe(OrderStatus.CONFIRMED);
    });

    it('should reject confirmation of an unpaid order', async () => {
      tx.order.findUnique.mockResolvedValue({
        ...pendingOrder,
        paymentStatus: PaymentStatus.PENDING,
      });

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.CONFIRMED,
        } as any),
      ).rejects.toThrow(
        'Only successfully paid orders can be confirmed or fulfilled.',
      );

      expect(tx.order.updateMany).not.toHaveBeenCalled();
    });

    it('should reject cancellation of a paid order', async () => {
      tx.order.findUnique.mockResolvedValue(paidOrder);

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.CANCELLED,
        } as any),
      ).rejects.toThrow(
        'Paid orders must be refunded before cancellation.',
      );
    });

    it('should reject invalid status transitions', async () => {
      tx.order.findUnique.mockResolvedValue({
        ...paidOrder,
        status: OrderStatus.DELIVERED,
      });

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.SHIPPED,
        } as any),
      ).rejects.toThrow(
        'Cannot change order status from DELIVERED to SHIPPED.',
      );
    });

    it('should reject an unchanged order status', async () => {
      tx.order.findUnique.mockResolvedValue(pendingOrder);

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.PENDING,
        } as any),
      ).rejects.toThrow('Order already has this status.');
    });

    it('should reject an update when the order does not exist', async () => {
      tx.order.findUnique.mockResolvedValue(null);

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.CONFIRMED,
        } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject a stale concurrent status update', async () => {
      tx.order.findUnique.mockResolvedValue(pendingOrder);
      tx.order.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.CONFIRMED,
        } as any),
      ).rejects.toThrow(
        'Order was modified by another request. Refresh and try again.',
      );
    });

    it('should reject moving a CANCELLED order to another status', async () => {
      tx.order.findUnique.mockResolvedValue({
        ...pendingOrder,
        status: OrderStatus.CANCELLED,
      });

      await expect(
        service.updateOrderStatus(orderId, {
          status: OrderStatus.CONFIRMED,
        } as any),
      ).rejects.toThrow(
        'Cannot change order status from CANCELLED to CONFIRMED.',
      );
    });
  });

  describe('getCustomers', () => {
    it('should return only customer accounts', async () => {
      const customers = [{ id: customerId, role: 'CUSTOMER' }];

      prisma.user.findMany.mockResolvedValue(customers);
      prisma.user.count.mockResolvedValue(1);

      const result = await service.getCustomers();

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { role: 'CUSTOMER' },
          take: 100,
          orderBy: { createdAt: 'desc' },
        }),
      );

      expect(result).toEqual({
        customers,
        total: 1,
      });
    });

    it('should filter customers by name or email', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await service.getCustomers('  test@example.com  ');

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            role: 'CUSTOMER',
            OR: [
              {
                fullName: {
                  contains: 'test@example.com',
                  mode: 'insensitive',
                },
              },
              {
                email: {
                  contains: 'test@example.com',
                  mode: 'insensitive',
                },
              },
            ],
          },
        }),
      );
    });
  });

  describe('getCustomerById', () => {
    it('should return a customer by ID', async () => {
      const customer = {
        id: customerId,
        role: 'CUSTOMER',
      };

      prisma.user.findFirst.mockResolvedValue(customer);

      const result = await service.getCustomerById(customerId);

      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: customerId,
            role: 'CUSTOMER',
          },
        }),
      );

      expect(result).toEqual(customer);
    });

    it('should reject when the customer does not exist', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.getCustomerById(customerId),
      ).rejects.toThrow(
        new NotFoundException('Customer not found.'),
      );
    });
  });

  describe('updateCustomerStatus', () => {
    it('should deactivate an existing customer', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: customerId,
      });

      prisma.user.update.mockResolvedValue({
        id: customerId,
        role: 'CUSTOMER',
        isActive: false,
      });

      const result = await service.updateCustomerStatus(customerId, {
        isActive: false,
      } as any);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: customerId },
          data: { isActive: false },
        }),
      );

      expect(result.isActive).toBe(false);
    });

    it('should activate an existing customer', async () => {
      prisma.user.findFirst.mockResolvedValue({
        id: customerId,
      });

      prisma.user.update.mockResolvedValue({
        id: customerId,
        role: 'CUSTOMER',
        isActive: true,
      });

      const result = await service.updateCustomerStatus(customerId, {
        isActive: true,
      } as any);

      expect(result.isActive).toBe(true);
    });

    it('should reject updates for non-customer accounts', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.updateCustomerStatus(customerId, {
          isActive: false,
        } as any),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });
});
