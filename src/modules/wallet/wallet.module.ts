import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallet } from './entities/wallet.entity';
import { WalletLedgerEntry } from './entities/wallet-ledger.entity';
import { Refund } from './entities/refund.entity';
import { User } from '../users/entities/user.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { WalletService } from './wallet.service';
import { WalletController } from './wallet.controller';
import { WalletSubscriber } from './subscribers/wallet.subscriber';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Wallet,
      WalletLedgerEntry,
      Refund,
      User,
      AuditLog,
    ]),
    UsersModule,
  ],
  providers: [WalletService, WalletSubscriber],
  controllers: [WalletController],
  exports: [WalletService],
})
export class WalletModule {}
