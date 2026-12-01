
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { Prisma, ProductStatus } from '@prisma/client';

import { CreateDesignDto } from './dto/create-design.dto';
import { UpdateDesignDto } from './dto/update-design.dto';

@Injectable()
export class DesignsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateDesignDto) {
    if (dto.productId) {
      const product = await this.prisma.product.findUnique({
        where: {
          id: dto.productId,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!product) {
        throw new NotFoundException('Selected product not found.');
      }

      if (product.status !== ProductStatus.ACTIVE) {
        throw new BadRequestException(
          'Cannot create a design for an inactive product.',
        );
      }
    }

    const design = await this.prisma.design.create({
      data: {
        name: dto.name.trim(),
        canvasData: dto.canvasData as Prisma.InputJsonValue,
        ...(dto.productId && {
          productId: dto.productId,
        }),
        previewUrl: dto.previewUrl,
        width: dto.width ?? 800,
        height: dto.height ?? 600,
        userId,
      },
      include: {
        product: true,
      },
    });

    return {
      message: 'Design saved successfully.',
      data: design,
    };
  }

  async findAll(userId: string) {
    const designs = await this.prisma.design.findMany({
      where: {
        userId,
      },
      include: {
        product: true,
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    return {
      message: 'Designs retrieved successfully.',
      data: designs,
    };
  }

  async findOne(userId: string, designId: string) {
    const design = await this.prisma.design.findUnique({
      where: {
        id: designId,
      },
      include: {
        product: true,
      },
    });

    if (!design) {
      throw new NotFoundException('Design not found.');
    }

    if (design.userId !== userId) {
      throw new ForbiddenException(
        'You cannot access this design.',
      );
    }

    return {
      message: 'Design retrieved successfully.',
      data: design,
    };
  }

  async update(
    userId: string,
    designId: string,
    dto: UpdateDesignDto,
  ) {
    const existing = await this.prisma.design.findUnique({
      where: {
        id: designId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Design not found.');
    }

    if (existing.userId !== userId) {
      throw new ForbiddenException(
        'You cannot update this design.',
      );
    }

    const design = await this.prisma.design.update({
      where: {
        id: designId,
      },
      data: {
        ...(dto.name !== undefined && {
          name: dto.name.trim(),
        }),
        ...(dto.canvasData !== undefined && {
          canvasData: dto.canvasData as Prisma.InputJsonValue,
        }),
        ...(dto.previewUrl !== undefined && {
          previewUrl: dto.previewUrl,
        }),
        ...(dto.width !== undefined && {
          width: dto.width,
        }),
        ...(dto.height !== undefined && {
          height: dto.height,
        }),
      },
      include: {
        product: true,
      },
    });

    return {
      message: 'Design updated successfully.',
      data: design,
    };
  }

  async remove(userId: string, designId: string) {
    const existing = await this.prisma.design.findUnique({
      where: {
        id: designId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Design not found.');
    }

    if (existing.userId !== userId) {
      throw new ForbiddenException(
        'You cannot delete this design.',
      );
    }

    await this.prisma.design.delete({
      where: {
        id: designId,
      },
    });

    return {
      message: 'Design deleted successfully.',
    };
  }
}
