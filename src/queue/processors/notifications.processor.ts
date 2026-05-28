import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { NotificationsService } from '../../modules/notifications/notifications.service';

export interface NotificationJob {
  to: string;
  subject?: string;
  message: string;
  html?: string;
  templateName?: string;
  context?: Record<string, string>;
}

/**
 * Processes background email notification jobs. Implements exponential
 * backoff retry on failure (configured at the queue level).
 */
@Processor('notifications')
@Injectable()
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    @Inject(forwardRef(() => NotificationsService))
    private readonly notificationsService: NotificationsService,
  ) {}

  @Process()
  async handleNotification(job: Job<NotificationJob>): Promise<void> {
    const { to, subject, message, html, templateName, context } = job.data;

    try {
      this.logger.log(`Processing notification job: id=${job.id} to=${to}`);

      if (templateName && context) {
        const sent = await this.notificationsService.sendTemplatedEmail(
          to,
          templateName,
          context,
        );
        if (!sent) {
          throw new Error(
            `Templated email send failed: template=${templateName} to=${to}`,
          );
        }
      } else {
        await this.notificationsService.send({
          to,
          subject,
          message,
          html,
        });
      }

      this.logger.log(`Notification job completed: id=${job.id} to=${to}`);
    } catch (error) {
      this.logger.error(
        `Notification job failed: id=${job.id} to=${to} attempt=${job.attemptsMade}`,
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }
}
