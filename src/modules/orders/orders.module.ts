import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from './entities/order.entity';
import { Bundle } from '../catalog/entities/bundle.entity';
import { Payment } from '../payments/entities/payment.entity';
import { OrdersService } from './orders.service';
import { ReceiptService } from './receipt.service';
import { OrdersController } from './orders.controller';
import { CatalogModule } from '../catalog/catalog.module';
import { AuditModule } from '../audit/audit.module';
import { UsersModule } from '../users/users.module';
import { WalletModule } from '../wallet/wallet.module';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Order, Bundle, Payment]),
    CatalogModule,
    AuditModule,
    UsersModule,
    WalletModule,
    PaymentsModule,
  ],
  providers: [OrdersService, ReceiptService],
  controllers: [OrdersController],
  exports: [OrdersService],
})
export class OrdersModule {}
