
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsObject,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';

export class UpdateDesignDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsObject()
  canvasData?: Record<string, any>;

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
