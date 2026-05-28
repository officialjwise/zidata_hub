import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export const OTP_CHANNELS = ['email'] as const;
export type OtpChannel = (typeof OTP_CHANNELS)[number];

export class OtpChannelDto {
  @ApiProperty({
    description: 'OTP delivery channel (email only)',
    enum: OTP_CHANNELS,
    example: 'email',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(OTP_CHANNELS)
  channel: OtpChannel;
}
