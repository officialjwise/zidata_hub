import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { Network } from '../../../common/constants/network.enum';
import { BundleType } from '../../../common/constants/bundle-type.enum';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class BundleQueryDto extends PaginationQueryDto {
  @ApiProperty({
    enum: Network,
    required: false,
    description: 'Filter by network operator',
    example: Network.MTN,
  })
  @IsOptional()
  @IsEnum(Network, {
    message: 'network must be one of: MTN, TELECEL, AIRTELTIGO',
  })
  network?: Network;

  @ApiProperty({
    enum: BundleType,
    required: false,
    description: 'Filter by bundle type',
    example: BundleType.DATA,
  })
  @IsOptional()
  @IsEnum(BundleType, { message: 'type must be one of: data' })
  type?: BundleType;
}
