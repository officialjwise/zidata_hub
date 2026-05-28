import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class RefundOrderDto {
  @ApiProperty({
    description:
      'Reason for the manual refund. Stored on the Refund row + audit log.',
    example: 'Customer reported unauthorized purchase',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}
