import { ApiProperty } from '@nestjs/swagger';
import { OrderStatus } from '../../../common/constants/order-status.enum';
import { Network } from '../../../common/constants/network.enum';
import { BundleType } from '../../../common/constants/bundle-type.enum';

export class OrderResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ example: 'TXN-A1B2C3D4E5F6' })
  referenceCode: string;

  @ApiProperty({ enum: OrderStatus, example: OrderStatus.PENDING_PAYMENT })
  status: OrderStatus;

  @ApiProperty({ example: '5.00', description: 'Amount in GHS' })
  amount: string;

  @ApiProperty({ enum: Network, example: Network.MTN })
  network: Network;

  @ApiProperty({ enum: BundleType, example: BundleType.DATA })
  bundleType: BundleType;

  @ApiProperty({ example: '0241234567' })
  phoneNumber: string;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  updatedAt: Date;
}
