import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { Order } from '../orders/entities/order.entity';
import { Bundle } from '../catalog/entities/bundle.entity';
import { User } from '../users/entities/user.entity';
import { Payment } from '../payments/entities/payment.entity';
import { SystemSetting } from './entities/system-setting.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { Refund } from '../wallet/entities/refund.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { WalletLedgerEntry } from '../wallet/entities/wallet-ledger.entity';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { AuditModule } from '../audit/audit.module';
import { CatalogModule } from '../catalog/catalog.module';
import { WalletModule } from '../wallet/wallet.module';
import { PaymentsModule } from '../payments/payments.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      Bundle,
      User,
      Payment,
      SystemSetting,
      AuditLog,
      Refund,
      Wallet,
      WalletLedgerEntry,
    ]),
    HttpModule.register({ timeout: 15000, maxRedirects: 3 }),
    AuditModule,
    CatalogModule,
    WalletModule,
    PaymentsModule,
  ],
  providers: [AdminService],
  controllers: [AdminController],
})
export class AdminModule {}
