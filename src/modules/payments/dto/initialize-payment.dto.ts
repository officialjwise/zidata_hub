import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class InitializePaymentDto {
  @ApiProperty({
    description: 'The order UUID to initialize payment for',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID('4', { message: 'orderId must be a valid UUID v4' })
  @IsNotEmpty()
  orderId: string;
}
