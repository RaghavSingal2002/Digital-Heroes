
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import {
  OrderStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { UpdateCustomerStatusDto } from './dto/update-customer-status.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ==========================================
  // DASHBOARD ANALYTICS
  // ==========================================

  async getDashboard() {
    const [
      totalOrders,
      pendingOrders,
      confirmedOrders,
      inProductionOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      revenue,
      totalCustomers,
      activeCustomers,
    ] = await Promise.all([
      this.prisma.order.count(),

      this.prisma.order.count({
        where: { status: OrderStatus.PENDING },
      }),

      this.prisma.order.count({
        where: { status: OrderStatus.CONFIRMED },
      }),

      this.prisma.order.count({
        where: { status: OrderStatus.IN_PRODUCTION },
      }),

      this.prisma.order.count({
        where: { status: OrderStatus.SHIPPED },
      }),

      this.prisma.order.count({
        where: { status: OrderStatus.DELIVERED },
      }),

      this.prisma.order.count({
        where: { status: OrderStatus.CANCELLED },
      }),

      // Revenue includes successfully paid orders only.
      this.prisma.order.aggregate({
        where: {
          paymentStatus: PaymentStatus.PAID,
        },
        _sum: {
          total: true,
        },
      }),

      this.prisma.user.count({
        where: { role: 'CUSTOMER' },
      }),

      this.prisma.user.count({
        where: {
          role: 'CUSTOMER',
          isActive: true,
        },
      }),
    ]);

    return {
      totalOrders,
      pendingOrders,
      confirmedOrders,
      inProductionOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      totalRevenue: Number(revenue._sum.total ?? 0),
      totalCustomers,
      activeCustomers,
    };
  }

  // ==========================================
  // ORDER MANAGEMENT
  // ==========================================

  // Paginated, searchable and filterable orders.

  async getAllOrders(
    page = 1,
    limit = 20,
    search?: string,
    status?: OrderStatus,
  ) {
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(
      100,
      Math.max(1, Math.floor(limit)),
    );

    const skip = (safePage - 1) * safeLimit;
    const searchTerm = search?.trim();

    const where: Prisma.OrderWhereInput = {
      ...(status ? { status } : {}),

      ...(searchTerm
        ? {
            OR: [
              {
                orderNumber: {
                  contains: searchTerm,
                  mode: 'insensitive',
                },
              },
              {
                user: {
                  fullName: {
                    contains: searchTerm,
                    mode: 'insensitive',
                  },
                },
              },
              {
                user: {
                  email: {
                    contains: searchTerm,
                    mode: 'insensitive',
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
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
        skip,
        take: safeLimit,
      }),

      this.prisma.order.count({ where }),
    ]);

    return {
      orders,
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  // Retrieve a particular order.

  async getOrderById(id: string) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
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

  // ==========================================
  // ORDER STATUS MANAGEMENT
  // ==========================================

  private validateOrderTransition(
    currentStatus: OrderStatus,
    nextStatus: OrderStatus,
    paymentStatus: PaymentStatus,
  ) {
    if (currentStatus === nextStatus) {
      throw new BadRequestException(
        'Order already has this status.',
      );
    }

    const allowedTransitions: Record<
      OrderStatus,
      OrderStatus[]
    > = {
      PENDING: [
        OrderStatus.CONFIRMED,
        OrderStatus.CANCELLED,
      ],

      CONFIRMED: [
        OrderStatus.IN_PRODUCTION,
        OrderStatus.CANCELLED,
      ],

      IN_PRODUCTION: [
        OrderStatus.SHIPPED,
      ],

      SHIPPED: [
        OrderStatus.DELIVERED,
      ],

      DELIVERED: [],

      CANCELLED: [],
    };

    if (
      !allowedTransitions[currentStatus].includes(nextStatus)
    ) {
      throw new BadRequestException(
        `Cannot change order status from ${currentStatus} to ${nextStatus}.`,
      );
    }

    // Unpaid orders cannot be confirmed or fulfilled.
    const fulfillmentStatuses: OrderStatus[] = [
      OrderStatus.CONFIRMED,
      OrderStatus.IN_PRODUCTION,
      OrderStatus.SHIPPED,
      OrderStatus.DELIVERED,
    ];

    if (
      fulfillmentStatuses.includes(nextStatus) &&
      paymentStatus !== PaymentStatus.PAID
    ) {
      throw new BadRequestException(
        'Only successfully paid orders can be confirmed or fulfilled.',
      );
    }

    // Paid orders must be refunded before cancellation.
    if (
      nextStatus === OrderStatus.CANCELLED &&
      paymentStatus === PaymentStatus.PAID
    ) {
      throw new BadRequestException(
        'Paid orders must be refunded before cancellation.',
      );
    }
  }

  async updateOrderStatus(
    id: string,
    dto: UpdateOrderStatusDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const existingOrder = await tx.order.findUnique({
        where: { id },
        select: {
          id: true,
          status: true,
          paymentStatus: true,
        },
      });

      if (!existingOrder) {
        throw new NotFoundException('Order not found.');
      }

      this.validateOrderTransition(
        existingOrder.status,
        dto.status,
        existingOrder.paymentStatus,
      );

      // Conditional update protects against stale concurrent updates.
      const updated = await tx.order.updateMany({
        where: {
          id,
          status: existingOrder.status,
          paymentStatus: existingOrder.paymentStatus,
        },
        data: {
          status: dto.status,
        },
      });

      if (updated.count !== 1) {
        throw new BadRequestException(
          'Order was modified by another request. Refresh and try again.',
        );
      }

      return tx.order.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          items: {
            include: {
              product: true,
              design: true,
            },
          },
        },
      });
    });
  }

  // ==========================================
  // CUSTOMER MANAGEMENT
  // ==========================================

  async getCustomers(search?: string) {
    const searchTerm = search?.trim();

    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',

      ...(searchTerm
        ? {
            OR: [
              {
                fullName: {
                  contains: searchTerm,
                  mode: 'insensitive',
                },
              },
              {
                email: {
                  contains: searchTerm,
                  mode: 'insensitive',
                },
              },
            ],
          }
        : {}),
    };

    const [customers, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: 100,
      }),

      this.prisma.user.count({ where }),
    ]);

    return {
      customers,
      total,
    };
  }

  async getCustomerById(id: string) {
    const customer = await this.prisma.user.findFirst({
      where: {
        id,
        role: 'CUSTOMER',
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
        createdAt: true,
        orders: {
          orderBy: {
            createdAt: 'desc',
          },
          take: 50,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            total: true,
            createdAt: true,
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found.');
    }

    return customer;
  }

  async updateCustomerStatus(
    id: string,
    dto: UpdateCustomerStatusDto,
  ) {
    const customer = await this.prisma.user.findFirst({
      where: {
        id,
        role: 'CUSTOMER',
      },
      select: {
        id: true,
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found.');
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        isActive: dto.isActive,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });
  }
}
