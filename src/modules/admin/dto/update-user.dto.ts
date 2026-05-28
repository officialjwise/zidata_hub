import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Length } from 'class-validator';

export class AdminUpdateUserDto {
  @ApiPropertyOptional({ example: 'Ama Boateng' })
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @ApiPropertyOptional({ example: '+233201234567' })
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiPropertyOptional({ example: 'ama.boateng@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;
}
