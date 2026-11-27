
import {
  IsObject,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateOrderDto {
  @IsObject()
  shippingAddress: Record<string, any>;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  paymentMethod: string;
}
