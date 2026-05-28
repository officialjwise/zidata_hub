import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator';
import { SKIP_TRANSFORM_KEY } from '../decorators/skip-transform.decorator';

export interface TransformedResponse<T> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
}

/**
 * Sensible per-method default when the controller doesn't declare
 * @ResponseMessage(...). Better than leaking `null` to clients (which often
 * gets surfaced as a blank toast).
 */
function defaultMessageFor(method: string, status: number): string {
  if (status >= 400) return 'Request failed';
  switch (method) {
    case 'POST':
      return status === 201 ? 'Created' : 'OK';
    case 'PATCH':
    case 'PUT':
      return 'Updated';
    case 'DELETE':
      return 'Deleted';
    default:
      return 'OK';
  }
}

/**
 * Wraps all successful controller responses in the standard API envelope:
 * { success: true, statusCode, message?, data }
 *
 * Add a per-endpoint message with the @ResponseMessage('...') decorator.
 */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  TransformedResponse<T>
> {
  constructor(private readonly reflector: Reflector) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<TransformedResponse<T>> {
    const httpResponse = context
      .switchToHttp()
      .getResponse<{ statusCode: number }>();
    const httpRequest = context.switchToHttp().getRequest<{ method: string }>();

    // Endpoints returning raw HTML / files / streams opt out via @SkipTransform().
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_TRANSFORM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle() as unknown as Observable<TransformedResponse<T>>;
    }

    const message = this.reflector.getAllAndOverride<string>(
      RESPONSE_MESSAGE_KEY,
      [context.getHandler(), context.getClass()],
    );

    return next.handle().pipe(
      map((value) => {
        if (
          value !== null &&
          typeof value === 'object' &&
          '__envelope' in (value as Record<string, unknown>)
        ) {
          // Already wrapped — pass through (e.g. webhook returns raw 200)
          return value as unknown as TransformedResponse<T>;
        }

        const statusCode = httpResponse.statusCode;
        // Key order: success → statusCode → message → data (message always present)
        return {
          success: true as const,
          statusCode,
          message: message ?? defaultMessageFor(httpRequest.method, statusCode),
          data: value,
        };
      }),
    );
  }
}
