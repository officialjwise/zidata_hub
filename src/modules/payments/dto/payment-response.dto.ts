import { ApiProperty } from '@nestjs/swagger';
import { PaymentStatus } from '../../../common/constants/payment-status.enum';

export class PaymentInitResponseDto {
  @ApiProperty({ example: 'https://checkout.paystack.com/xxxxx' })
  authorizationUrl: string;

  @ApiProperty({ example: 'TXN-A1B2C3D4E5F6' })
  reference: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  orderId: string;
}

export class PaymentResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  orderId: string;

  @ApiProperty({ example: 'TXN-A1B2C3D4E5F6_PS' })
  paystackReference: string;

  @ApiProperty({ example: '5.00', description: 'Amount in GHS' })
  amount: string;

  @ApiProperty({ enum: PaymentStatus, example: PaymentStatus.PENDING })
  status: PaymentStatus;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z', required: false })
  paidAt: Date | null;

  @ApiProperty({ example: '2024-01-15T10:30:00.000Z' })
  createdAt: Date;
}
