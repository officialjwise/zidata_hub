/**
 * ─────────────────────────────────────────────────────────────────────────────
 * CENTRALIZED API MESSAGES & STATUS CODES
 *
 * This file defines all HTTP status codes and business logic messages used
 * throughout the application. This ensures consistency in API responses and
 * makes it easy to update messages globally.
 *
 * Usage in controllers/services:
 *   throw new BadRequestException(MESSAGES.VALIDATION.INVALID_PHONE);
 *   return { success: true, data, message: MESSAGES.AUTH.LOGIN_SUCCESS };
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const MESSAGES = {
  // ─────────────────────────────────────────────────────────────────────────
  // SUCCESS MESSAGES
  // ─────────────────────────────────────────────────────────────────────────
  SUCCESS: {
    GENERIC: 'Operation completed successfully',
    CREATED: 'Resource created successfully',
    UPDATED: 'Resource updated successfully',
    DELETED: 'Resource deleted successfully',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // AUTHENTICATION & AUTHORIZATION
  // ─────────────────────────────────────────────────────────────────────────
  AUTH: {
    LOGIN_SUCCESS: 'Login successful',
    LOGOUT_SUCCESS: 'Logout successful',
    REGISTRATION_SUCCESS:
      'Account created successfully. Please verify your email.',
    PASSWORD_RESET_SENT: 'Password reset link sent to your email',
    PASSWORD_RESET_SUCCESS: 'Password reset successful',
    OTP_SENT: 'OTP sent successfully to your registered phone number',
    OTP_VERIFIED: 'OTP verified successfully',
    OTP_INVALID: 'Invalid or expired OTP. Please try again.',
    OTP_EXPIRED: 'OTP has expired. Please request a new one.',
    OTP_MAX_ATTEMPTS: `Maximum OTP verification attempts exceeded. Please request a new OTP.`,
    TOKEN_REFRESHED: 'Token refreshed successfully',
    TOKEN_INVALID: 'Invalid or expired token',
    SESSION_EXPIRED: 'Your session has expired. Please login again.',
    UNAUTHORIZED: 'Unauthorized access. Please login.',
    FORBIDDEN: 'You do not have permission to perform this action.',
    MFA_REQUIRED: 'Two-factor authentication required. Please verify with OTP.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // VALIDATION ERRORS
  // ─────────────────────────────────────────────────────────────────────────
  VALIDATION: {
    INVALID_EMAIL: 'Invalid email address format',
    INVALID_PHONE:
      'Invalid phone number. Must be in format +233XXXXXXXXX or 0XXXXXXXXX',
    INVALID_UUID: 'Invalid UUID format',
    INVALID_ENUM: 'Invalid enumeration value',
    REQUIRED_FIELD: 'This field is required',
    MINIMUM_LENGTH: 'Minimum length requirement not met',
    MAXIMUM_LENGTH: 'Maximum length exceeded',
    INVALID_PASSWORD:
      'Password must be at least 8 characters with uppercase, lowercase, number, and special character',
    INVALID_AMOUNT: 'Amount must be greater than zero',
    DUPLICATE_EMAIL: 'An account with this email already exists',
    DUPLICATE_PHONE: 'An account with this phone number already exists',
    INVALID_DATE: 'Invalid date format',
    INVALID_CURRENCY: 'Invalid currency code',
    INVALID_NETWORK: 'Invalid telecom network',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // RESOURCE OPERATIONS
  // ─────────────────────────────────────────────────────────────────────────
  RESOURCE: {
    NOT_FOUND: 'Resource not found',
    ALREADY_EXISTS: 'Resource already exists',
    CANNOT_DELETE: 'Resource cannot be deleted',
    INVALID_STATE: 'Resource is in an invalid state for this operation',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // USER OPERATIONS
  // ─────────────────────────────────────────────────────────────────────────
  USER: {
    NOT_FOUND: 'User not found',
    ALREADY_EXISTS: 'User already exists',
    PROFILE_UPDATED: 'Profile updated successfully',
    PASSWORD_CHANGED: 'Password changed successfully',
    EMAIL_VERIFIED: 'Email verified successfully',
    PHONE_VERIFIED: 'Phone number verified successfully',
    INVALID_CREDENTIALS: 'Invalid email or password',
    ACCOUNT_DISABLED: 'Your account has been disabled',
    ACCOUNT_LOCKED:
      'Your account is locked due to multiple failed login attempts',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // ADMIN OPERATIONS
  // ─────────────────────────────────────────────────────────────────────────
  ADMIN: {
    NOT_FOUND: 'Admin user not found',
    SETTINGS_UPDATED: 'System settings updated successfully',
    USER_DISABLED: 'User account disabled successfully',
    USER_ENABLED: 'User account enabled successfully',
    INSUFFICIENT_PERMISSIONS:
      'You do not have sufficient permissions to perform this action',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // ORDERS & TRANSACTIONS
  // ─────────────────────────────────────────────────────────────────────────
  ORDER: {
    CREATED: 'Order created successfully',
    NOT_FOUND: 'Order not found',
    ALREADY_PAID: 'This order has already been paid',
    DATA_BUNDLE_EXPIRED: 'Selected data bundle is no longer available',
    INVALID_PROVIDER: 'Invalid telecom provider',
    CANNOT_CANCEL: 'This order cannot be cancelled',
    CANCELLED: 'Order cancelled successfully',
    REFUND_INITIATED: 'Refund has been initiated',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // PAYMENTS
  // ─────────────────────────────────────────────────────────────────────────
  PAYMENT: {
    INITIALIZED: 'Payment link generated. Redirecting to payment gateway...',
    VERIFICATION: 'Verifying payment status...',
    SUCCESS: 'Payment received successfully',
    FAILED: 'Payment failed. Please try again.',
    PENDING: 'Payment is still pending. Please wait or refresh.',
    CANCELLED: 'Payment was cancelled',
    DUPLICATE_TRANSACTION: 'A transaction with this reference already exists',
    INSUFFICIENT_FUNDS: 'Insufficient funds to complete transaction',
    WEBHOOK_PROCESSING: 'Payment webhook received and is being processed',
    WEBHOOK_INVALID_SIGNATURE: 'Invalid webhook signature. Request rejected.',
    RATE_LIMITED: 'Too many payment attempts. Please wait before trying again.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // SMS & NOTIFICATIONS
  // ─────────────────────────────────────────────────────────────────────────
  SMS: {
    SENT: 'SMS sent successfully',
    FAILED: 'Failed to send SMS. Please try again.',
    NETWORK_ERROR: 'Network error while sending SMS',
    INVALID_RECIPIENT: 'Invalid SMS recipient phone number',
    RATE_LIMITED: 'SMS rate limit exceeded. Please try again later.',
    PROVIDER_ERROR: 'SMS provider error. Please try again.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // BUNDLES & CATALOG
  // ─────────────────────────────────────────────────────────────────────────
  CATALOG: {
    BUNDLE_NOT_FOUND: 'Data bundle not found',
    BUNDLE_CREATED: 'Bundle created successfully',
    BUNDLE_UPDATED: 'Bundle updated successfully',
    BUNDLE_DELETED: 'Bundle deleted successfully',
    NO_BUNDLES_AVAILABLE: 'No data bundles available for selected network',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // SYSTEM & INTERNAL
  // ─────────────────────────────────────────────────────────────────────────
  SYSTEM: {
    INTERNAL_ERROR: 'An unexpected error occurred. Please try again later.',
    DATABASE_ERROR: 'Database operation failed. Please try again.',
    EXTERNAL_SERVICE_ERROR:
      'External service is unavailable. Please try again later.',
    MAINTENANCE_MODE:
      'System is currently under maintenance. Please try again later.',
    INVALID_REQUEST: 'Invalid request. Please check your input.',
    BAD_GATEWAY: 'Bad gateway. Please try again later.',
    SERVICE_UNAVAILABLE:
      'Service temporarily unavailable. Please try again later.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // RATE LIMITING
  // ─────────────────────────────────────────────────────────────────────────
  RATE_LIMIT: {
    EXCEEDED: 'Too many requests. Please try again later.',
    AUTH_ENDPOINT:
      'Too many login/registration attempts. Please wait before trying again.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // PAGINATION & FILTERING
  // ─────────────────────────────────────────────────────────────────────────
  PAGINATION: {
    INVALID_PAGE: 'Invalid page number. Must be greater than 0.',
    INVALID_LIMIT: 'Invalid limit. Must be between 1 and 100.',
    INVALID_SORT: 'Invalid sort parameter',
    INVALID_ORDER: 'Invalid sort order. Must be asc or desc.',
  },

  // ─────────────────────────────────────────────────────────────────────────
  // SETTINGS & CONFIGURATION
  // ─────────────────────────────────────────────────────────────────────────
  SETTINGS: {
    NOT_FOUND: 'System settings not found',
    UPDATED: 'System settings updated successfully',
    INVALID_VALUE: 'Invalid configuration value',
  },
};

/**
 * HTTP Status Codes with their meanings
 * Reference: https://developer.mozilla.org/en-US/docs/Web/HTTP/Status
 */
