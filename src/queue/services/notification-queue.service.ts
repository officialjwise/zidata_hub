import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { NotificationJob } from '../processors/notifications.processor';

/**
 * Queue wrapper for notifications. Email-only in this build. Never blocks the
 * request — returns immediately. Welcome / password-reset / MFA-code emails
 * all flow through here when the caller chooses async dispatch.
 */
@Injectable()
export class NotificationQueueService {
  private readonly logger = new Logger(NotificationQueueService.name);

  constructor(
    @InjectQueue('notifications')
    private readonly notificationQueue: Queue<NotificationJob>,
  ) {}

  async enqueueNotification(
    to: string,
    message: string,
    subject?: string,
    html?: string,
  ): Promise<string> {
    try {
      const job = await this.notificationQueue.add(
        {
          to,
          message,
          subject,
          html,
        },
        {
          jobId: `email-${to}-${Date.now()}`,
        },
      );

      this.logger.debug(`Notification enqueued: jobId=${job.id} to=${to}`);
      return job.id.toString();
    } catch (error) {
      this.logger.error(
        `Failed to enqueue notification: to=${to}`,
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }

  async enqueueTemplatedEmail(
    to: string,
    templateName: string,
    context: Record<string, string>,
  ): Promise<string> {
    try {
      const job = await this.notificationQueue.add(
        {
          to,
          message: '',
          templateName,
          context,
        },
        {
          jobId: `email-template-${templateName}-${to}-${Date.now()}`,
        },
      );

      this.logger.debug(
        `Templated email enqueued: jobId=${job.id} template=${templateName} to=${to}`,
      );
      return job.id.toString();
    } catch (error) {
      this.logger.error(
        `Failed to enqueue templated email: template=${templateName} to=${to}`,
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }
  }
}
