import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { EmailTemplateEngine, TemplateContext } from './email-template.engine';

export interface NotificationPayload {
  to: string; // Email address
  subject?: string;
  message: string;
  html?: string; // HTML body for emails
}

/**
 * Email-only notification service. Slim build dropped SMS — every channel is
 * email. Supports template-driven and ad-hoc sends.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private mailTransporter: nodemailer.Transporter | null = null;
  private mailTransportInitialized = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly emailTemplateEngine: EmailTemplateEngine,
  ) {}

  async send(payload: NotificationPayload): Promise<boolean> {
    try {
      await this.sendEmail(
        payload.to,
        payload.subject ?? 'Notification',
        payload.message,
        payload.html,
      );
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to send email to ${payload.to}: ${error instanceof Error ? error.message : String(error)}`,
        NotificationsService.name,
      );
      return false;
    }
  }

  async sendTemplatedEmail(
    to: string,
    templateName: string,
    context: TemplateContext,
  ): Promise<boolean> {
    try {
      const subject = this.emailTemplateEngine.getEmailSubject(
        templateName,
        context,
      );
      const html = this.emailTemplateEngine.renderTemplate(
        templateName,
        context,
      );

      return await this.send({
        to,
        subject,
        message: subject,
        html,
      });
    } catch (error) {
      this.logger.error(
        `Failed to send templated email (template: ${templateName}) to ${to}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  async sendWelcomeEmail(
    to: string,
    name: string,
    phone: string,
    createdAt: string,
  ): Promise<void> {
    const currentYear = new Date().getFullYear();
    const context: TemplateContext = {
      NAME: name,
      EMAIL: to,
      PHONE: phone,
      CREATED_AT: createdAt,
      APP_URL:
        this.configService.get<string>('APP_URL') || 'https://app.zidatahub.gh',
      SUPPORT_PHONE:
        this.configService.get<string>('SUPPORT_PHONE') || '+233800000000',
      SUPPORT_EMAIL:
        this.configService.get<string>('SUPPORT_EMAIL') ||
        'support@zidatahub.gh',
      CURRENT_YEAR: currentYear,
    };

    await this.sendTemplatedEmail(to, 'welcome', context);
  }

  async sendPasswordResetEmail(
    to: string,
    name: string,
    resetLink: string,
    expirationTime: string = '30 minutes',
  ): Promise<void> {
    const currentYear = new Date().getFullYear();
    const context: TemplateContext = {
      NAME: name,
      RESET_LINK: resetLink,
      EXPIRATION_TIME: expirationTime,
      SUPPORT_PHONE:
        this.configService.get<string>('SUPPORT_PHONE') || '+233800000000',
      SUPPORT_EMAIL:
        this.configService.get<string>('SUPPORT_EMAIL') ||
        'support@zidatahub.gh',
      CURRENT_YEAR: currentYear,
    };

    await this.sendTemplatedEmail(to, 'password-reset', context);
  }

  async sendPasswordResetSuccessEmail(
    to: string,
    name: string,
    resetTime: string,
  ): Promise<void> {
    const currentYear = new Date().getFullYear();
    const context: TemplateContext = {
      NAME: name,
      EMAIL: to,
      RESET_TIME: resetTime,
      APP_URL:
        this.configService.get<string>('APP_URL') || 'https://app.zidatahub.gh',
      SUPPORT_PHONE:
        this.configService.get<string>('SUPPORT_PHONE') || '+233800000000',
      SUPPORT_EMAIL:
        this.configService.get<string>('SUPPORT_EMAIL') ||
        'support@zidatahub.gh',
      CURRENT_YEAR: currentYear,
    };

    await this.sendTemplatedEmail(to, 'password-reset-success', context);
  }

  async sendOtpEmail(
    email: string,
    otp: string,
    validityMinutes: number = 10,
  ): Promise<void> {
    const appName = this.configService.get<string>('APP_NAME') || 'Zidata Hub';
    const currentYear = new Date().getFullYear();

    const context: TemplateContext = {
      APP_NAME: appName,
      OTP: otp,
      EXPIRY_MINUTES: validityMinutes,
      SUPPORT_EMAIL:
        this.configService.get<string>('SUPPORT_EMAIL') ||
        'support@zidatahub.com',
      CURRENT_YEAR: currentYear,
    };

    const delivered = await this.sendTemplatedEmail(
      email,
      'otp-verification',
      context,
    );

    if (!delivered) {
      const nodeEnv = this.configService.get<string>('NODE_ENV');
      const optIn =
        this.configService.get<string>('DEV_OTP_LOG_FALLBACK') !== 'false';
      if (nodeEnv !== 'production' && optIn) {
        this.logger.warn(
          `[DEV OTP FALLBACK] Email delivery failed for ${email}. ` +
            `OTP=${otp} (valid ${validityMinutes}m). ` +
            `Set DEV_OTP_LOG_FALLBACK=false to disable this log.`,
        );
      } else {
        this.logger.error(
          `OTP email delivery failed for ${email}. User cannot complete MFA. ` +
            `Check SMTP credentials and provider deliverability.`,
        );
      }
    }
  }

  private async sendEmail(
    to: string,
    subject: string,
    body: string,
    html?: string,
  ): Promise<void> {
    const transporter = this.getOrCreateMailTransporter();
    if (!transporter) {
      this.logger.log(
        `[Email:FALLBACK] To: ${to} | Subject: ${subject} | Text: ${body} | HTML: ${html ? '[HTML content provided]' : '[No HTML]'}`,
      );
      return;
    }

    const from =
      this.configService.get<string>('SMTP_FROM') || 'no-reply@zidatahub.gh';
    await transporter.sendMail({
      from,
      to,
      subject,
      text: body,
      html: html ?? body,
    });
  }

  private getOrCreateMailTransporter(): nodemailer.Transporter | null {
    if (this.mailTransportInitialized) {
      return this.mailTransporter;
    }

    this.mailTransportInitialized = true;

    const host = this.configService.get<string>('SMTP_HOST');
    const port = Number(this.configService.get<string>('SMTP_PORT') || '587');
    const secure =
      this.configService.get<string>('SMTP_SECURE') === 'true' || port === 465;
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');

    if (!host || !user || !pass) {
      this.logger.warn(
        'SMTP is not fully configured. Email delivery will use log fallback.',
      );
      this.mailTransporter = null;
      return this.mailTransporter;
    }

    this.mailTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      requireTLS: !secure,
      tls: { servername: host },
    });

    return this.mailTransporter;
  }
}
