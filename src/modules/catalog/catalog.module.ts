import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bundle } from './entities/bundle.entity';
import { CatalogService } from './catalog.service';
import { CatalogController } from './catalog.controller';
import { PricingService } from './pricing.service';

@Module({
  imports: [TypeOrmModule.forFeature([Bundle])],
  providers: [CatalogService, PricingService],
  controllers: [CatalogController],
  exports: [CatalogService, PricingService],
})
export class CatalogModule {}
