import { ValidationPipe } from '@nestjs/common';

/**
 * Global validation pipe configuration.
 * - whitelist: strips properties not decorated in the DTO
 * - forbidNonWhitelisted: throws 400 if extra properties are present
 * - transform: auto-transforms payloads to DTO class instances
 * - transformOptions.enableImplicitConversion: converts query string numbers to number type
 */
export const globalValidationPipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: {
    enableImplicitConversion: false,
  },
});
