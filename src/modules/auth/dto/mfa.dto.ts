import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, ValidateIf } from 'class-validator';
import { OTP_CHANNELS, OtpChannel } from './otp-channel.dto';

/**
 * Initial login response when MFA is required.
 * Client must verify with OTP before receiving actual tokens.
 */
export class Mfa2faInitiatedDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Temporary session ID for 2FA verification',
  })
  sessionId: string;

  @ApiProperty({
    example: 'MFA_REQUIRED',
    description: 'Indicates 2FA must be completed',
  })
  status: 'MFA_REQUIRED';

  @ApiProperty({
    example: 'da***@example.com',
    description: 'Masked email where OTP was sent',
  })
  channelTargetMasked: string;

  @ApiProperty({
    example: 'email',
    enum: OTP_CHANNELS,
    description: 'OTP delivery channel — always email in this build',
  })
  otpChannel: OtpChannel;

  @ApiProperty({
    example: 300,
    description: 'OTP expiration time in seconds',
  })
  expiresIn: number;

  @ApiProperty({
    example: 'OTP has been sent to your registered email',
  })
  message: string;
}

/**
 * Complete 2FA verification with OTP.
 */
export class VerifyMfaDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Temporary session ID from initial login',
  })
  @ValidateIf((o: VerifyMfaDto) => !o.mfaSessionId)
  @IsNotEmpty()
  @IsString()
  sessionId: string;

  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description:
      'Backward-compatible alias for sessionId (accepted for existing clients)',
    required: false,
  })
  @ValidateIf((o: VerifyMfaDto) => !o.sessionId)
  @IsNotEmpty()
  @IsString()
  mfaSessionId?: string;

  @ApiProperty({
    example: '123456',
    description: '6-digit OTP code',
  })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'OTP must be exactly 6 digits' })
  otp: string;
}
