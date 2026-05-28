import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional, IsString } from 'class-validator';
import { OrderStatus } from '../../../common/constants/order-status.enum';
import { Network } from '../../../common/constants/network.enum';
import { OrderChannel } from '../../orders/entities/order.entity';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class AdminOrderQueryDto extends PaginationQueryDto {
  @ApiProperty({ enum: OrderStatus, required: false })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @ApiProperty({ enum: Network, required: false })
  @IsOptional()
  @IsEnum(Network)
  network?: Network;

  @ApiProperty({ enum: OrderChannel, required: false })
  @IsOptional()
  @IsEnum(OrderChannel)
  channel?: OrderChannel;

  @ApiProperty({ required: false, description: 'Search by phone number' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ required: false, description: 'Search by reference code' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiProperty({ required: false, example: '2024-01-01T00:00:00Z' })
  @IsOptional()
  @IsISO8601()
  after?: string;

  @ApiProperty({ required: false, example: '2024-12-31T23:59:59Z' })
  @IsOptional()
  @IsISO8601()
  before?: string;
}
