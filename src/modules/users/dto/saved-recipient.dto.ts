import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Network } from '../../../common/constants/network.enum';

export class CreateSavedRecipientDto {
  @ApiProperty({
    example: '0501234567',
    description: 'Ghanaian phone number (local or +233). Normalised on save.',
  })
  @IsString()
  @MaxLength(20)
  phoneNumber: string;

  @ApiPropertyOptional({
    example: 'Mum',
    description: 'Optional friendly label.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string;

  @ApiPropertyOptional({
    enum: Network,
    description:
      "Preferred network. Auto-defaults to the recipient's first successful order if omitted.",
  })
  @IsOptional()
  @IsEnum(Network)
  network?: Network;
}

export class UpdateSavedRecipientDto {
  @ApiPropertyOptional({ example: 'Brother' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  label?: string | null;

  @ApiPropertyOptional({ enum: Network })
  @IsOptional()
  @IsEnum(Network)
  network?: Network | null;
}
