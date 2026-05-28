import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentsService } from './payments.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { PaymentInitResponseDto } from './dto/payment-response.dto';
import { Public } from '../../common/decorators/public.decorator';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PaystackWebhookGuard } from '../../common/guards/paystack-webhook.guard';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('initialize')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Initialize a Paystack payment for an order',
  })
  @ApiResponse({
    status: 201,
    description: 'Payment initialized',
    type: PaymentInitResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 404, description: 'Order not found' })
  @ApiResponse({
    status: 422,
    description: 'Order not in pending_payment status',
  })
  async initializePayment(
    @Body() dto: InitializePaymentDto,
    @Req() req: Request & { user: JwtPayload },
  ): Promise<PaymentInitResponseDto> {
    return this.paymentsService.initializePayment(dto, req.user.sub);
  }

  /**
   * Paystack webhook endpoint.
   * Must return 200 OK immediately — Paystack retries on non-2xx.
   * Processing happens asynchronously after response is sent.
   */
  @Public()
  @Post('webhooks/paystack')
  @HttpCode(HttpStatus.OK)
  @UseGuards(PaystackWebhookGuard)
  @ApiOperation({
    summary: 'Paystack webhook receiver (internal — do not call manually)',
  })
  @ApiResponse({ status: 200, description: 'Webhook received' })
  async handlePaystackWebhook(
    @Req()
    req: Request & { body: { event: string; data: { reference: string } } },
  ): Promise<{ received: true }> {
    const { event, data } = req.body;

    if (event === 'charge.success') {
      const ref = data.reference;
      // Only order payments exist in this build — no wallet deposit branch.
      setImmediate(() => {
        this.paymentsService.processWebhookEvent(ref).catch((err: unknown) => {
          void err;
        });
      });
    }

    return { received: true };
  }
}
