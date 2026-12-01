
import { Test, TestingModule } from '@nestjs/testing';
import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';

import { CartService } from './cart.service';
import { PrismaService } from '../prisma/prisma.service';

describe('CartService', () => {
  let service: CartService;

  const prismaMock = {
    cart: {
      findUnique: jest.fn(),
      upsert: jest.fn(),
    },
    product: {
      findUnique: jest.fn(),
    },
    design: {
      findUnique: jest.fn(),
    },
    cartItem: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CartService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<CartService>(CartService);
  });

  it('should return an empty cart when no cart exists', async () => {
    prismaMock.cart.findUnique.mockResolvedValue(null);

    const result = await service.getCart('user-123');

    expect(result).toEqual({
      items: [],
      itemCount: 0,
      subtotal: 0,
    });
  });

  it('should calculate cart subtotal and item count', async () => {
    prismaMock.cart.findUnique.mockResolvedValue({
      id: 'cart-123',
      items: [
        { unitPrice: 499, quantity: 2 },
        { unitPrice: 299, quantity: 1 },
      ],
    });

    const result = await service.getCart('user-123');

    expect(result.subtotal).toBe(1297);
    expect(result.itemCount).toBe(3);
  });

  it('should reject an unavailable product', async () => {
    prismaMock.product.findUnique.mockResolvedValue({
      id: 'product-123',
      status: 'INACTIVE',
    });

    await expect(
      service.addItem('user-123', {
        productId: 'product-123',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('should reject another user\'s design', async () => {
    prismaMock.product.findUnique.mockResolvedValue({
      id: 'product-123',
      status: 'ACTIVE',
      basePrice: 499,
    });

    prismaMock.design.findUnique.mockResolvedValue({
      id: 'design-123',
      userId: 'another-user',
      productId: 'product-123',
    });

    await expect(
      service.addItem('user-123', {
        productId: 'product-123',
        designId: 'design-123',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should use backend product price when adding an item', async () => {
    prismaMock.product.findUnique.mockResolvedValue({
      id: 'product-123',
      status: 'ACTIVE',
      basePrice: 499,
    });

    prismaMock.cart.upsert.mockResolvedValue({
      id: 'cart-123',
    });

    prismaMock.cartItem.findFirst.mockResolvedValue(null);

    prismaMock.cartItem.create.mockResolvedValue({
      id: 'item-123',
      unitPrice: 499,
      quantity: 2,
    });

    await service.addItem('user-123', {
      productId: 'product-123',
      quantity: 2,
    });

    expect(prismaMock.cartItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cartId: 'cart-123',
          productId: 'product-123',
          unitPrice: 499,
          quantity: 2,
        }),
      }),
    );
  });

  it('should reject quantity greater than 100', async () => {
    await expect(
      service.addItem('user-123', {
        productId: 'product-123',
        quantity: 101,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.product.findUnique).not.toHaveBeenCalled();
  });

  it('should reject zero quantity', async () => {
    await expect(
      service.addItem('user-123', {
        productId: 'product-123',
        quantity: 0,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject adding an item when the combined quantity exceeds 100', async () => {
    prismaMock.product.findUnique.mockResolvedValue({
      id: 'product-123',
      status: 'ACTIVE',
      basePrice: 499,
    });

    prismaMock.cart.upsert.mockResolvedValue({
      id: 'cart-123',
    });

    prismaMock.cartItem.findFirst.mockResolvedValue({
      id: 'item-123',
      quantity: 95,
    });

    await expect(
      service.addItem('user-123', {
        productId: 'product-123',
        quantity: 10,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.cartItem.update).not.toHaveBeenCalled();
  });

  it('should prevent a user from updating another user\'s cart item', async () => {
    prismaMock.cartItem.findUnique.mockResolvedValue({
      id: 'item-123',
      cart: {
        userId: 'another-user',
      },
    });

    await expect(
      service.updateItem('user-123', 'item-123', {
        quantity: 3,
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(prismaMock.cartItem.update).not.toHaveBeenCalled();
  });

  it('should reject updating cart quantity above 100', async () => {
    await expect(
      service.updateItem('user-123', 'item-123', {
        quantity: 101,
      }),
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.cartItem.findUnique).not.toHaveBeenCalled();
  });

  it('should safely clear a cart that does not exist', async () => {
    prismaMock.cart.findUnique.mockResolvedValue(null);

    const result = await service.clearCart('user-123');

    expect(result).toEqual({
      message: 'Cart is already empty.',
    });

    expect(prismaMock.cartItem.deleteMany).not.toHaveBeenCalled();
  });

  it('should delete all items when a cart exists', async () => {
    prismaMock.cart.findUnique.mockResolvedValue({
      id: 'cart-123',
    });

    prismaMock.cartItem.deleteMany.mockResolvedValue({
      count: 2,
    });

    const result = await service.clearCart('user-123');

    expect(prismaMock.cartItem.deleteMany).toHaveBeenCalledWith({
      where: {
        cartId: 'cart-123',
      },
    });

    expect(result).toEqual({
      message: 'Cart cleared successfully.',
    });
  });
});
