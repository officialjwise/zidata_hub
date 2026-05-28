import { Injectable, Logger } from '@nestjs/common';
import {
  DataSource,
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Wallet } from '../entities/wallet.entity';
import { UserRole } from '../../../common/constants/user-role.enum';

/**
 * Automatically creates a wallet entry for each new non-admin user. The
 * wallet exists for refund credit only — no funding path.
 */
@EventSubscriber()
@Injectable()
export class WalletSubscriber implements EntitySubscriberInterface<User> {
  private readonly logger = new Logger(WalletSubscriber.name);

  constructor(private readonly dataSource: DataSource) {
    dataSource.subscribers.push(this);
  }

  listenTo() {
    return User;
  }

  async afterInsert(event: InsertEvent<User>): Promise<void> {
    // Super-admins don't have a wallet.
    if (event.entity.role === UserRole.SUPER_ADMIN) return;

    try {
      const wallet = event.manager.create(Wallet, {
        userId: event.entity.id,
        balance: '0.00',
        currency: 'GHS',
      });
      await event.manager.save(Wallet, wallet);
      this.logger.debug(`Wallet created for user ${event.entity.id}`);
    } catch (error) {
      this.logger.error(
        `Failed to create wallet for user ${event.entity.id}`,
        error instanceof Error ? error.message : String(error),
      );
      // Don't throw — allow user creation to proceed even if wallet creation fails.
    }
  }
}
