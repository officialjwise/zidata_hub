import { IsInt, IsOptional, IsString, Min, Max, IsEnum } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

/**
 * Base pagination query parameters
 * Used by all list endpoints for consistent pagination
 *
 * Query format: GET /api/v1/resources?page=1&limit=20&sort=createdAt&order=desc
 */
export class PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Page number (1-indexed)',
    example: 1,
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Items per page (1-100)',
    example: 20,
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({
    description: 'Column to sort by',
    example: 'createdAt',
  })
  @IsOptional()
  @IsString()
  sort?: string;

  @ApiPropertyOptional({
    description: 'Sort order (asc or desc)',
    example: 'desc',
    enum: SortOrder,
  })
  @IsOptional()
  @IsEnum(SortOrder)
  order?: SortOrder = SortOrder.DESC;
}

/**
 * Pagination metadata included in all list responses
 * Gives clients information about pagination and enables navigation
 */
export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 150 })
  total: number;

  @ApiProperty({ example: 8 })
  totalPages: number;

  @ApiProperty({ example: true })
  hasMore: boolean;

  @ApiProperty({ example: true, required: false })
  hasNextPage?: boolean;

  @ApiProperty({ example: false, required: false })
  hasPrevPage?: boolean;

  @ApiProperty({ example: 2, required: false })
  nextPage?: number;

  @ApiProperty({ example: null, required: false })
  prevPage?: number | null;

  constructor(page: number, limit: number, total: number) {
    this.page = page;
    this.limit = limit;
    this.total = total;
    this.totalPages = Math.ceil(total / limit);
    this.hasMore = page < this.totalPages;
    this.hasNextPage = page < this.totalPages;
    this.hasPrevPage = page > 1;
    this.nextPage = this.hasNextPage ? page + 1 : undefined;
    this.prevPage = this.hasPrevPage ? page - 1 : null;
  }
}

/**
 * Standard paginated response envelope
 * All list endpoints return responses in this format
 *
 * Example:
 * {
 *   "success": true,
 *   "data": [...],
 *   "meta": {
 *     "page": 1,
 *     "limit": 20,
 *     "total": 150,
 *     "totalPages": 8,
 *     ...
 *   },
 *   "message": "Orders retrieved successfully"
 * }
 */
export class PaginatedResponseDto<T> {
  @ApiProperty({ isArray: true })
  data: T[];

  @ApiProperty({ type: PaginationMetaDto })
  meta: PaginationMetaDto;

  @ApiPropertyOptional()
  message?: string;

  constructor(data: T[], meta: PaginationMetaDto, message?: string) {
    this.data = data;
    this.meta = meta;
    this.message = message;
  }
}

/**
 * Utility class to build pagination metadata and responses
 */
export class PaginationHelper {
  /**
   * Calculate skip (offset) for database queries
   * skip = (page - 1) * limit
   */
  static calculateSkip(page: number, limit: number): number {
    return Math.max(0, (Math.max(1, page) - 1) * limit);
  }

  /**
   * Validate and normalize pagination query parameters
   * Ensures page and limit are within acceptable ranges
   */
  static normalizeQuery(
    page?: number,
    limit?: number,
  ): { page: number; limit: number } {
    const normalizedPage = Math.max(1, Math.floor(page || 1));
    const normalizedLimit = Math.max(1, Math.min(100, Math.floor(limit || 20)));

    return { page: normalizedPage, limit: normalizedLimit };
  }
}
