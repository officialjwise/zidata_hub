import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { UserRole } from '../../../common/constants/user-role.enum';

export class AdminUserFilterDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Filter by email address',
    example: 'kwame.mensah@example.com',
  })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    description: 'Filter by user status',
    enum: ['active', 'disabled'],
    example: 'active',
  })
  @IsOptional()
  @IsEnum(['active', 'disabled'])
  status?: 'active' | 'disabled';

  @ApiPropertyOptional({
    description: 'Filter by user role',
    enum: UserRole,
    example: UserRole.CUSTOMER,
  })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({
    description: 'Show users created after this date (ISO 8601)',
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsISO8601()
  createdAfter?: string;

  @ApiPropertyOptional({
    description: 'Show users created before this date (ISO 8601)',
    example: '2024-12-31T23:59:59Z',
  })
  @IsOptional()
  @IsISO8601()
  createdBefore?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({
    description: 'New user status (active or disabled)',
    enum: ['active', 'disabled'],
    example: 'disabled',
  })
  @IsEnum(['active', 'disabled'], {
    message: 'status must be either active or disabled',
  })
  status: 'active' | 'disabled';
}

export class UpdateUserRoleDto {
  @ApiProperty({
    description: 'New user role',
    enum: UserRole,
    example: UserRole.SUPER_ADMIN,
  })
  @IsEnum(UserRole, {
    message: `role must be one of: ${Object.values(UserRole).join(', ')}`,
  })
  role: UserRole;
}

export class AdminUserDto {
  @ApiProperty({
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'User ID (UUID)',
  })
  id: string;

  @ApiProperty({
    example: 'kwame.mensah@example.com',
    description: 'Email address',
  })
  email: string;

  @ApiProperty({
    example: 'Kwame Mensah',
    description: 'Full name',
  })
  name: string;

  @ApiProperty({
    example: '+234***2189',
    description: 'Masked phone number',
  })
  phoneNumber: string | null;

  @ApiProperty({
    enum: UserRole,
    example: UserRole.CUSTOMER,
    description: 'User role',
  })
  role: UserRole;

  @ApiProperty({
    example: true,
    description: 'Whether user account is active',
  })
  isActive: boolean;

  @ApiProperty({
    example: true,
    description: 'Whether 2FA is enabled for this user',
  })
  mfaEnabled: boolean;

  @ApiProperty({
    example: '2024-01-15T10:30:00Z',
    description: 'Account creation date',
  })
  createdAt: Date;

  @ApiProperty({
    example: '2024-01-20T15:45:00Z',
    description: 'Last account update date',
  })
  updatedAt: Date;
}

export class AdminUserDetailDto extends AdminUserDto {
  @ApiProperty({
    example: 125,
    description: 'Total number of orders placed by user',
  })
  totalOrders: number;

  @ApiProperty({
    example: '5245.75',
    description: 'Total amount spent (GHS)',
  })
  totalSpent: string | null;

  @ApiProperty({
    example: 120,
    description: 'Number of successful orders',
  })
  successfulOrders: number;

  @ApiProperty({
    example: 5,
    description: 'Number of failed orders',
  })
  failedOrders: number;

  @ApiProperty({
    example: '2024-01-20T14:30:00Z',
    description: 'Last order placed date',
  })
  lastOrderDate: Date | null;
}

export class AdminUserListDto {
  @ApiProperty({
    type: AdminUserDto,
    isArray: true,
    description: 'List of users',
  })
  data: AdminUserDto[];

  @ApiProperty({
    description: 'Pagination metadata',
  })
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}
