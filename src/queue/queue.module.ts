import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { NotificationsProcessor } from './processors/notifications.processor';
import { NotificationQueueService } from './services/notification-queue.service';
import { NotificationsModule } from '../modules/notifications/notifications.module';

/**
 * Global queue module. Bull + Redis powers the single remaining background
 * pipeline: outbound notification emails (welcome, password reset, MFA OTP).
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => ({
        redis: {
          host: process.env['REDIS_HOST'] ?? 'localhost',
          port: parseInt(process.env['REDIS_PORT'] ?? '6379', 10),
          password: process.env['REDIS_PASSWORD'] ?? undefined,
          db: parseInt(process.env['REDIS_QUEUE_DB'] ?? '1', 10),
          enableOfflineQueue: true,
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: {
            age: 3600,
          },
          removeOnFail: {
            age: 86400,
          },
        },
      }),
    }),
    BullModule.registerQueue({ name: 'notifications' }),
    NotificationsModule,
  ],
  providers: [NotificationsProcessor, NotificationQueueService],
  exports: [BullModule, NotificationQueueService],
})
export class QueueModule {}
