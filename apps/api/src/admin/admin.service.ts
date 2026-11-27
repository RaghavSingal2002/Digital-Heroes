
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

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
    ] = await Promise.all([
      this.prisma.order.count(),

      this.prisma.order.count({
        where: { status: 'PENDING' },
      }),

      this.prisma.order.count({
        where: { status: 'CONFIRMED' },
      }),

      this.prisma.order.count({
        where: { status: 'IN_PRODUCTION' },
      }),

      this.prisma.order.count({
        where: { status: 'SHIPPED' },
      }),

      this.prisma.order.count({
        where: { status: 'DELIVERED' },
      }),

      this.prisma.order.count({
        where: { status: 'CANCELLED' },
      }),

      this.prisma.order.aggregate({
        where: {
          status: { not: 'CANCELLED' },
        },
        _sum: {
          total: true,
        },
      }),

      this.prisma.user.count({
        where: { role: 'CUSTOMER' },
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
    };
  }

  // ==========================================
  // ORDER MANAGEMENT
  // ==========================================

  // Retrieve all customer orders
  async getAllOrders() {
    return this.prisma.order.findMany({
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
    });
  }

  // Retrieve a particular order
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

  // Update order status
  async updateOrderStatus(
    id: string,
    dto: UpdateOrderStatusDto,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    return this.prisma.order.update({
      where: { id },
      data: {
        status: dto.status,
      },
    });
  }

  // ==========================================
  // CUSTOMER MANAGEMENT
  // ==========================================

  // Retrieve and search customers
  async getCustomers(search?: string) {
    const customers = await this.prisma.user.findMany({
      where: {
        role: 'CUSTOMER',

        ...(search?.trim()
          ? {
              OR: [
                {
                  fullName: {
                    contains: search.trim(),
                    mode: 'insensitive',
                  },
                },
                {
                  email: {
                    contains: search.trim(),
                    mode: 'insensitive',
                  },
                },
              ],
            }
          : {}),
      },

      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        createdAt: true,
      },

      orderBy: {
        createdAt: 'desc',
      },
    });

    return {
      total: customers.length,
      customers,
    };
  }

  // Retrieve a particular customer with order history
  async getCustomerById(id: string) {
    const customer = await this.prisma.user.findFirst({
      where: {
        id,
        role: 'CUSTOMER',
      },

      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        createdAt: true,

        orders: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            createdAt: true,
          },

          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found.');
    }

    return customer;
  }

  // Activate or deactivate a customer
  async updateCustomerStatus(
    id: string,
    dto: UpdateCustomerStatusDto,
  ) {
    const customer = await this.prisma.user.findFirst({
      where: {
        id,
        role: 'CUSTOMER',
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
        fullName: true,
        email: true,
        isActive: true,
      },
    });
  }
}
