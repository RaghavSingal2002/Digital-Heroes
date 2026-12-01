
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  IsObject,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

export class CreateDesignDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsObject()
  canvasData!: Record<string, any>;

  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000000)
  previewUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5000)
  width?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5000)
  height?: number;
}
