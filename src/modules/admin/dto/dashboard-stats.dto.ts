import { ApiProperty } from '@nestjs/swagger';

export class DashboardStatsDto {
  @ApiProperty({ example: 1500 })
  totalOrders: number;

  @ApiProperty({ example: 1200 })
  paidOrders: number;

  @ApiProperty({ example: 10 })
  refundedOrders: number;

  @ApiProperty({ example: 30 })
  pendingOrders: number;

  @ApiProperty({ example: '7500.00', description: 'Total revenue in GHS' })
  totalRevenue: string;

  @ApiProperty({ example: '750.00', description: "Today's revenue in GHS" })
  todayRevenue: string;

  @ApiProperty({ example: 45 })
  todayOrders: number;

  @ApiProperty({ example: 80.0, description: 'Paid-rate (% of all orders)' })
  paidRate: number;
}
