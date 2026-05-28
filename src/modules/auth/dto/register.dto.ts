import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  Matches,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({
    description: 'User email address',
    example: 'kwame.mensah@example.com',
  })
  @IsEmail({}, { message: 'email must be a valid email address' })
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    description:
      'Password — minimum 8 characters, must contain at least one uppercase letter, one lowercase letter, and one number',
    example: 'SecurePass1',
  })
  @IsString()
  @Length(8, 72, { message: 'password must be between 8 and 72 characters' })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'password must contain at least one uppercase letter, one lowercase letter, and one number',
  })
  password: string;

  @ApiProperty({ description: 'Full name', example: 'Kwame Mensah' })
  @IsString()
  @IsNotEmpty()
  @Length(2, 100, { message: 'name must be between 2 and 100 characters' })
  name: string;

  @ApiProperty({
    description: 'Ghanaian phone number (0XX XXXX XXX or +233XX XXXX XXX)',
    example: '0241234567',
    required: false,
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^(?:0[2-9]\d{8}|(?:\+233|233)[2-9]\d{8})$/, {
    message:
      'phone_number must be a valid Ghanaian number (0XXXXXXXXX or +233XXXXXXXXX)',
  })
  phone_number: string;
}
