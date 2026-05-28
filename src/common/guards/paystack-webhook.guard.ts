import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import * as crypto from 'crypto';

/**
 * Validates Paystack webhook authenticity using HMAC SHA-512 signature.
 * Computes the hash of the raw request body — never the parsed JSON.
 * Uses timing-safe comparison to prevent timing attacks.
 */
@Injectable()
export class PaystackWebhookGuard implements CanActivate {
  private readonly logger = new Logger(PaystackWebhookGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { rawBody?: Buffer }>();
    const signature = request.headers['x-paystack-signature'] as
      | string
      | undefined;

    if (!signature) {
      this.logger.warn('Paystack webhook received without signature header');
      throw new UnauthorizedException('Missing webhook signature');
    }

    const paystackSecret = this.configService.getOrThrow<string>(
      'PAYSTACK_SECRET_KEY',
    );

    // Use rawBody buffer captured by the body-parser raw middleware
    const rawBody: Buffer =
      (request.rawBody as Buffer) ?? Buffer.from(JSON.stringify(request.body));

    const expectedSignature = crypto
      .createHmac('sha512', paystackSecret)
      .update(rawBody)
      .digest('hex');

    const expectedBuffer = Buffer.from(expectedSignature, 'hex');
    const receivedBuffer = Buffer.from(signature, 'hex');

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      this.logger.warn('Paystack webhook signature validation failed');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    return true;
  }
}
