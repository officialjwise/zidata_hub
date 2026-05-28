import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { BundleQueryDto } from './dto/bundle-query.dto';
import { BundleResponseDto } from './dto/bundle-response.dto';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('catalog')
@Public()
@Controller('bundles')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get()
  @ApiOperation({
    summary: 'List available bundles',
    description: 'Public endpoint. Results cached in Redis for 5 minutes.',
  })
  @ApiResponse({
    status: 200,
    description: 'Bundle list returned',
    type: [BundleResponseDto],
  })
  async findAll(@Query() query: BundleQueryDto) {
    return this.catalogService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single bundle by ID' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({
    status: 200,
    description: 'Bundle returned',
    type: BundleResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Bundle not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogService.findById(id);
  }
}
