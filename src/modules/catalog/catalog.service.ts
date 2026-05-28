import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Bundle } from './entities/bundle.entity';
import { BundleQueryDto } from './dto/bundle-query.dto';
import { RedisService } from '../../redis/redis.service';
import {
  PaginatedResponseDto,
  PaginationMetaDto,
} from '../../common/dto/pagination.dto';

// Version suffix lets us invalidate every cached entry from prior code paths
// (e.g. caches written before `agentAmount` was added to the SELECT) without
// shelling into Redis. Bump when the cached shape changes.
const CATALOG_CACHE_KEY = 'catalog:bundles:v2';
const CATALOG_CACHE_TTL = 300; // 5 minutes

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);

  constructor(
    @InjectRepository(Bundle)
    private readonly bundleRepo: Repository<Bundle>,
    private readonly redisService: RedisService,
  ) {}

  async findAll(query: BundleQueryDto): Promise<PaginatedResponseDto<Bundle>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    // Cache key includes filter params for accurate cache hits
    const cacheKey = `${CATALOG_CACHE_KEY}:${query.network ?? 'all'}:${query.type ?? 'all'}:${page}:${limit}`;

    const cached =
      await this.redisService.getJson<PaginatedResponseDto<Bundle>>(cacheKey);
    if (cached) {
      return cached;
    }

    const qb = this.bundleRepo
      .createQueryBuilder('bundle')
      .select([
        'bundle.id',
        'bundle.name',
        'bundle.description',
        'bundle.network',
        'bundle.bundleType',
        'bundle.amount',
        'bundle.dataVolume',
        'bundle.validityDays',
        'bundle.sortOrder',
        'bundle.createdAt',
      ])
      .where('bundle.isActive = :isActive', { isActive: true })
      .andWhere('bundle.deletedAt IS NULL');

    if (query.network) {
      qb.andWhere('bundle.network = :network', { network: query.network });
    }

    if (query.type) {
      qb.andWhere('bundle.bundleType = :type', { type: query.type });
    }

    qb.orderBy('bundle.sortOrder', 'ASC')
      .addOrderBy('bundle.amount', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [bundles, total] = await qb.getManyAndCount();
    const meta = new PaginationMetaDto(page, limit, total);
    const result = new PaginatedResponseDto(bundles, meta);

    await this.redisService.setJson(cacheKey, result, CATALOG_CACHE_TTL);

    return result;
  }

  /** Accepts UUID `id` or `public_id` (bdl_<ULID>). Resolves by shape. */
  async findById(idOrPublicId: string): Promise<Bundle> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrPublicId,
      );
    const bundle = await this.bundleRepo.findOne({
      where: isUuid
        ? { id: idOrPublicId, isActive: true }
        : { publicId: idOrPublicId, isActive: true },
      select: [
        'id',
        'publicId',
        'name',
        'description',
        'network',
        'bundleType',
        'amount',
        'providerCode',
        'dataVolume',
        'validityDays',
        'sortOrder',
        'createdAt',
      ],
    });

    if (!bundle) {
      throw new NotFoundException(`Bundle ${idOrPublicId} not found`);
    }

    return bundle;
  }

  async findByIdForOrder(idOrPublicId: string): Promise<Bundle> {
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        idOrPublicId,
      );
    const bundle = await this.bundleRepo.findOne({
      where: isUuid
        ? { id: idOrPublicId, isActive: true }
        : { publicId: idOrPublicId, isActive: true },
    });

    if (!bundle) {
      throw new NotFoundException(
        `Bundle ${idOrPublicId} not found or unavailable`,
      );
    }

    return bundle;
  }

  async invalidateCache(): Promise<void> {
    // Pattern-based invalidation: remove all catalog cache entries
    // Simple approach: delete known key patterns
    const keys = [CATALOG_CACHE_KEY];
    for (const key of keys) {
      await this.redisService.del(key);
    }
    this.logger.log('Catalog cache invalidated');
  }
}
