import { registerAs } from '@nestjs/config';

export interface PaystackConfig {
  secretKey: string;
  publicKey: string;
  webhookSecret: string;
  callbackUrl: string;
  verifyUrl: string;
  initializeUrl: string;
  retryAttempts: number;
  retryDelaySeconds: number;
}

export default registerAs(
  'paystack',
  (): PaystackConfig => ({
    secretKey: process.env['PAYSTACK_SECRET_KEY'] ?? '',
    publicKey: process.env['PAYSTACK_PUBLIC_KEY'] ?? '',
    webhookSecret: process.env['PAYSTACK_WEBHOOK_SECRET'] ?? '',
    callbackUrl:
      process.env['PAYSTACK_CALLBACK_URL'] ??
      'http://localhost:3000/api/v1/payments/callback',
    verifyUrl:
      process.env['PAYSTACK_VERIFY_URL'] ??
      'https://api.paystack.co/transaction/verify',
    initializeUrl:
      process.env['PAYSTACK_INITIALIZE_URL'] ??
      'https://api.paystack.co/transaction/initialize',
    retryAttempts: 3,
    retryDelaySeconds: 1,
  }),
);
