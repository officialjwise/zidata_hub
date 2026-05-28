import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional } from 'class-validator';
import { Network } from '../../../common/constants/network.enum';
import { BundleType } from '../../../common/constants/bundle-type.enum';

export class AnalyticsFilterDto {
  @ApiPropertyOptional({
    description: 'Start date (ISO 8601 format)',
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiPropertyOptional({
    description: 'End date (ISO 8601 format)',
    example: '2024-12-31T23:59:59Z',
  })
  @IsOptional()
  @IsISO8601()
  endDate?: string;

  @ApiPropertyOptional({
    description: 'Filter by network',
    enum: Network,
    example: Network.MTN,
  })
  @IsOptional()
  @IsEnum(Network)
  network?: Network;

  @ApiPropertyOptional({
    description: 'Filter by bundle type',
    enum: BundleType,
    example: BundleType.DATA,
  })
  @IsOptional()
  @IsEnum(BundleType)
  bundle?: BundleType;
}

export class TopBundleDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  bundleId: string;

  @ApiProperty({ example: 'MTN 1GB Data' })
  bundleName: string;

  @ApiProperty({ example: Network.MTN })
  network: Network;

  @ApiProperty({ example: 45 })
  orders: number;

  @ApiProperty({ example: '225.50' })
  revenue: string;
}

export class NetworkRevenueDto {
  @ApiProperty({ enum: Network, example: Network.MTN })
  network: Network;

  @ApiProperty({ example: 1250.75 })
  revenue: string;

  @ApiProperty({ example: 156 })
  orders: number;

  @ApiProperty({ example: '8.05' })
  averageOrderValue: string;
}

export class BundleRevenueDto {
  @ApiProperty({ enum: BundleType })
  bundleType: BundleType;

  @ApiProperty({ example: 892.5 })
  revenue: string;

  @ApiProperty({ example: 98 })
  orders: number;

  @ApiProperty({ example: '9.10' })
  averageOrderValue: string;
}

export class AnalyticsMetricsDto {
  @ApiProperty({ example: 1250 })
  totalOrders: number;

  @ApiProperty({ example: 1150 })
  paidOrders: number;

  @ApiProperty({ example: 15 })
  refundedOrders: number;

  @ApiProperty({ example: 25 })
  pendingOrders: number;

  @ApiProperty({ example: '9245.50' })
  totalRevenue: string;

  @ApiProperty({ example: '7.39' })
  averageOrderValue: string;

  @ApiProperty({ example: 92.0 })
  successRate: number;

  @ApiProperty({ example: 1.2 })
  refundRate: number;

  @ApiProperty({ example: 2.0 })
  pendingRate: number;
}

export class AnalyticsResponseDto {
  @ApiProperty({ type: AnalyticsMetricsDto })
  metrics: AnalyticsMetricsDto;

  @ApiProperty({ type: TopBundleDto, isArray: true })
  topBundles: TopBundleDto[];

  @ApiProperty({ type: NetworkRevenueDto, isArray: true })
  byNetwork: NetworkRevenueDto[];

  @ApiProperty({ type: BundleRevenueDto, isArray: true })
  byBundleType: BundleRevenueDto[];

  @ApiProperty({ example: '2024-01-01T00:00:00Z' })
  periodStart: string;

  @ApiProperty({ example: '2024-01-31T23:59:59Z' })
  periodEnd: string;
}

export class PerformanceAnalyticsDto {
  @ApiProperty({ example: 95.5 })
  paymentSuccessRate: number;

  @ApiProperty({ example: 2300 })
  paymentAttempts: number;

  @ApiProperty({ example: 2195 })
  paymentSuccesses: number;

  @ApiProperty({ example: 105 })
  paymentFailures: number;

  @ApiProperty({
    example: 2.5,
    description: 'Average minutes between order creation and order PAID.',
  })
  averageOrderToPaidMinutes: number;

  @ApiProperty({ example: '2024-01-01T00:00:00Z' })
  periodStart: string;

  @ApiProperty({ example: '2024-01-31T23:59:59Z' })
  periodEnd: string;
}
