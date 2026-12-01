
import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import { ProductsService } from './products.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ProductsService', () => {
  let service: ProductsService;

  const prisma = {
    product: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const sampleProduct = {
    id: 'product-1',
    name: 'Custom T-Shirt',
    slug: 'custom-t-shirt',
    description: 'Custom printed T-Shirt',
    category: 'Clothing',
    basePrice: new Prisma.Decimal(499),
    status: ProductStatus.ACTIVE,
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<ProductsService>(ProductsService);
  });

  describe('findAll', () => {
    it('should return active products with pagination', async () => {
      prisma.product.findMany.mockResolvedValue([sampleProduct]);
      prisma.product.count.mockResolvedValue(1);

      const result = await service.findAll(1, 10);

      expect(result.data).toEqual([sampleProduct]);
      expect(result.pagination).toEqual({
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      });

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { status: ProductStatus.ACTIVE },
          skip: 0,
          take: 10,
        }),
      );
    });

    it('should filter products by search term', async () => {
      prisma.product.findMany.mockResolvedValue([sampleProduct]);
      prisma.product.count.mockResolvedValue(1);

      await service.findAll(1, 10, 'shirt');

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              {
                name: {
                  contains: 'shirt',
                  mode: 'insensitive',
                },
              },
              {
                description: {
                  contains: 'shirt',
                  mode: 'insensitive',
                },
              },
            ],
          }),
        }),
      );
    });

    it('should filter products by category', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(0);

      await service.findAll(1, 10, undefined, 'Clothing');

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            category: {
              equals: 'Clothing',
              mode: 'insensitive',
            },
          }),
        }),
      );
    });

    it('should calculate pagination correctly', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.product.count.mockResolvedValue(25);

      const result = await service.findAll(2, 10);

      expect(result.pagination).toEqual({
        total: 25,
        page: 2,
        limit: 10,
        totalPages: 3,
      });

      expect(prisma.product.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        }),
      );
    });

    it('should reject invalid page numbers', async () => {
      await expect(service.findAll(0, 10)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject invalid limits', async () => {
      await expect(service.findAll(1, 101)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject excessively long search queries', async () => {
      await expect(
        service.findAll(1, 10, 'a'.repeat(101)),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject excessively long categories', async () => {
      await expect(
        service.findAll(1, 10, undefined, 'a'.repeat(101)),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findOne', () => {
    it('should find an active product by identifier', async () => {
      prisma.product.findFirst.mockResolvedValue(sampleProduct);

      const result = await service.findOne('product-1');

      expect(result.data).toEqual(sampleProduct);
      expect(prisma.product.findFirst).toHaveBeenCalledWith({
        where: {
          status: ProductStatus.ACTIVE,
          OR: [
            { id: 'product-1' },
            { slug: 'product-1' },
          ],
        },
      });
    });

    it('should reject products that are not found or inactive', async () => {
      prisma.product.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing-product')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('should create a product with a generated slug', async () => {
      prisma.product.findFirst.mockResolvedValue(null);
      prisma.product.create.mockResolvedValue(sampleProduct);

      const result = await service.create({
        name: 'Custom T-Shirt',
        description: 'Custom printed T-Shirt',
        category: 'Clothing',
        basePrice: 499,
        status: ProductStatus.ACTIVE,
      });

      expect(result.data).toEqual(sampleProduct);

      expect(prisma.product.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: 'Custom T-Shirt',
          slug: 'custom-t-shirt',
          description: 'Custom printed T-Shirt',
          category: 'Clothing',
          basePrice: new Prisma.Decimal(499),
          status: ProductStatus.ACTIVE,
          metadata: Prisma.JsonNull,
        }),
      });
    });

    it('should generate a unique slug when the original already exists', async () => {
      prisma.product.findFirst
        .mockResolvedValueOnce({ id: 'existing-product' })
        .mockResolvedValueOnce(null);

      prisma.product.create.mockResolvedValue({
        ...sampleProduct,
        slug: 'custom-t-shirt-2',
      });

      await service.create({
        name: 'Custom T-Shirt',
        description: 'Another T-Shirt',
        category: 'Clothing',
        basePrice: 599,
      });

      expect(prisma.product.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          slug: 'custom-t-shirt-2',
        }),
      });
    });

    it('should reject product names without letters or numbers', async () => {
      await expect(
        service.create({
          name: '!!!',
          description: 'Test',
          category: 'Test',
          basePrice: 100,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should default new products to DRAFT status', async () => {
      prisma.product.findFirst.mockResolvedValue(null);
      prisma.product.create.mockResolvedValue({
        ...sampleProduct,
        status: ProductStatus.DRAFT,
      });

      await service.create({
        name: 'New Product',
        description: 'Test description',
        category: 'Accessories',
        basePrice: 299,
      });

      expect(prisma.product.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: ProductStatus.DRAFT,
        }),
      });
    });
  });

  describe('update', () => {
    it('should update product details', async () => {
      prisma.product.findUnique.mockResolvedValue(sampleProduct);
      prisma.product.update.mockResolvedValue({
        ...sampleProduct,
        name: 'Updated T-Shirt',
        description: 'Updated description',
      });

      const result = await service.update('product-1', {
        name: 'Updated T-Shirt',
        description: 'Updated description',
      });

      expect(result.data.name).toBe('Updated T-Shirt');

      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 'product-1' },
        data: expect.objectContaining({
          name: 'Updated T-Shirt',
          slug: 'updated-t-shirt',
          description: 'Updated description',
        }),
      });
    });

    it('should preserve the existing slug when the name is unchanged', async () => {
      prisma.product.findUnique.mockResolvedValue(sampleProduct);
      prisma.product.update.mockResolvedValue(sampleProduct);

      await service.update('product-1', {
        name: 'Custom T-Shirt',
      });

      expect(prisma.product.findFirst).not.toHaveBeenCalled();

      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 'product-1' },
        data: {
          name: 'Custom T-Shirt',
          slug: 'custom-t-shirt',
        },
      });
    });

    it('should reject updating a missing product', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      await expect(
        service.update('missing-product', {
          name: 'Updated Product',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should generate a new unique slug when the name changes', async () => {
      prisma.product.findUnique.mockResolvedValue(sampleProduct);
      prisma.product.findFirst.mockResolvedValue(null);
      prisma.product.update.mockResolvedValue({
        ...sampleProduct,
        name: 'Premium Hoodie',
        slug: 'premium-hoodie',
      });

      await service.update('product-1', {
        name: 'Premium Hoodie',
      });

      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 'product-1' },
        data: {
          name: 'Premium Hoodie',
          slug: 'premium-hoodie',
        },
      });
    });
  });

  describe('remove', () => {
    it('should delete an existing product', async () => {
      prisma.product.findUnique.mockResolvedValue(sampleProduct);
      prisma.product.delete.mockResolvedValue(sampleProduct);

      const result = await service.remove('product-1');

      expect(result.message).toBe('Product deleted successfully.');

      expect(prisma.product.delete).toHaveBeenCalledWith({
        where: { id: 'product-1' },
      });
    });

    it('should reject deleting a missing product', async () => {
      prisma.product.findUnique.mockResolvedValue(null);

      await expect(service.remove('missing-product')).rejects.toThrow(
        NotFoundException,
      );

      expect(prisma.product.delete).not.toHaveBeenCalled();
    });

    it('should reject deleting a product referenced by another record', async () => {
      prisma.product.findUnique.mockResolvedValue(sampleProduct);

      prisma.product.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError(
          'Foreign key constraint failed',
          {
            code: 'P2003',
            clientVersion: '6.19.0',
          },
        ),
      );

      await expect(service.remove('product-1')).rejects.toThrow(
        ConflictException,
      );
    });
  });
});
