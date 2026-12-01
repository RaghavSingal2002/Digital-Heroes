
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import { DesignsService } from './designs.service';
import { PrismaService } from '../prisma/prisma.service';

describe('DesignsService', () => {
  let service: DesignsService;

  const prisma = {
    design: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    product: {
      findUnique: jest.fn(),
    },
  };

  const design = {
    id: 'design-1',
    name: 'My Design',
    userId: 'user-1',
    productId: 'product-1',
    canvasData: { objects: [] },
    previewUrl: null,
    width: 800,
    height: 600,
    product: {
      id: 'product-1',
      status: ProductStatus.ACTIVE,
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DesignsService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<DesignsService>(DesignsService);
  });

  describe('create', () => {
    it('should create a design with an active product', async () => {
      prisma.product.findUnique.mockResolvedValue({
        id: 'product-1',
        status: ProductStatus.ACTIVE,
      });
      prisma.design.create.mockResolvedValue(design);

      const result = await service.create('user-1', {
        name: 'My Design',
        canvasData: { objects: [] },
        productId: 'product-1',
      });

      expect(result.data).toEqual(design);
      expect(prisma.design.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: 'My Design',
          productId: 'product-1',
          userId: 'user-1',
          width: 800,
          height: 600,
        }),
        include: { product: true },
      });
    });

    it('should create a design without a product', async () => {
      prisma.design.create.mockResolvedValue({
        ...design,
        productId: null,
      });

      await service.create('user-1', {
        name: 'My Design',
        canvasData: { objects: [] },
      });

      expect(prisma.product.findUnique).not.toHaveBeenCalled();
      expect(prisma.design.create).toHaveBeenCalled();
    });

    it('should reject a missing product', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      await expect(
        service.create('user-1', {
          name: 'My Design',
          canvasData: { objects: [] },
          productId: 'product-1',
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.design.create).not.toHaveBeenCalled();
    });

    it('should reject an inactive product', async () => {
      prisma.product.findUnique.mockResolvedValue({
        id: 'product-1',
        status: ProductStatus.DRAFT,
      });

      await expect(
        service.create('user-1', {
          name: 'My Design',
          canvasData: { objects: [] },
          productId: 'product-1',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.design.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return only the logged-in user designs', async () => {
      prisma.design.findMany.mockResolvedValue([design]);

      const result = await service.findAll('user-1');

      expect(result.data).toEqual([design]);
      expect(prisma.design.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        include: { product: true },
        orderBy: { updatedAt: 'desc' },
      });
    });
  });

  describe('findOne', () => {
    it('should return a design owned by the user', async () => {
      prisma.design.findUnique.mockResolvedValue(design);

      const result = await service.findOne('user-1', 'design-1');

      expect(result.data).toEqual(design);
    });

    it('should reject a missing design', async () => {
      prisma.design.findUnique.mockResolvedValue(null);

      await expect(
        service.findOne('user-1', 'design-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should prevent access to another users design', async () => {
      prisma.design.findUnique.mockResolvedValue(design);

      await expect(
        service.findOne('user-2', 'design-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('update', () => {
    it('should update an owned design', async () => {
      prisma.design.findUnique.mockResolvedValue(design);
      prisma.design.update.mockResolvedValue({
        ...design,
        name: 'Updated Design',
      });

      const result = await service.update('user-1', 'design-1', {
        name: 'Updated Design',
      });

      expect(result.data.name).toBe('Updated Design');
      expect(prisma.design.update).toHaveBeenCalled();
    });

    it('should reject updating a missing design', async () => {
      prisma.design.findUnique.mockResolvedValue(null);

      await expect(
        service.update('user-1', 'design-1', {
          name: 'Updated Design',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should prevent updating another users design', async () => {
      prisma.design.findUnique.mockResolvedValue(design);

      await expect(
        service.update('user-2', 'design-1', {
          name: 'Updated Design',
        }),
      ).rejects.toThrow(ForbiddenException);

      expect(prisma.design.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should delete an owned design', async () => {
      prisma.design.findUnique.mockResolvedValue(design);
      prisma.design.delete.mockResolvedValue(design);

      const result = await service.remove('user-1', 'design-1');

      expect(result.message).toBe('Design deleted successfully.');
      expect(prisma.design.delete).toHaveBeenCalledWith({
        where: { id: 'design-1' },
      });
    });

    it('should reject deleting a missing design', async () => {
      prisma.design.findUnique.mockResolvedValue(null);

      await expect(
        service.remove('user-1', 'design-1'),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.design.delete).not.toHaveBeenCalled();
    });

    it('should prevent deleting another users design', async () => {
      prisma.design.findUnique.mockResolvedValue(design);

      await expect(
        service.remove('user-2', 'design-1'),
      ).rejects.toThrow(ForbiddenException);

      expect(prisma.design.delete).not.toHaveBeenCalled();
    });
  });
});
