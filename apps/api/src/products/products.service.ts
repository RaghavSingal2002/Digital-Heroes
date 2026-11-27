import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Prisma, ProductStatus } from '@prisma/client';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  private async createUniqueSlug(name: string): Promise<string> {
    const baseSlug = this.generateSlug(name);

    if (!baseSlug) {
      throw new BadRequestException(
        'Product name must contain letters or numbers.',
      );
    }

    let slug = baseSlug;
    let counter = 1;

    while (await this.prisma.product.findUnique({
      where: { slug },
      select: { id: true },
    })) {
      counter++;
      slug = `${baseSlug}-${counter}`;
    }

    return slug;
  }

  // Get active products with search, filtering and pagination
  async findAll(
    page = 1,
    limit = 10,
    search?: string,
    category?: string,
  ) {
    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Invalid pagination values. Limit must be between 1 and 100.',
      );
    }

    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.ACTIVE,
    };

    if (search?.trim()) {
      where.OR = [
        { name: { contains: search.trim(), mode: 'insensitive' } },
        { description: { contains: search.trim(), mode: 'insensitive' } },
      ];
    }

    if (category?.trim()) {
      where.category = {
        equals: category.trim(),
        mode: 'insensitive',
      };
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),

      this.prisma.product.count({ where }),
    ]);

    return {
      message: 'Products retrieved successfully.',
      data: products,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get a single active product by ID or slug
  async findOne(identifier: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        status: ProductStatus.ACTIVE,
        OR: [
          { id: identifier },
          { slug: identifier },
        ],
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return {
      message: 'Product retrieved successfully.',
      data: product,
    };
  }

  // Create a product
  async create(dto: CreateProductDto) {
    const slug = await this.createUniqueSlug(dto.name);

    try {
      const product = await this.prisma.product.create({
        data: {
          name: dto.name.trim(),
          slug,
          description: dto.description?.trim(),
          category: dto.category.trim(),
          basePrice: new Prisma.Decimal(dto.basePrice),
          status: dto.status ?? ProductStatus.DRAFT,
          metadata: dto.metadata ?? Prisma.JsonNull,
        },
      });

      return {
        message: 'Product created successfully.',
        data: product,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A product with this slug already exists.',
        );
      }

      throw error;
    }
  }

  // Update a product
  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Product not found.');
    }

    const product = await this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && {
          name: dto.name.trim(),
          slug: await this.createUniqueSlug(dto.name),
        }),
        ...(dto.description !== undefined && {
          description: dto.description.trim(),
        }),
        ...(dto.category !== undefined && {
          category: dto.category.trim(),
        }),
        ...(dto.basePrice !== undefined && {
          basePrice: new Prisma.Decimal(dto.basePrice),
        }),
        ...(dto.status !== undefined && {
          status: dto.status,
        }),
        ...(dto.metadata !== undefined && {
          metadata: dto.metadata,
        }),
      },
    });

    return {
      message: 'Product updated successfully.',
      data: product,
    };
  }

  // Delete a product
  async remove(id: string) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Product not found.');
    }

    try {
      await this.prisma.product.delete({
        where: { id },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'This product is already associated with designs or orders. Archive it instead of deleting it.',
        );
      }

      throw error;
    }

    return {
      message: 'Product deleted successfully.',
    };
  }
}
