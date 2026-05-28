import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

// Email and phone are intentionally immutable on this endpoint: changing
// either has identity/security implications (account recovery, OTP routing,
// duplicate detection) that need their own verification flows. Anything an
// admin needs to change goes through the admin endpoints instead.
export class UpdateProfileDto {
  @ApiProperty({
    description: 'Full name',
    example: 'Kwame Mensah',
    required: false,
  })
  @IsOptional()
  @IsString()
  @Length(2, 100, { message: 'name must be between 2 and 100 characters' })
  name?: string;
}
