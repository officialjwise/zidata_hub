import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { OrdersService } from './orders.service';
import { ReceiptService } from './receipt.service';
import { PaymentsService } from '../payments/payments.service';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import {
  CreateGuestOrderDto,
  CreateOrderDto,
  GuestCheckoutResponseDto,
  OrderPaymentMethod,
} from './dto/create-order.dto';
import { OrderQueryDto } from './dto/order-query.dto';
import { OrderResponseDto } from './dto/order-response.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { Public } from '../../common/decorators/public.decorator';
import {
  CurrentUser,
  JwtPayload,
} from '../../common/decorators/current-user.decorator';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly receiptService: ReceiptService,
    private readonly paymentsService: PaymentsService,
  ) {}

  // Defined BEFORE the dynamic :id routes so '/orders/:id/receipt.html' is
  // matched as a literal sub-route, not interpreted as id='receipt.html'.
  @Get(':id/receipt.html')
  @ApiBearerAuth()
  @SkipTransform()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @ApiOperation({
    summary: 'Download a printable HTML receipt for a paid order',
    description:
      'Returns a self-contained, print-friendly HTML page. Returns 404 if ' +
      'the order is not in PAID status.',
  })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'HTML receipt' })
  @ApiResponse({ status: 404, description: 'Order not found or not paid' })
  async getReceipt(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<string> {
    return this.receiptService.renderHtml(user.sub, id);
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Create a new order',
    description:
      'Creates the order in PENDING_PAYMENT. To complete payment: ' +
      'POST /payments/initialize for Paystack, OR POST /orders/:id/pay-with-wallet ' +
      "to settle from the caller's refund credit.",
  })
  @ApiResponse({
    status: 201,
    description: 'Order created',
    type: OrderResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 404, description: 'Bundle not found' })
  @ApiResponse({ status: 409, description: 'Duplicate idempotency key' })
  @ApiResponse({ status: 422, description: 'Invalid phone number' })
  async createOrder(
    @Body() dto: CreateOrderDto,
    @Req() req: Request & { user: JwtPayload },
  ) {
    const order = await this.ordersService.createOrder(dto, req.user.sub);

    if (dto.paymentMethod === OrderPaymentMethod.WALLET) {
      return this.ordersService.payOrderWithWallet(order.id, req.user.sub);
    }
    return order;
  }

  @Post(':id/pay-with-wallet')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Pay a pending order from the caller's wallet",
    description:
      'Spends prior refund / retry credit. Atomic — wallet debit + order PAID ' +
      'happen in one transaction; if balance is insufficient, the order stays ' +
      'in PENDING_PAYMENT.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'Order paid from wallet' })
  @ApiResponse({
    status: 400,
    description: 'Insufficient balance or wrong owner',
  })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async payOrderWithWallet(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.ordersService.payOrderWithWallet(id, user.sub);
  }

  @Post('guest/checkout')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Guest checkout — create order + initialize Paystack in one call',
    description:
      'For unauthenticated users. Creates an order with userId=null and ' +
      'immediately initializes a Paystack transaction.',
  })
  @ApiResponse({
    status: 201,
    description: 'Order created + Paystack URL ready',
    type: GuestCheckoutResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 404, description: 'Bundle not found' })
  @ApiResponse({ status: 409, description: 'Duplicate idempotency key' })
  @ApiResponse({ status: 422, description: 'Invalid phone number' })
  async guestCheckout(
    @Body() dto: CreateGuestOrderDto,
  ): Promise<GuestCheckoutResponseDto> {
    const order = await this.ordersService.createOrder(
      {
        bundleId: dto.bundleId,
        phoneNumber: dto.phoneNumber,
        email: dto.email,
        idempotencyKey: dto.idempotencyKey,
      },
      null,
    );

    const payment = await this.paymentsService.initializePayment(
      { orderId: order.id },
      null,
    );

    return {
      orderId: order.id,
      referenceCode: order.referenceCode,
      authorizationUrl: payment.authorizationUrl,
      paystackReference: payment.reference,
    };
  }

  @Get('history')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the current user order history (paginated)' })
  @ApiResponse({ status: 200, description: 'Order history returned' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async getHistory(
    @CurrentUser() user: JwtPayload,
    @Query() query: OrderQueryDto,
  ) {
    return this.ordersService.findUserOrders(user.sub, query);
  }

  @Get(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get a single user order by ID' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({
    status: 200,
    description: 'Order returned',
    type: OrderResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async getById(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ordersService.findUserOrderById(user.sub, id);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a pending payment order (phone/email)' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({
    status: 200,
    description: 'Order updated',
    type: OrderResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: 'Order cannot be updated in current status',
  })
  async updateOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderDto,
  ) {
    return this.ordersService.updateUserOrder(user.sub, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Soft delete a pending payment order' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiResponse({ status: 204, description: 'Order deleted' })
  @ApiResponse({
    status: 409,
    description: 'Order cannot be deleted in current status',
  })
  async deleteOrder(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.ordersService.softDeleteUserOrder(user.sub, id);
  }

  @Public()
  @Get('public/recent')
  @ApiOperation({
    summary: 'Recent paid orders for the homepage social-proof ticker',
    description:
      'Returns the latest N paid orders with the recipient phone partially ' +
      'masked. Exposes only network, bundle size, masked phone, and timestamp.',
  })
  async recentPublic(
    @Query('limit', new DefaultValuePipe(8), ParseIntPipe) limit: number,
  ) {
    return this.ordersService.listRecentPublic(
      Math.min(Math.max(limit, 1), 20),
    );
  }

  @Public()
  @Get(':referenceCode/status')
  @ApiOperation({ summary: 'Get order status by reference code' })
  @ApiParam({ name: 'referenceCode', example: 'TXN-A1B2C3D4E5F6' })
  @ApiResponse({
    status: 200,
    description: 'Order status returned',
    type: OrderResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Order not found' })
  async getStatus(@Param('referenceCode') referenceCode: string) {
    return this.ordersService.findByReferenceCode(referenceCode);
  }
}
