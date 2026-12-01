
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
  BadRequestException,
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

  @Get()
  findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe)
    page: number,

    @Query('limit', new DefaultValuePipe(10), ParseIntPipe)
    limit: number,

    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    if (page < 1 || page > 1000000) {
      throw new BadRequestException(
        'Page must be between 1 and 1000000.',
      );
    }

    if (limit < 1 || limit > 100) {
      throw new BadRequestException(
        'Limit must be between 1 and 100.',
      );
    }

    const normalizedSearch = search?.trim();
    const normalizedCategory = category?.trim();

    if (normalizedSearch && normalizedSearch.length > 100) {
      throw new BadRequestException(
        'Search query cannot exceed 100 characters.',
      );
    }

    if (normalizedCategory && normalizedCategory.length > 100) {
      throw new BadRequestException(
        'Category cannot exceed 100 characters.',
      );
    }

    return this.productsService.findAll(
      page,
      limit,
      normalizedSearch,
      normalizedCategory,
    );
  }

  @Get(':identifier')
  findOne(
    @Param('identifier') identifier: string,
  ) {
    return this.productsService.findOne(identifier);
  }

  @Post()
  @UseGuards(SupabaseAuthGuard, AdminGuard)
  create(
    @Body() dto: CreateProductDto,
  ) {
    return this.productsService.create(dto);
  }

  @Patch(':id')
  @UseGuards(SupabaseAuthGuard, AdminGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(SupabaseAuthGuard, AdminGuard)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.productsService.remove(id);
  }
}
