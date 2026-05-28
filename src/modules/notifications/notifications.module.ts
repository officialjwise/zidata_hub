import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { NotificationsService } from './notifications.service';
import { EmailTemplateEngine } from './email-template.engine';

@Module({
  imports: [HttpModule],
  providers: [NotificationsService, EmailTemplateEngine],
  exports: [NotificationsService, EmailTemplateEngine],
})
export class NotificationsModule {}
