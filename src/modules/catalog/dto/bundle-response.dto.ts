import { ApiProperty } from '@nestjs/swagger';
import { BundleType } from '../../../common/constants/bundle-type.enum';
import { Network } from '../../../common/constants/network.enum';

export class BundleResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ example: 'MTN 1GB Data Bundle' })
  name: string;

  @ApiProperty({ example: 'Get 1GB valid for 30 days', required: false })
  description: string | null;

  @ApiProperty({ enum: Network, example: Network.MTN })
  network: Network;

  @ApiProperty({ enum: BundleType, example: BundleType.DATA })
  bundleType: BundleType;

  @ApiProperty({ example: '5.00', description: 'Retail amount in GHS' })
  amount: string;

  @ApiProperty({ example: '1GB', required: false })
  dataVolume: string | null;

  @ApiProperty({
    example: 30,
    description: 'Validity in days',
    required: false,
  })
  validityDays: number | null;
}
