import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { BundleType } from '../../../common/constants/bundle-type.enum';
import { Network } from '../../../common/constants/network.enum';

export class AdminBundleFilterDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: Network })
  @IsOptional()
  @IsEnum(Network)
  network?: Network;

  @ApiPropertyOptional({ enum: BundleType })
  @IsOptional()
  @IsEnum(BundleType)
  bundleType?: BundleType;

  @ApiPropertyOptional({ description: 'Filter active/inactive bundles' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Search by name or provider code' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Include soft-deleted records',
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeDeleted?: boolean;
}
