import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional } from 'class-validator';
import { OrderStatus } from '../../../common/constants/order-status.enum';
import { Network } from '../../../common/constants/network.enum';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class OrderQueryDto extends PaginationQueryDto {
  @ApiProperty({ enum: OrderStatus, required: false })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @ApiProperty({ enum: Network, required: false })
  @IsOptional()
  @IsEnum(Network)
  network?: Network;

  @ApiProperty({
    required: false,
    description: 'Filter orders created after this ISO 8601 date',
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsISO8601({}, { message: 'after must be a valid ISO 8601 date' })
  after?: string;

  @ApiProperty({
    required: false,
    description: 'Filter orders created before this ISO 8601 date',
    example: '2024-12-31T23:59:59Z',
  })
  @IsOptional()
  @IsISO8601({}, { message: 'before must be a valid ISO 8601 date' })
  before?: string;
}
