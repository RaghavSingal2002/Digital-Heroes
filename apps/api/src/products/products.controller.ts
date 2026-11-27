
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';

import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

import { SupabaseAuthGuard } from '../auth/guards/supabase-auth.guard';
import { AdminGuard } from './guards/admin.guard';

@Controller('products')
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
  ) {}

  // Public: List products
  @Get()
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,

    @Query('limit', new DefaultValuePipe(10), ParseIntPipe)
    limit: number,

    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.productsService.findAll(
      page,
      limit,
      search,
      category,
    );
  }

  // Public: Get product by UUID or slug
  @Get(':identifier')
  findOne(
    @Param('identifier') identifier: string,
  ) {
    return this.productsService.findOne(identifier);
  }

  // Admin: Create product
  @Post()
  @UseGuards(SupabaseAuthGuard, AdminGuard)
  create(
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(dto);
  }

  // Admin: Update product
  @Patch(':id')
  @UseGuards(SupabaseAuthGuard, AdminGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(id, dto);
  }

  // Admin: Delete product
  @Delete(':id')
  @UseGuards(SupabaseAuthGuard, AdminGuard)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.productsService.remove(id);
  }
}
