import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { firstValueFrom } from 'rxjs';
import { Payment } from './entities/payment.entity';
import { Order } from '../orders/entities/order.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { PaymentInitResponseDto } from './dto/payment-response.dto';
import { OrderStatus } from '../../common/constants/order-status.enum';
import { PaymentStatus } from '../../common/constants/payment-status.enum';
import { ghsToPesewas } from '../../common/utils/amount-converter';

interface PaystackInitResponse {
  status: boolean;
  message: string;
  data: {
    authorization_url: string;
    access_code: string;
    reference: string;
  };
}

interface PaystackVerifyData {
  status: string;
  reference: string;
  amount: number;
  customer: { email: string };
  paid_at: string;
}

interface PaystackVerifyResponse {
  status: boolean;
  message: string;
  data: PaystackVerifyData;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async initializePayment(
    dto: InitializePaymentDto,
    userId: string | null,
  ): Promise<PaymentInitResponseDto> {
    const order = await this.orderRepo.findOne({ where: { id: dto.orderId } });

    if (!order) {
      throw new NotFoundException(`Order ${dto.orderId} not found`);
    }

    if (userId && order.userId !== userId) {
      throw new UnprocessableEntityException('You do not own this order');
    }

    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new UnprocessableEntityException(
        `Order ${order.referenceCode} cannot be paid — current status: ${order.status}`,
      );
    }

    const existingPayment = await this.paymentRepo.findOne({
      where: { orderId: order.id },
    });

    if (existingPayment) {
      throw new ConflictException(
        `Payment already initialized for order ${order.referenceCode}`,
      );
    }

    const paystackSecret = this.configService.getOrThrow<string>(
      'PAYSTACK_SECRET_KEY',
    );
    const callbackUrl = this.configService.getOrThrow<string>(
      'PAYSTACK_CALLBACK_URL',
    );
    const paystackRef = `${order.referenceCode}_${Date.now()}`;
    const amountPesewas = ghsToPesewas(parseFloat(order.amount));

    const response = await firstValueFrom(
      this.httpService.post<PaystackInitResponse>(
        'https://api.paystack.co/transaction/initialize',
        {
          email: order.email ?? `guest+${order.id}@zidatahub.gh`,
          amount: amountPesewas,
          reference: paystackRef,
          callback_url: callbackUrl,
          metadata: {
            order_id: order.id,
            reference_code: order.referenceCode,
            phone_number: order.phoneNumber,
          },
        },
        {
          headers: {
            Authorization: `Bearer ${paystackSecret}`,
            'Content-Type': 'application/json',
          },
        },
      ),
    );

    if (!response.data.status) {
      throw new InternalServerErrorException(
        `Paystack initialization failed: ${response.data.message}`,
      );
    }

    const payment = this.paymentRepo.create({
      orderId: order.id,
      paystackReference: paystackRef,
      amount: order.amount,
      status: PaymentStatus.PENDING,
    });

    await this.paymentRepo.save(payment);

    return {
      authorizationUrl: response.data.data.authorization_url,
      reference: paystackRef,
      orderId: order.id,
    };
  }

  /**
   * Processes a Paystack webhook event after HMAC signature validation.
   * Always double-verifies via the Paystack API. Uses pessimistic row-level
   * locks to prevent TOCTOU race conditions from duplicate webhooks.
   *
   * Once an order is flipped to PAID, processing stops — this build has no
   * fulfillment step.
   */
  async processWebhookEvent(paystackReference: string): Promise<void> {
    const verifyData = await this.verifyWithPaystack(paystackReference);

    if (!verifyData || verifyData.status !== 'success') {
      this.logger.warn(
        `Paystack verification not success for ref=${paystackReference} status=${verifyData?.status ?? 'null'}`,
      );
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { paystackReference },
        lock: { mode: 'pessimistic_write' },
      });

      if (!payment) {
        this.logger.warn(`No payment found for ref=${paystackReference}`);
        return;
      }

      if (payment.status !== PaymentStatus.PENDING) {
        this.logger.log(
          `Webhook already processed for ref=${paystackReference}`,
        );
        return;
      }

      const order = await manager.findOne(Order, {
        where: { id: payment.orderId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!order || order.status !== OrderStatus.PENDING_PAYMENT) {
        this.logger.log(
          `Order ${payment.orderId} not in PENDING_PAYMENT, skipping`,
        );
        return;
      }

      payment.status = PaymentStatus.SUCCESS;
      payment.paidAt = new Date();
      payment.rawResponse = verifyData as unknown as Record<string, unknown>;
      order.status = OrderStatus.PAID;

      await manager.save(Payment, payment);
      await manager.save(Order, order);

      const auditEntry = manager.create(AuditLog, {
        entityType: 'Payment',
        entityId: payment.id,
        action: 'PAYMENT_SUCCESS',
        actorType: 'system',
        metadata: {
          orderId: order.id,
          referenceCode: order.referenceCode,
          paystackReference,
          amount: payment.amount,
        },
      });
      await manager.save(AuditLog, auditEntry);
    });
  }

  async findPendingOlderThan(minutes: number): Promise<Payment[]> {
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);
    return this.paymentRepo
      .createQueryBuilder('payment')
      .select([
        'payment.id',
        'payment.orderId',
        'payment.paystackReference',
        'payment.createdAt',
      ])
      .where('payment.status = :status', { status: PaymentStatus.PENDING })
      .andWhere('payment.createdAt < :cutoff', { cutoff })
      .getMany();
  }

  private async verifyWithPaystack(
    reference: string,
  ): Promise<PaystackVerifyData | null> {
    const paystackSecret = this.configService.getOrThrow<string>(
      'PAYSTACK_SECRET_KEY',
    );

    try {
      const response = await firstValueFrom(
        this.httpService.get<PaystackVerifyResponse>(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
          { headers: { Authorization: `Bearer ${paystackSecret}` } },
        ),
      );

      return response.data.status ? response.data.data : null;
    } catch (error) {
      this.logger.error(
        `Paystack verify API failed for ref=${reference}`,
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }
  }
}
