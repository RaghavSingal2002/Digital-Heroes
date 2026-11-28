
import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
  ParseIntPipe,
  DefaultValuePipe,
  BadRequestException,
} from '@nestjs/common';

import { OrderStatus } from '@prisma/client';

import { AdminService } from './admin.service';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { UpdateCustomerStatusDto } from './dto/update-customer-status.dto';

import { SupabaseAuthGuard } from '../auth/guards/supabase-auth.guard';
import { AdminGuard } from '../products/guards/admin.guard';

@Controller('admin')
@UseGuards(SupabaseAuthGuard, AdminGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
  ) {}

  // ==========================================
  // DASHBOARD ANALYTICS
  // ==========================================

  // GET /api/admin/dashboard
  @Get('dashboard')
  getDashboard() {
    return this.adminService.getDashboard();
  }

  // ==========================================
  // ORDER MANAGEMENT
  // ==========================================

  // GET /api/admin/orders?page=1&limit=20&search=test&status=PENDING
  @Get('orders')
  getAllOrders(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,

    @Query('limit', new DefaultValuePipe(20), ParseIntPipe)
    limit: number,

    @Query('search')
    search?: string,

    @Query('status')
    status?: string,
  ) {
    if (page < 1) {
      throw new BadRequestException(
        'Page must be at least 1.',
      );
    }

    if (limit < 1 || limit > 100) {
      throw new BadRequestException(
        'Limit must be between 1 and 100.',
      );
    }

    let validatedStatus: OrderStatus | undefined;

    if (status && status !== 'ALL') {
      if (
        !Object.values(OrderStatus).includes(
          status as OrderStatus,
        )
      ) {
        throw new BadRequestException(
          'Invalid order status.',
        );
      }

      validatedStatus = status as OrderStatus;
    }

    const normalizedSearch = search?.trim();

    if (normalizedSearch && normalizedSearch.length > 100) {
      throw new BadRequestException(
        'Search query cannot exceed 100 characters.',
      );
    }

    return this.adminService.getAllOrders(
      page,
      limit,
      normalizedSearch,
      validatedStatus,
    );
  }

  // GET /api/admin/orders/:id
  @Get('orders/:id')
  getOrderById(
    @Param('id', ParseUUIDPipe)
    id: string,
  ) {
    return this.adminService.getOrderById(id);
  }

  // PATCH /api/admin/orders/:id/status
  @Patch('orders/:id/status')
  updateOrderStatus(
    @Param('id', ParseUUIDPipe)
    id: string,

    @Body()
    dto: UpdateOrderStatusDto,
  ) {
    return this.adminService.updateOrderStatus(
      id,
      dto,
    );
  }

  // ==========================================
  // CUSTOMER MANAGEMENT
  // ==========================================

  // GET /api/admin/customers?search=test
  @Get('customers')
  getCustomers(
    @Query('search')
    search?: string,
  ) {
    const normalizedSearch = search?.trim();

    if (normalizedSearch && normalizedSearch.length > 100) {
      throw new BadRequestException(
        'Search query cannot exceed 100 characters.',
      );
    }

    return this.adminService.getCustomers(
      normalizedSearch,
    );
  }

  // GET /api/admin/customers/:id
  @Get('customers/:id')
  getCustomerById(
    @Param('id', ParseUUIDPipe)
    id: string,
  ) {
    return this.adminService.getCustomerById(id);
  }

  // PATCH /api/admin/customers/:id
  @Patch('customers/:id')
  updateCustomerStatus(
    @Param('id', ParseUUIDPipe)
    id: string,

    @Body()
    dto: UpdateCustomerStatusDto,
  ) {
    return this.adminService.updateCustomerStatus(
      id,
      dto,
    );
  }
}
