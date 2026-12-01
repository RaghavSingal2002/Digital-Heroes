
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

  private async createUniqueSlug(
    name: string,
    excludeProductId?: string,
  ): Promise<string> {
    const baseSlug = this.generateSlug(name);

    if (!baseSlug) {
      throw new BadRequestException(
        'Product name must contain letters or numbers.',
      );
    }

    let slug = baseSlug;
    let counter = 1;

    while (
      await this.prisma.product.findFirst({
        where: {
          slug,
          ...(excludeProductId
            ? { id: { not: excludeProductId } }
            : {}),
        },
        select: { id: true },
      })
    ) {
      counter++;
      slug = `${baseSlug}-${counter}`;
    }

    return slug;
  }

  async findAll(
    page = 1,
    limit = 10,
    search?: string,
    category?: string,
  ) {
    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      page < 1 ||
      page > 1000000 ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Invalid pagination values.',
      );
    }

    const skip = (page - 1) * limit;

    if (!Number.isSafeInteger(skip)) {
      throw new BadRequestException(
        'Invalid pagination offset.',
      );
    }

    const searchTerm = search?.trim();
    const categoryTerm = category?.trim();

    if (searchTerm && searchTerm.length > 100) {
      throw new BadRequestException(
        'Search query cannot exceed 100 characters.',
      );
    }

    if (categoryTerm && categoryTerm.length > 100) {
      throw new BadRequestException(
        'Category cannot exceed 100 characters.',
      );
    }

    const where: Prisma.ProductWhereInput = {
      status: ProductStatus.ACTIVE,
    };

    if (searchTerm) {
      where.OR = [
        {
          name: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (categoryTerm) {
      where.category = {
        equals: categoryTerm,
        mode: 'insensitive',
      };
    }

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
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

  async create(dto: CreateProductDto) {
    const slug = await this.createUniqueSlug(dto.name);

    try {
      const product = await this.prisma.product.create({
        data: {
          name: dto.name.trim(),
          slug,
          description: dto.description.trim(),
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

  async update(id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Product not found.');
    }

    const updatedName =
      dto.name !== undefined ? dto.name.trim() : existing.name;

    const slug =
      dto.name !== undefined && updatedName !== existing.name
        ? await this.createUniqueSlug(updatedName, id)
        : existing.slug;

    try {
      const product = await this.prisma.product.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && {
            name: updatedName,
            slug,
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
        (error.code === 'P2003' || error.code === 'P2014')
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
