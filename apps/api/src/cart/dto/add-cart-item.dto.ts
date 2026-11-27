
import {
  IsInt,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

export class AddCartItemDto {
  @IsUUID()
  productId: string;

  @IsOptional()
  @IsUUID()
  designId?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  quantity?: number;
}
