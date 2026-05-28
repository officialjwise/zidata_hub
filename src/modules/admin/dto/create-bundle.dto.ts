import { ApiProperty } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { BundleType } from '../../../common/constants/bundle-type.enum';
import { Network } from '../../../common/constants/network.enum';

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

export class CreateBundleDto {
  @ApiProperty({ example: 'MTN 1GB Monthly Bundle' })
  @IsString()
  @IsNotEmpty()
  @Length(2, 150)
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: Network, example: Network.MTN })
  @IsEnum(Network)
  network: Network;

  @ApiProperty({ enum: BundleType, example: BundleType.DATA })
  @IsEnum(BundleType)
  bundleType: BundleType;

  @ApiProperty({
    example: 5.0,
    description: 'Retail price in GHS (charged to customers and guests)',
  })
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'amount must have at most 2 decimal places' },
  )
  @Min(0.01, { message: 'amount must be greater than 0' })
  amount: number;

  @ApiProperty({
    required: false,
    example: 'MTN_DATA_1GB_30D',
    description:
      'Optional internal/provider bundle code. Stored as metadata; the slim ' +
      'build does not call a supplier.',
  })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  providerCode?: string;

  @ApiProperty({
    required: false,
    example: '1024MB',
    description:
      'Data volume. Accepts MB directly or GB (auto-converted, e.g. 1GB -> 1024MB)',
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
    description:
      'Validity in days. Use non-expiry (or omit) for bundles without expiry.',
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

  @ApiProperty({ required: false, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
