import { Injectable, Logger } from '@nestjs/common';

/**
 * Structured Logging Service
 * Provides consistent, structured logging for all services
 * Enables centralized parsing, filtering, and alerting
 */

export interface LogContext {
  userId?: string;
  requestId?: string;
  correlationId?: string;
  service?: string;
  [key: string]: any;
}

export interface LogEntry {
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  context?: LogContext;
  error?: {
    message: string;
    code?: string;
    stack?: string;
  };
}

@Injectable()
export class StructuredLoggingService {
  private readonly logger = new Logger(StructuredLoggingService.name);

  /**
   * Log debug message with context
   */
  debug(message: string, context?: LogContext): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'debug',
      message,
      context,
    };

    if (process.env.NODE_ENV !== 'production') {
      console.debug(JSON.stringify(entry));
    }

    return entry;
  }

  /**
   * Log info message with context
   */
  info(message: string, context?: LogContext): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      message,
      context,
    };

    console.log(JSON.stringify(entry));
    return entry;
  }

  /**
   * Log warning message with context
   */
  warn(message: string, context?: LogContext): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'warn',
      message,
      context,
    };

    console.warn(JSON.stringify(entry));
    return entry;
  }

  /**
   * Log error message with full error details
   */
  error(message: string, error?: Error, context?: LogContext): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: 'error',
      message,
      context,
    };

    if (error) {
      entry.error = {
        message: error.message,
        code: (error as any).code,
        // Never log full stack in production
        stack: process.env.NODE_ENV !== 'production' ? error.stack : undefined,
      };
    }

    console.error(JSON.stringify(entry));
    return entry;
  }

  /**
   * Log security event (potential attack or suspicious activity)
   */
  logSecurityEvent(
    message: string,
    severity: 'info' | 'warn' | 'critical' = 'warn',
    context?: LogContext,
  ): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: severity as any,
      message: `[SECURITY] ${message}`,
      context: {
        ...context,
        type: 'security_event',
        severity,
      },
    };

    if (severity === 'critical') {
      console.error(JSON.stringify(entry));
    } else {
      console.warn(JSON.stringify(entry));
    }

    return entry;
  }

  /**
   * Log authentication event
   */
  logAuthEvent(
    action: 'login' | 'logout' | 'login_failed' | 'password_reset',
    userId: string,
    context?: LogContext,
  ): LogEntry {
    return this.info(`Authentication event: ${action}`, {
      userId,
      event: 'auth',
      action,
      ...context,
    });
  }

  /**
   * Log payment event
   */
  logPaymentEvent(
    action: 'initiated' | 'verified' | 'failed' | 'refunded',
    paymentId: string,
    amount: number,
    currency: string,
    context?: LogContext,
  ): LogEntry {
    return this.info(`Payment event: ${action}`, {
      paymentId,
      event: 'payment',
      action,
      amount,
      currency,
      ...context,
    });
  }

  /**
   * Log database query (only in debug mode)
   */
  logDatabaseQuery(
    query: string,
    duration: number,
    context?: LogContext,
  ): LogEntry {
    return this.debug(`Database query executed in ${duration}ms`, {
      type: 'database_query',
      query,
      durationMs: duration,
      ...context,
    });
  }

  /**
   * Log API request
   */
  logApiRequest(method: string, path: string, context?: LogContext): LogEntry {
    return this.debug(`API request: ${method} ${path}`, {
      type: 'api_request',
      method,
      path,
      ...context,
    });
  }

  /**
   * Log API response
   */
  logApiResponse(
    method: string,
    path: string,
    statusCode: number,
    responseTime: number,
    context?: LogContext,
  ): LogEntry {
    const level = statusCode >= 400 ? 'warn' : 'debug';

    return level === 'debug'
      ? this.debug(`API response: ${method} ${path} ${statusCode}`, {
          type: 'api_response',
          method,
          path,
          statusCode,
          responseTimeMs: responseTime,
          ...context,
        })
      : this.warn(`API response: ${method} ${path} ${statusCode}`, {
          type: 'api_response',
          method,
          path,
          statusCode,
          responseTimeMs: responseTime,
          ...context,
        });
  }

  /**
   * Log cache hit/miss
   */
  logCacheEvent(
    action: 'hit' | 'miss' | 'set' | 'delete',
    key: string,
    context?: LogContext,
  ): LogEntry {
    return this.debug(`Cache ${action}: ${key}`, {
      type: 'cache_event',
      action,
      key,
      ...context,
    });
  }

  /**
   * Mask sensitive fields before logging (PII protection)
   */
  maskSensitiveData(obj: any): any {
    const sensitiveFields = [
      'password',
      'token',
      'secret',
      'key',
      'creditCard',
      'cvv',
      'ssn',
    ];

    const masked = JSON.parse(JSON.stringify(obj));

    const maskField = (obj: any) => {
      if (!obj || typeof obj !== 'object') return;

      for (const key of Object.keys(obj)) {
        if (
          sensitiveFields.some((field) =>
            key.toLowerCase().includes(field.toLowerCase()),
          )
        ) {
          obj[key] = '***REDACTED***';
        } else if (typeof obj[key] === 'object') {
          maskField(obj[key]);
        }
      }
    };

    maskField(masked);
    return masked;
  }
}
