import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsObject, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Single retail per-GB price for one network.
 */
export class NetworkUnitPriceDto {
  @ApiProperty({
    description: 'Retail (customer-facing) price in GHS per GB',
    example: 5.5,
    minimum: 0,
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  retail!: number;
}

/**
 * Full pricing matrix: one entry per supported network.
 */
export class PricingMatrixDto {
  @ApiProperty({ type: NetworkUnitPriceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => NetworkUnitPriceDto)
  MTN!: NetworkUnitPriceDto;

  @ApiProperty({ type: NetworkUnitPriceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => NetworkUnitPriceDto)
  TELECEL!: NetworkUnitPriceDto;

  @ApiProperty({ type: NetworkUnitPriceDto })
  @IsObject()
  @ValidateNested()
  @Type(() => NetworkUnitPriceDto)
  AIRTELTIGO!: NetworkUnitPriceDto;
}
