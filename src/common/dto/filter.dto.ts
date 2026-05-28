import {
  IsString,
  IsOptional,
  IsEnum,
  IsDateString,
  Matches,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum FilterOperator {
  EQ = 'eq',
  NEQ = 'neq',
  GT = 'gt',
  GTE = 'gte',
  LT = 'lt',
  LTE = 'lte',
  IN = 'in',
  LIKE = 'like',
  BETWEEN = 'between',
}

/**
 * Base filtering DTO for list endpoints
 * Provides common filters that can be extended by specific endpoints
 *
 * Usage examples:
 *   GET /orders?status=PENDING&network=MTN&createdAfter=2024-01-01
 *   GET /users?role=ADMIN&isActive=true
 *   GET /bundles?network=VODAFONE&price.gte=10&price.lte=50
 */
export class BaseFilterDto {
  @ApiPropertyOptional({
    description: 'Filter by creation date (ISO 8601 format)',
    example: '2024-01-01',
  })
  @IsOptional()
  @IsDateString()
  createdAfter?: string;

  @ApiPropertyOptional({
    description: 'Filter by creation date (ISO 8601 format)',
    example: '2024-12-31',
  })
  @IsOptional()
  @IsDateString()
  createdBefore?: string;

  @ApiPropertyOptional({
    description: 'Filter by update date (ISO 8601 format)',
    example: '2024-01-01',
  })
  @IsOptional()
  @IsDateString()
  updatedAfter?: string;

  @ApiPropertyOptional({
    description: 'Filter by update date (ISO 8601 format)',
    example: '2024-12-31',
  })
  @IsOptional()
  @IsDateString()
  updatedBefore?: string;

  @ApiPropertyOptional({
    description: 'Free-text search across multiple fields',
    example: 'search term',
  })
  @IsOptional()
  @IsString()
  search?: string;
}

/**
 * Utility class for building database filters
 * Converts query parameters to TypeORM QueryBuilder filters
 */
export class FilterHelper {
  /**
   * Parse comma-separated values into array
   * Example: "MTN,VODAFONE,AIRTEL" → ["MTN", "VODAFONE", "AIRTEL"]
   */
  static parseInValues(value: string | undefined): string[] | undefined {
    if (!value) return undefined;
    return value.split(',').map((v) => v.trim());
  }

  /**
   * Parse numeric range from string
   * Example: "10-100" → { min: 10, max: 100 }
   */
  static parseRange(
    value: string | undefined,
  ): { min: number; max: number } | undefined {
    if (!value) return undefined;

    const parts = value.split('-');
    if (parts.length !== 2) return undefined;

    const min = parseFloat(parts[0]);
    const max = parseFloat(parts[1]);

    if (isNaN(min) || isNaN(max)) return undefined;

    return { min, max };
  }

  /**
   * Validate a sort column against a whitelist
   * Prevents SQL injection through ORDER BY clause
   * Must always whitelist allowed sort columns
   */
  static validateSortColumn(
    column: string | undefined,
    allowedColumns: string[],
  ): string | undefined {
    if (!column) return undefined;

    // Whitelist check
    if (!allowedColumns.includes(column)) {
      return undefined;
    }

    return column;
  }

  /**
   * Safely add filters to QueryBuilder
   * Handles null/undefined values gracefully
   */
  static addFilters(
    qb: any,
    filters: Record<string, any>,
    columnMappings: Record<string, string>,
  ): void {
    Object.entries(filters).forEach(([key, value]) => {
      if (value === null || value === undefined) return;

      const column = columnMappings[key] || key;

      if (Array.isArray(value)) {
        qb.andWhere(`${column} IN (:...${key})`, { [`${key}`]: value });
      } else if (typeof value === 'string' && key.includes('Like')) {
        qb.andWhere(`${column} ILIKE :${key}`, { [`${key}`]: `%${value}%` });
      } else {
        qb.andWhere(`${column} = :${key}`, { [`${key}`]: value });
      }
    });
  }

  /**
   * Add date range filters to QueryBuilder
   */
  static addDateRangeFilters(
    qb: any,
    column: string,
    after?: string,
    before?: string,
  ): void {
    if (after) {
      qb.andWhere(`${column} >= :after`, { after });
    }
    if (before) {
      qb.andWhere(`${column} <= :before`, { before });
    }
  }

  /**
   * Add text search filter
   * Searches across multiple columns
   */
  static addSearchFilter(
    qb: any,
    searchTerm: string,
    searchableColumns: string[],
  ): void {
    if (!searchTerm || searchableColumns.length === 0) return;

    const searchPattern = `%${searchTerm}%`;
    const conditions = searchableColumns
      .map((col) => `${col} ILIKE :search`)
      .join(' OR ');

    qb.andWhere(`(${conditions})`, { search: searchPattern });
  }
}
