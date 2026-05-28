import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { AdminOrderQueryDto } from './dto/admin-order-query.dto';
import { CreateBundleDto } from './dto/create-bundle.dto';
import { UpdateBundleDto } from './dto/update-bundle.dto';
import { DashboardStatsDto } from './dto/dashboard-stats.dto';
import {
  AnalyticsFilterDto,
  AnalyticsResponseDto,
  PerformanceAnalyticsDto,
} from './dto/analytics.dto';
import {
  AdminUserFilterDto,
  UpdateUserStatusDto,
  UpdateUserRoleDto,
  AdminUserDetailDto,
} from './dto/user-management.dto';
import { AdminBundleFilterDto } from './dto/bundle-management.dto';
import { AdminUpdateUserDto } from './dto/update-user.dto';
import {
  SystemSettingDto,
  UpdateSystemSettingDto,
} from './dto/system-settings.dto';
import { PricingMatrixDto } from './dto/pricing.dto';
import { RefundOrderDto } from './dto/refund-order.dto';
import { AuditLogFilterDto } from './dto/audit-log-filter.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import {
  CurrentUser,
  JwtPayload,
} from '../../common/decorators/current-user.decorator';
import { UserRole } from '../../common/constants/user-role.enum';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(UserRole.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ── Refunds ───────────────────────────────────────────────────────────────

  @Get('refunds')
  @ApiOperation({
    summary: 'List refunds (paginated, filterable by status + date range)',
  })
  async listRefunds(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('status') status?: string,
    @Query('createdAfter') createdAfter?: string,
    @Query('createdBefore') createdBefore?: string,
  ) {
    return this.adminService.listRefunds({
      page,
      limit,
      status,
      createdAfter,
      createdBefore,
    });
  }

  @Post('orders/:idOrRef/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Manually refund a PAID order',
    description:
      'Flips the order to REFUNDED, credits the customer wallet with a refund ' +
      "ledger entry, and records a Refund row. Idempotent on the order's id.",
  })
  @ApiParam({
    name: 'idOrRef',
    description: 'Order UUID or reference_code (TXN-...)',
  })
  @ApiResponse({ status: 200, description: 'Refund issued' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async refundOrder(
    @Param('idOrRef') idOrRef: string,
    @Body() dto: RefundOrderDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.refundOrder(idOrRef, dto.reason, admin.sub);
  }

  // ── Dashboard + orders ────────────────────────────────────────────────────

  @Get('dashboard')
  @ApiOperation({ summary: 'Get dashboard statistics' })
  @ApiResponse({
    status: 200,
    description: 'Dashboard stats',
    type: DashboardStatsDto,
  })
  async getDashboard(): Promise<DashboardStatsDto> {
    return this.adminService.getDashboardStats();
  }

  @Get('orders')
  @ApiOperation({ summary: 'Search and filter all orders' })
  @ApiResponse({ status: 200, description: 'Paginated orders list' })
  async getOrders(@Query() query: AdminOrderQueryDto) {
    return this.adminService.findOrders(query);
  }

  @Get('orders/:idOrRef')
  @ApiOperation({
    summary: 'Get a single order with payment, refunds, and audit trail',
    description:
      'Param accepts either the order UUID or its reference_code (TXN-xxxx).',
  })
  @ApiParam({
    name: 'idOrRef',
    description: 'Order UUID or reference_code (TXN-...)',
  })
  async getOrderDetails(@Param('idOrRef') idOrRef: string) {
    return this.adminService.getOrderDetails(idOrRef);
  }

  // ── Bundles CRUD ──────────────────────────────────────────────────────────

  @Post('bundles')
  @ResponseMessage('Bundle created successfully')
  @ApiOperation({ summary: 'Create a new bundle in the catalog' })
  @ApiResponse({ status: 201, description: 'Bundle created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async createBundle(
    @Body() dto: CreateBundleDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.createBundle(dto, admin.sub);
  }

  @Get('bundles')
  @ApiOperation({
    summary: 'List bundles with filtering, sorting, and pagination',
  })
  async getBundles(@Query() query: AdminBundleFilterDto) {
    return this.adminService.findBundles(query);
  }

  @Get('bundles/:id')
  @ApiOperation({
    summary: 'Get a single bundle by id or public_id',
    description: 'Param accepts UUID or public_id (bdl_<ULID>).',
  })
  @ApiParam({ name: 'id' })
  async getBundleById(@Param('id') idOrPublicId: string) {
    return this.adminService.findBundleById(idOrPublicId);
  }

  @Patch('bundles/:id')
  @ApiOperation({ summary: 'Update a bundle (price, status, details)' })
  @ApiParam({ name: 'id' })
  async updateBundle(
    @Param('id') idOrPublicId: string,
    @Body() dto: UpdateBundleDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.updateBundle(idOrPublicId, dto, admin.sub);
  }

  @Delete('bundles/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete a bundle' })
  @ApiParam({ name: 'id' })
  async deleteBundle(
    @Param('id') idOrPublicId: string,
    @CurrentUser() admin: JwtPayload,
  ): Promise<void> {
    await this.adminService.softDeleteBundle(idOrPublicId, admin.sub);
  }

  @Patch('bundles/:id/restore')
  @ApiOperation({ summary: 'Restore a previously soft-deleted bundle' })
  @ApiParam({ name: 'id' })
  async restoreBundle(
    @Param('id') idOrPublicId: string,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.restoreBundle(idOrPublicId, admin.sub);
  }

  // ── Users CRUD ────────────────────────────────────────────────────────────

  @Get('users')
  @ApiOperation({ summary: 'List all registered users (paginated)' })
  async getUsers(@Query() filter: AdminUserFilterDto) {
    return this.adminService.findUsers(filter);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get detailed information for a single user' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async getUserDetail(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AdminUserDetailDto> {
    return this.adminService.findUserById(id);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Enable or disable a user account' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async updateUserStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.updateUserStatus(id, dto.status, admin.sub);
  }

  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Change user role (customer/super_admin)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async updateUserRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.updateUserRole(id, dto.role, admin.sub);
  }

  @Patch('users/:id')
  @ApiOperation({ summary: 'Update user details (name, phone, email)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.updateUser(id, dto, admin.sub);
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete a user account' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async deleteUser(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: JwtPayload,
  ): Promise<void> {
    await this.adminService.softDeleteUser(id, admin.sub);
  }

  @Get('users/:id/orders')
  @ApiOperation({ summary: 'Get order history for a specific user' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  async getUserOrders(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ) {
    return this.adminService.getUserOrders(id, page, limit);
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  @Get('analytics/daily')
  @ApiOperation({ summary: 'Get daily statistics (today)' })
  async getDailyAnalytics(
    @Query() filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    return this.adminService.getDailyAnalytics(filter);
  }

  @Get('analytics/weekly')
  @ApiOperation({ summary: 'Get 7-day rolling statistics' })
  async getWeeklyAnalytics(
    @Query() filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    return this.adminService.getWeeklyAnalytics(filter);
  }

  @Get('analytics/monthly')
  @ApiOperation({ summary: 'Get month-to-date statistics' })
  async getMonthlyAnalytics(
    @Query() filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    return this.adminService.getMonthlyAnalytics(filter);
  }

  @Get('analytics/cumulative')
  @ApiOperation({ summary: 'Get all-time statistics' })
  async getCumulativeAnalytics(): Promise<AnalyticsResponseDto> {
    return this.adminService.getCumulativeAnalytics();
  }

  @Get('analytics/revenue')
  @ApiOperation({ summary: 'Get revenue breakdown by network and bundle' })
  async getRevenueAnalytics(
    @Query() filter: AnalyticsFilterDto,
  ): Promise<AnalyticsResponseDto> {
    return this.adminService.getRevenueAnalytics(filter);
  }

  @Get('analytics/by-channel')
  @ApiOperation({
    summary: 'Order counts + revenue split by channel (guest/customer)',
  })
  async getOrdersByChannel() {
    return this.adminService.getOrdersByChannel();
  }

  @Get('analytics/timeseries')
  @ApiOperation({
    summary: 'Daily order + revenue + data-volume series for the last N days',
    description:
      'Zero-filled per UTC day. `days` defaults to 30 and is clamped to [1, 90].',
  })
  async getTimeseries(
    @Query('days', new ParseIntPipe({ optional: true })) days = 30,
  ) {
    return this.adminService.getTimeseries(Math.min(90, Math.max(1, days)));
  }

  @Get('analytics/performance')
  @ApiOperation({ summary: 'Get payment performance KPIs' })
  async getPerformanceAnalytics(): Promise<PerformanceAnalyticsDto> {
    return this.adminService.getPerformanceAnalytics();
  }

  @Get('treasury')
  @ApiOperation({
    summary: 'Treasury summary',
    description:
      'Gross revenue (sum of PAID orders) − admin-issued refunds − Paystack fees.',
  })
  async getTreasury() {
    return this.adminService.getTreasurySummary();
  }

  // ── Audit logs ────────────────────────────────────────────────────────────

  @Get('audit-logs')
  @ApiOperation({ summary: 'List audit logs (paginated)' })
  async getAuditLogs(@Query() filter: AuditLogFilterDto) {
    return this.adminService.getAuditLogs(filter);
  }

  // ── Settings ──────────────────────────────────────────────────────────────

  @Get('settings')
  @ApiOperation({ summary: 'List all system settings' })
  @ApiResponse({
    status: 200,
    description: 'Settings returned',
    type: [SystemSettingDto],
  })
  async getSystemSettings() {
    return this.adminService.listSystemSettings();
  }

  @Get('settings/:key')
  @ApiOperation({ summary: 'Get a single system setting by key' })
  async getSystemSetting(@Param('key') key: string) {
    return this.adminService.getSystemSettingByKey(key);
  }

  @Put('settings/:key')
  @ApiOperation({ summary: 'Create or update a system setting' })
  async upsertSystemSetting(
    @Param('key') key: string,
    @Body() dto: UpdateSystemSettingDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.upsertSystemSetting(key, dto, admin.sub);
  }

  // ── Pricing matrix (retail per-GB per network) ────────────────────────────

  @Get('pricing')
  @ApiOperation({
    summary: 'Read the per-network retail per-GB pricing matrix',
  })
  async getPricing(): Promise<PricingMatrixDto> {
    return this.adminService.getPricingMatrix();
  }

  @Put('pricing')
  @ApiOperation({
    summary: 'Update the per-network retail per-GB pricing matrix',
  })
  async updatePricing(
    @Body() body: PricingMatrixDto,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.adminService.updatePricingMatrix(body, admin.sub);
  }
}