export const HTTP_STATUS = {
  // 2xx Success
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,

  // 3xx Redirection
  MOVED_PERMANENTLY: 301,
  FOUND: 302,
  NOT_MODIFIED: 304,

  // 4xx Client Error
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,

  // 5xx Server Error
  INTERNAL_SERVER_ERROR: 500,
  NOT_IMPLEMENTED: 501,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
};

/**
 * Error codes for machine-readable error identification
 * Used in API error responses for clients to programmatically handle errors
 */
export const ERROR_CODE = {
  // Authentication
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  MFA_REQUIRED: 'MFA_REQUIRED',
  OTP_INVALID: 'OTP_INVALID',
  OTP_EXPIRED: 'OTP_EXPIRED',

  // Validation
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  DUPLICATE_RECORD: 'DUPLICATE_RECORD',
  INVALID_ENUM: 'INVALID_ENUM',

  // Resources
  NOT_FOUND: 'NOT_FOUND',
  RESOURCE_EXISTS: 'RESOURCE_EXISTS',
  INVALID_STATE: 'INVALID_STATE',

  // Business Logic
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  DUPLICATE_TRANSACTION: 'DUPLICATE_TRANSACTION',
  INVALID_TRANSACTION: 'INVALID_TRANSACTION',

  // Rate Limiting
  RATE_LIMITED: 'RATE_LIMITED',

  // System
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  DATABASE_ERROR: 'DATABASE_ERROR',
  EXTERNAL_SERVICE_ERROR: 'EXTERNAL_SERVICE_ERROR',
  MAINTENANCE_MODE: 'MAINTENANCE_MODE',
};
