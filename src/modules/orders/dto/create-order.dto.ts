import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export enum OrderPaymentMethod {
  PAYSTACK = 'paystack',
  WALLET = 'wallet',
}

export class CreateOrderDto {
  @ApiProperty({
    description: 'Bundle UUID to purchase',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID('4', { message: 'bundleId must be a valid UUID v4' })
  @IsNotEmpty()
  bundleId: string;

  @ApiProperty({
    description:
      'Ghanaian phone number to top up (0XXXXXXXXX or +233XXXXXXXXX)',
    example: '0241234567',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:0[2-9]\d{8}|(?:\+233|233)[2-9]\d{8})$/, {
    message:
      'phoneNumber must be a valid Ghanaian number (0XXXXXXXXX or +233XXXXXXXXX)',
  })
  phoneNumber: string;

  @ApiProperty({
    description:
      'Customer email for receipt (optional for authenticated users, required for guests)',
    example: 'kwame@example.com',
    required: false,
  })
  @IsOptional()
  @IsEmail({}, { message: 'email must be a valid email address' })
  email?: string;

  @ApiProperty({
    description:
      'Client-generated UUID v4 for idempotency. Resubmitting the same key returns the original order.',
    example: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  })
  @IsUUID('4', { message: 'idempotencyKey must be a valid UUID v4' })
  @IsNotEmpty()
  idempotencyKey: string;

  @ApiProperty({
    enum: OrderPaymentMethod,
    description:
      'How to settle this order. Defaults to paystack. ' +
      'wallet is only valid for authenticated users whose wallet has sufficient balance — ' +
      'customers can spend prior refund / retry credits; agents spend their funded balance.',
    required: false,
    default: OrderPaymentMethod.PAYSTACK,
  })
  @IsOptional()
  @IsEnum(OrderPaymentMethod)
  paymentMethod?: OrderPaymentMethod;

  @ApiProperty({
    description:
      'When true, save the order phone as a recipient for this user (no-op for guests, or if already saved).',
    required: false,
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  saveRecipient?: boolean;

  @ApiProperty({
    description:
      'Optional label to attach when saveRecipient is true (e.g. "Mum").',
    required: false,
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  recipientLabel?: string;
}

export class CreateGuestOrderDto {
  @ApiProperty({
    description: 'Bundle UUID to purchase',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsUUID('4', { message: 'bundleId must be a valid UUID v4' })
  @IsNotEmpty()
  bundleId: string;

  @ApiProperty({
    description:
      'Ghanaian phone number to top up (0XXXXXXXXX or +233XXXXXXXXX)',
    example: '0241234567',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:0[2-9]\d{8}|(?:\+233|233)[2-9]\d{8})$/, {
    message:
      'phoneNumber must be a valid Ghanaian number (0XXXXXXXXX or +233XXXXXXXXX)',
  })
  phoneNumber: string;

  @ApiProperty({
    description: 'Email to receive the Paystack receipt — REQUIRED for guests.',
    example: 'kwame@example.com',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty({ message: 'email is required for guest checkout' })
  email: string;

  @ApiProperty({
    description: 'Client-generated UUID v4 for idempotency.',
    example: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  })
  @IsUUID('4', { message: 'idempotencyKey must be a valid UUID v4' })
  @IsNotEmpty()
  idempotencyKey: string;
}

export class GuestCheckoutResponseDto {
  @ApiProperty()
  orderId: string;

  @ApiProperty()
  referenceCode: string;

  @ApiProperty({
    description:
      'Paystack hosted checkout URL. Redirect the guest here to complete payment.',
  })
  authorizationUrl: string;

  @ApiProperty({ description: 'Paystack-side reference for the payment.' })
  paystackReference: string;
}
