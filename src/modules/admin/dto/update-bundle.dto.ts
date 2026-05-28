import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

function normalizeDataVolumeToMb(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }

  const normalized = value.trim().toUpperCase().replace(/\s+/g, '');

  if (/^\d+MB$/.test(normalized)) {
    return normalized;
  }

  const gbMatch = normalized.match(/^(\d+(?:\.\d+)?)GB$/);
  if (gbMatch) {
    const gbValue = Number(gbMatch[1]);
    if (!Number.isNaN(gbValue) && gbValue > 0) {
      return `${Math.round(gbValue * 1024)}MB`;
    }
  }

  const plainNumber = normalized.match(/^\d+$/);
  if (plainNumber) {
    return `${normalized}MB`;
  }

  return normalized;
}

export class UpdateBundleDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(2, 150)
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    required: false,
    description: 'Retail price in GHS (charged to customers and guests)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  providerCode?: string;

  @ApiProperty({
    required: false,
    example: '1024MB',
  })
  @IsOptional()
  @Transform(({ value }) => normalizeDataVolumeToMb(value))
  @IsString()
  @Matches(/^\d+MB$/, {
    message: 'dataVolume must be MB or GB format like 1024MB or 1GB',
  })
  dataVolume?: string;

  @ApiProperty({
    required: false,
    example: 'non-expiry',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') {
      return null;
    }
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (
        normalized === 'non-expiry' ||
        normalized === 'non expiry' ||
        normalized === 'non_expiry' ||
        normalized === 'nonexpiry'
      ) {
        return null;
      }
    }
    return Number(value);
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  validityDays?: number | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
