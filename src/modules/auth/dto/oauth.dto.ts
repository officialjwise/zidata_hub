import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class GoogleOauthSignupDto {
  @ApiProperty({
    description: 'Google ID token received from frontend OAuth flow',
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6Ij...',
  })
  @IsString()
  @IsNotEmpty()
  idToken: string;
}

export class GoogleOauthSigninDto {
  @ApiProperty({
    description: 'Google ID token received from frontend OAuth flow',
    example: 'eyJhbGciOiJSUzI1NiIsImtpZCI6Ij...',
  })
  @IsString()
  @IsNotEmpty()
  idToken: string;
}
