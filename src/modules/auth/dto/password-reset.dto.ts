import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
} from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({
    description: 'Email address to send password reset link to',
    example: 'kwame.mensah@example.com',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty()
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({
    description: 'Password reset token (64-character hex string)',
    example: '3a7f9e2c5b1d8a6f4e9c2b7d1a5f8e3c9b7d2f5a8e1c6b3d9f2e7a4c8b1f5',
  })
  @IsString()
  @IsNotEmpty()
  @Length(64, 64, { message: 'token must be exactly 64 characters' })
  @Matches(/^[a-f0-9]{64}$/, {
    message: 'token must be a valid 64-character hex string',
  })
  token: string;

  @ApiProperty({
    description:
      'New password — minimum 8 characters, must contain at least one uppercase letter, one lowercase letter, and one number',
    example: 'NewSecurePass1',
  })
  @IsString()
  @IsNotEmpty()
  @Length(8, 72, { message: 'newPassword must be between 8 and 72 characters' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'newPassword must contain at least one uppercase letter, one lowercase letter, and one number',
  })
  newPassword: string;
}

export class PasswordResetResponseDto {
  @ApiProperty({
    example: 'Password reset email has been sent. Valid for 1 hour.',
  })
  message: string;

  @ApiProperty({
    example: 3600,
    description: 'Reset token expiration time in seconds',
  })
  expiresIn: number;
}

export class ResetPasswordCompleteDto {
  @ApiProperty({
    example:
      'Your password has been successfully reset. You can now log in with your new password.',
  })
  message: string;

  @ApiProperty({
    example:
      'Password reset completed. Please log in with your new credentials.',
  })
  nextStep: string;
}

export class ResendOtpDto {
  @ApiProperty({
    description: 'MFA session ID from initial login challenge',
    example: '550e8400-e29b-41d4-a716-446655440000',
  })
  @IsString()
  @IsNotEmpty()
  mfaSessionId: string;
}

export class ResendOtpResponseDto {
  @ApiProperty({
    example: 'da***@example.com',
    description: 'Masked email where OTP was sent',
  })
  channelTargetMasked: string;

  @ApiProperty({
    example: 'email',
    description: 'OTP delivery channel — always email in this build',
  })
  channel: 'email';

  @ApiProperty({
    example: 300,
    description: 'OTP expiration time in seconds',
  })
  expiresIn: number;

  @ApiProperty({
    example: 'New OTP has been sent to your registered email.',
  })
  message: string;

  @ApiProperty({
    example: 2,
    description: 'Number of resend attempts remaining',
  })
  attemptsRemaining: number;
}
