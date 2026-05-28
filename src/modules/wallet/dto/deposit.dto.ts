import { ApiProperty } from '@nestjs/swagger';

export class WalletBalanceDto {
  @ApiProperty({ example: 150.0, description: 'Current wallet balance in GHS' })
  balance: number;

  @ApiProperty({ example: 'GHS' })
  currency: string;
}
