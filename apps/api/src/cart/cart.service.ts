
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: string) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: true,
            design: true,
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    if (!cart) {
      return {
        items: [],
        itemCount: 0,
        subtotal: 0,
      };
    }

    const subtotal = cart.items.reduce(
      (sum, item) =>
        sum + Number(item.unitPrice) * item.quantity,
      0,
    );

    const itemCount = cart.items.reduce(
      (sum, item) => sum + item.quantity,
      0,
    );

    return {
      id: cart.id,
      items: cart.items,
      itemCount,
      subtotal: Number(subtotal.toFixed(2)),
    };
  }

  async addItem(userId: string, dto: AddCartItemDto) {
    const quantity = dto.quantity ?? 1;

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 100
    ) {
      throw new BadRequestException(
        'Quantity must be between 1 and 100.',
      );
    }

    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });

    if (!product || product.status !== 'ACTIVE') {
      throw new NotFoundException(
        'Product not found or unavailable.',
      );
    }

    if (dto.designId) {
      const design = await this.prisma.design.findUnique({
        where: { id: dto.designId },
      });

      if (!design) {
        throw new NotFoundException('Design not found.');
      }

      if (design.userId !== userId) {
        throw new ForbiddenException(
          'You cannot add another user\'s design.',
        );
      }

      if (design.productId && design.productId !== product.id) {
        throw new BadRequestException(
          'This design belongs to a different product.',
        );
      }
    }

    const cart = await this.prisma.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });

    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: product.id,
        designId: dto.designId ?? null,
      },
    });

    if (existingItem) {
      const newQuantity = existingItem.quantity + quantity;

      if (newQuantity > 100) {
        throw new BadRequestException(
          'Maximum quantity of 100 per cart item exceeded.',
        );
      }

      return this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: {
          quantity: newQuantity,
        },
        include: {
          product: true,
          design: true,
        },
      });
    }

    return this.prisma.cartItem.create({
      data: {
        cartId: cart.id,
        productId: product.id,
        designId: dto.designId ?? null,
        quantity,
        unitPrice: product.basePrice,
      },
      include: {
        product: true,
        design: true,
      },
    });
  }

  async updateItem(
    userId: string,
    itemId: string,
    dto: UpdateCartItemDto,
  ) {
    if (
      !Number.isInteger(dto.quantity) ||
      dto.quantity < 1 ||
      dto.quantity > 100
    ) {
      throw new BadRequestException(
        'Quantity must be between 1 and 100.',
      );
    }

    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found.');
    }

    if (item.cart.userId !== userId) {
      throw new ForbiddenException(
        'You cannot update this cart item.',
      );
    }

    return this.prisma.cartItem.update({
      where: { id: itemId },
      data: {
        quantity: dto.quantity,
      },
      include: {
        product: true,
        design: true,
      },
    });
  }

  async removeItem(userId: string, itemId: string) {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item) {
      throw new NotFoundException('Cart item not found.');
    }

    if (item.cart.userId !== userId) {
      throw new ForbiddenException(
        'You cannot remove this cart item.',
      );
    }

    await this.prisma.cartItem.delete({
      where: { id: itemId },
    });

    return {
      message: 'Item removed from cart successfully.',
    };
  }

  async clearCart(userId: string) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
    });

    if (!cart) {
      return {
        message: 'Cart is already empty.',
      };
    }

    await this.prisma.cartItem.deleteMany({
      where: {
        cartId: cart.id,
      },
    });

    return {
      message: 'Cart cleared successfully.',
    };
  }
}
