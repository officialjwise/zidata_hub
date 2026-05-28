import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class UpdateSystemSettingDto {
  @ApiProperty({
    example: '12',
    description: 'Setting value serialized as text',
  })
  @IsString()
  @IsNotEmpty()
  value: string;

  @ApiPropertyOptional({ example: 'Maximum OTP attempts before lockout' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Whether this setting can be exposed publicly',
  })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class SystemSettingDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'otp.max_attempts' })
  key: string;

  @ApiProperty({ example: '12' })
  value: string;

  @ApiPropertyOptional({ example: 'Maximum OTP attempts before lockout' })
  description: string | null;

  @ApiProperty({ example: false })
  isPublic: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
