# Telecom Fintech API - Comprehensive Testing Guide

**Version**: 1.0  
**Date**: April 13, 2026  
**Base URL**: `http://localhost:3000/api/v1`

---

## Table of Contents

1. [Setup & Prerequisites](#setup--prerequisites)
2. [Authentication Flow](#authentication-flow)
3. [User Profile Management](#user-profile-management)
4. [Catalog & Bundles](#catalog--bundles)
5. [Orders](#orders)
6. [Payments](#payments)
7. [Wallet](#wallet)
8. [Admin Operations](#admin-operations)
9. [Negative Scenarios & Error Handling](#negative-scenarios--error-handling)
10. [End-to-End Workflows](#end-to-end-workflows)

---

## Setup & Prerequisites

### Environment Setup
- Ensure the API server is running on `localhost:3000`
- Have Postman or cURL installed
- Use the provided `Telecom_Fintech_Complete.postman_collection.json` for automated testing
- Set up the following environment variables in Postman:
  - `base_url`: `http://localhost:3000/api/v1`
  - `access_token`: (populated after login)
  - `refresh_token`: (populated after login)
  - `test_user_email`: `test@example.com`
  - `test_user_password`: `SecurePass@123`
  - `test_phone_number`: `+233591234567`

### Test Data
- **Admin Email**: `admin@telecomfintech.gh`
- **Admin Password**: `Admin@123456`

---

## Authentication Flow

### Phase 1: User Registration

#### Step 1: Register New User
**Endpoint**: `POST /auth/register`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "testuser@example.com",
  "password": "SecurePass@123",
  "name": "Test User",
  "phone_number": "+233591234567"
}
```

**Expected Response** (201):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "User registered successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "name": "Test User",
    "access_token": "jwt_token",
    "refresh_token": "refresh_jwt",
    "mfaRequired": false
  }
}
```

**Save for Later**: Store `access_token` and `refresh_token`

**Validation Checks**:
- ✓ Status code is 201
- ✓ User ID is returned
- ✓ Email verification OTP is enqueued (check logs)
- ✓ User role defaults to 'user'
- ✓ Account created with `is_active: true`

**Edge Cases to Test**:
- Duplicate email registration → 409 Conflict expected
- Invalid email format → 400 Bad Request
- Weak password → 400 Bad Request
- Missing required fields → 400 Bad Request

---

### Phase 2: Email Verification (Account Setup)

#### Step 2: Send Verification OTP
**Endpoint**: `POST /auth/verification/send-otp`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "testuser@example.com"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "OTP sent successfully to your email",
  "data": {
    "expiresIn": 900
  }
}
```

**Validation Checks**:
- ✓ OTP generated and stored in Redis
- ✓ Email job enqueued to Bull queue
- ✓ Expiration time is 15 minutes (900 seconds)
- ✓ Template renders correctly with APP_NAME, SUPPORT_EMAIL, EXPIRY_MINUTES
- ✓ OTP is 6 digits

#### Step 3: Verify Account OTP
**Endpoint**: `POST /auth/verification/verify-otp`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "testuser@example.com",
  "otp": "123456",
  "verificationChannel": "email"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Account verified successfully",
  "data": {
    "verified": true
  }
}
```

**Note**: In development, check application logs for the generated OTP code.

**Validation Checks**:
- ✓ OTP expires after 15 minutes
- ✓ Max 3 failed attempts allowed
- ✓ After 3 failed attempts, error message indicates lockout
- ✓ User's `email_verified` flag is set to true

---

### Phase 3: Login & MFA

#### Step 4: Login User
**Endpoint**: `POST /auth/login`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "testuser@example.com",
  "password": "SecurePass@123",
  "preferredOtpChannel": "email"
}
```

**Expected Response** (200 or 200 with MFA Challenge):

**Success (MFA not enabled)**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Login successful",
  "data": {
    "access_token": "jwt_token",
    "refresh_token": "refresh_jwt",
    "user": {
      "id": "uuid",
      "email": "testuser@example.com",
      "role": "user"
    }
  }
}
```

**MFA Challenge (if enabled)**:
```json
{
  "success": true,
  "statusCode": 200,
  "message": "MFA required",
  "data": {
    "mfaSessionId": "session-uuid",
    "expiresIn": 900,
    "otpSentTo": "te****@example.com"
  }
}
```

**Save for Later**: 
- Store `access_token` and `refresh_token`
- Store `mfaSessionId` if MFA challenge is returned

**Validation Checks**:
- ✓ Status code is 200
- ✓ Tokens are JWT format
- ✓ Invalid credentials return 401 Unauthorized
- ✓ Unverified email accounts cannot login
- ✓ MFA OTP is sent if MFA is enabled for user

---

#### Step 5: Verify MFA (if applicable)
**Endpoint**: `POST /auth/verify-mfa`  
**Authentication**: Public  
**Request Body**:
```json
{
  "mfaSessionId": "session-uuid",
  "otp": "123456"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "MFA verified successfully",
  "data": {
    "access_token": "jwt_token",
    "refresh_token": "refresh_jwt",
    "user": {
      "id": "uuid",
      "email": "testuser@example.com"
    }
  }
}
```

**Validation Checks**:
- ✓ Status code is 200
- ✓ New tokens issued after MFA verification
- ✓ MFA session expires after 15 minutes
- ✓ Invalid OTP returns 401 Unauthorized
- ✓ Max 3 failed attempts allowed

---

#### Step 6: Resend MFA OTP
**Endpoint**: `POST /auth/mfa/resend-otp`  
**Authentication**: Public  
**Request Body**:
```json
{
  "mfaSessionId": "session-uuid"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "MFA OTP resent successfully",
  "data": {
    "expiresIn": 900
  }
}
```

---

### Phase 4: Token Management

#### Step 7: Refresh Tokens
**Endpoint**: `POST /auth/refresh`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{refresh_token}}`  
**Request Body**: `{}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Tokens refreshed successfully",
  "data": {
    "access_token": "new_jwt_token",
    "refresh_token": "new_refresh_jwt"
  }
}
```

**Validation Checks**:
- ✓ New access and refresh tokens issued
- ✓ Expired tokens return 401 Unauthorized
- ✓ Invalid tokens return 401 Unauthorized
- ✓ Tokens are renewed successfully

---

#### Step 8: Logout
**Endpoint**: `POST /auth/logout`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**: `{}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Logout successful"
}
```

**Validation Checks**:
- ✓ Session is invalidated
- ✓ Subsequent requests with old token return 401 Unauthorized
- ✓ Refresh token is blacklisted

---

### Phase 5: Password Management

#### Step 9: Forgot Password
**Endpoint**: `POST /auth/forgot-password`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "testuser@example.com"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Password reset code sent to your email"
}
```

**Validation Checks**:
- ✓ Reset code is 6 alphanumeric characters
- ✓ Email is sent with reset link
- ✓ Reset code expires in 30 minutes
- ✓ Non-existent email returns 200 (prevent email enumeration)

---

#### Step 10: Reset Password
**Endpoint**: `POST /auth/reset-password`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "testuser@example.com",
  "resetCode": "ABC123",
  "newPassword": "NewSecurePass@456"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Password reset successful"
}
```

**Validation Checks**:
- ✓ Old password is invalidated
- ✓ User can login with new password
- ✓ Invalid reset code returns 400
- ✓ Expired reset code returns 400
- ✓ Password confirmation email is sent

---

## User Profile Management

### Phase 6: Profile Operations

#### Step 11: Get User Profile
**Endpoint**: `GET /users/profile`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Profile retrieved successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "name": "Test User",
    "phone_number": "+233591234567",
    "role": "user",
    "is_active": true,
    "email_verified": true,
    "created_at": "2026-04-13T02:00:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only authenticated users can access
- ✓ User sees their own profile data
- ✓ Returns 401 if token is invalid
- ✓ Returns 401 if token is expired

---

#### Step 12: Update User Profile
**Endpoint**: `PATCH /users/profile`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**:
```json
{
  "name": "Updated Name",
  "phone_number": "+233591234567"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Profile updated successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "name": "Updated Name",
    "phone_number": "+233591234567",
    "updated_at": "2026-04-13T02:15:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only authenticated users can update their profile
- ✓ Email cannot be changed via this endpoint
- ✓ Invalid phone format returns 400
- ✓ Audit log entry is created

---

#### Step 13: Delete Profile (Soft Delete)
**Endpoint**: `DELETE /users/profile`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Profile deleted successfully"
}
```

**Validation Checks**:
- ✓ Account is marked as deleted (soft delete)
- ✓ User cannot login with deleted account
- ✓ Account data is preserved in database
- ✓ Audit log records the deletion

---

## Catalog & Bundles

### Phase 7: Browse Bundles

#### Step 14: List Bundles (Paginated)
**Endpoint**: `GET /bundles?page=1&limit=20&sort=createdAt&order=desc`  
**Authentication**: Not Required  
**Query Parameters**:
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20, max: 100)
- `sort`: Sort field (createdAt, name, price)
- `order`: Sort order (asc, desc)

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundles retrieved successfully",
  "data": {
    "bundles": [
      {
        "id": "uuid",
        "name": "MTN 1GB Data",
        "network": "MTN",
        "type": "data",
        "data_volume": "1GB",
        "validity_period": "30 days",
        "description": "1GB data valid for 30 days",
        "price": "GHS 10.00",
        "is_active": true,
        "created_at": "2026-04-13T00:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "pages": 3
    }
  }
}
```

**Validation Checks**:
- ✓ Returns only active bundles
- ✓ Pagination works correctly
- ✓ Sorting works in both ascending/descending order
- ✓ Invalid page number returns empty results
- ✓ Limit is capped at 100

---

#### Step 15: List Bundles (Filtered)
**Endpoint**: `GET /bundles?network=MTN&type=data&page=1&limit=10`  
**Authentication**: Not Required  
**Query Parameters**:
- `network`: Filter by network (MTN, VODAFONE, AIRTEL)
- `type`: Filter by type (data, voice, sms)
- `page`: Page number
- `limit`: Items per page

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundles retrieved successfully",
  "data": {
    "bundles": [
      {
        "id": "uuid",
        "name": "MTN 1GB Data",
        "network": "MTN",
        "type": "data",
        "data_volume": "1GB",
        "validity_period": "30 days",
        "price": "GHS 10.00",
        "is_active": true
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 15,
      "pages": 2
    }
  }
}
```

**Validation Checks**:
- ✓ Filters return only matching bundles
- ✓ Multiple filters can be combined
- ✓ Invalid network/type returns empty results
- ✓ Case-insensitive filtering

---

#### Step 16: Get Bundle By ID
**Endpoint**: `GET /bundles/{{bundle_id}}`  
**Authentication**: Not Required

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundle retrieved successfully",
  "data": {
    "id": "uuid",
    "name": "MTN 1GB Data",
    "network": "MTN",
    "type": "data",
    "data_volume": "1GB",
    "validity_period": "30 days",
    "description": "1GB data valid for 30 days",
    "price": "GHS 10.00",
    "is_active": true,
    "created_at": "2026-04-13T00:00:00Z"
  }
}
```

**Validation Checks**:
- ✓ Valid bundle ID returns bundle details
- ✓ Invalid UUID returns 404 Not Found
- ✓ Deleted bundles are not visible to users
- ✓ Price is formatted correctly

---

## Orders

### Phase 8: Order Management

#### Step 17: Create Order
**Endpoint**: `POST /orders`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**:
```json
{
  "bundle_id": "uuid",
  "phone_number": "+233591234567",
  "quantity": 1,
  "network": "MTN"
}
```

**Expected Response** (201):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Order created successfully",
  "data": {
    "id": "uuid",
    "reference_code": "ORD20260413000001",
    "user_id": "uuid",
    "bundle_id": "uuid",
    "status": "pending_payment",
    "network": "MTN",
    "amount": "GHS 10.00",
    "quantity": 1,
    "created_at": "2026-04-13T02:30:00Z"
  }
}
```

**Save for Later**: Store `order_id` and `reference_code`

**Validation Checks**:
- ✓ Order is created with `pending_payment` status
- ✓ Reference code is unique
- ✓ Order total matches bundle price × quantity
- ✓ Invalid phone format returns 400
- ✓ Non-existent bundle returns 404
- ✓ Audit log records order creation

---

#### Step 18: Get Order By ID
**Endpoint**: `GET /orders/{{order_id}}`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order retrieved successfully",
  "data": {
    "id": "uuid",
    "reference_code": "ORD20260413000001",
    "user_id": "uuid",
    "bundle_id": "uuid",
    "status": "pending_payment",
    "network": "MTN",
    "amount": "GHS 10.00",
    "quantity": 1,
    "phone_number": "+233591234567",
    "created_at": "2026-04-13T02:30:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only order owner can retrieve their order
- ✓ Admin can retrieve any order
- ✓ Attempting to access other user's order returns 403
- ✓ Non-existent order returns 404

---

#### Step 19: Get Order By Reference Code
**Endpoint**: `GET /orders/{{order_reference}}/status`  
**Authentication**: Not Required

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order status retrieved successfully",
  "data": {
    "reference_code": "ORD20260413000001",
    "status": "pending_payment",
    "status_message": "Awaiting payment confirmation"
  }
}
```

**Validation Checks**:
- ✓ Public endpoint (no authentication required)
- ✓ Returns only status information
- ✓ Invalid reference code returns 404

---

#### Step 20: Get Order History (Paginated)
**Endpoint**: `GET /orders/history?page=1&limit=20&sort=createdAt&order=desc`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order history retrieved successfully",
  "data": {
    "orders": [
      {
        "id": "uuid",
        "reference_code": "ORD20260413000001",
        "status": "pending_payment",
        "network": "MTN",
        "amount": "GHS 10.00",
        "created_at": "2026-04-13T02:30:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 5,
      "pages": 1
    }
  }
}
```

**Validation Checks**:
- ✓ Returns only current user's orders
- ✓ Sorted by creation date (newest first)
- ✓ Pagination works correctly
- ✓ Deleted orders are not shown

---

#### Step 21: Get Order History (Filtered)
**Endpoint**: `GET /orders/history?status=pending_payment&network=MTN&page=1&limit=10`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order history retrieved successfully",
  "data": {
    "orders": [
      {
        "id": "uuid",
        "reference_code": "ORD20260413000001",
        "status": "pending_payment",
        "network": "MTN",
        "amount": "GHS 10.00",
        "created_at": "2026-04-13T02:30:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 3,
      "pages": 1
    }
  }
}
```

**Validation Checks**:
- ✓ Filters work correctly (status, network)
- ✓ Multiple filters can be combined
- ✓ Invalid status returns empty results
- ✓ Case-insensitive filtering

---

#### Step 22: Update Order
**Endpoint**: `PATCH /orders/{{order_id}}`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**:
```json
{
  "phone_number": "+233599876543"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order updated successfully",
  "data": {
    "id": "uuid",
    "reference_code": "ORD20260413000001",
    "phone_number": "+233599876543",
    "status": "pending_payment",
    "updated_at": "2026-04-13T02:45:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only order owner can update
- ✓ Cannot update status directly through this endpoint
- ✓ Cannot update order after it's paid
- ✓ Invalid phone format returns 400

---

#### Step 23: Delete Order (Soft Delete)
**Endpoint**: `DELETE /orders/{{order_id}}`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order deleted successfully"
}
```

**Validation Checks**:
- ✓ Only order owner can delete
- ✓ Cannot delete paid orders
- ✓ Order is soft-deleted (data preserved)
- ✓ Order no longer appears in user's order history

---

## Payments

### Phase 9: Payment Processing

#### Step 24: Initialize Paystack Payment
**Endpoint**: `POST /payments/initialize`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**:
```json
{
  "order_id": "uuid",
  "email": "testuser@example.com",
  "amount": 1000,
  "currency": "GHS"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Payment initialized successfully",
  "data": {
    "authorization_url": "https://checkout.paystack.com/...",
    "access_code": "access_code_value",
    "reference": "paystack_reference_123"
  }
}
```

**Save for Later**: Store `reference` for webhook testing

**Validation Checks**:
- ✓ Order must exist and belong to user
- ✓ Amount matches order total
- ✓ Authorization URL is returned
- ✓ Reference code is unique
- ✓ Email is valid format

---

#### Step 25: Paystack Webhook (Charge Success)
**Endpoint**: `POST /payments/webhooks/paystack`  
**Authentication**: Required (Paystack Webhook Signature)  
**Headers**: 
- `x-paystack-signature`: HMAC SHA512 signature
- `Content-Type: application/json`

**Request Body**:
```json
{
  "event": "charge.success",
  "data": {
    "id": 123456,
    "reference": "paystack_reference_123",
    "amount": 1000,
    "currency": "GHS",
    "status": "success",
    "customer": {
      "email": "testuser@example.com"
    },
    "metadata": {
      "order_id": "uuid"
    }
  }
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Webhook processed successfully"
}
```

**Validation Checks**:
- ✓ Signature is verified
- ✓ Order status changes to `paid`
- ✓ Order status changes to `processing`
- ✓ Payment confirmation email is sent
- ✓ Failed payments update order status appropriately
- ✓ Audit log records payment event

---

## Wallet

### Phase 10: Wallet Operations

#### Step 26: Get Wallet Balance
**Endpoint**: `GET /wallet/balance`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Wallet balance retrieved successfully",
  "data": {
    "userId": "uuid",
    "balance": "GHS 100.50",
    "currency": "GHS",
    "lastUpdated": "2026-04-13T02:50:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only authenticated users can view their wallet
- ✓ Balance is in default currency (GHS)
- ✓ Balance is updated correctly after transactions
- ✓ Negative balance is not possible

---

#### Step 27: Initiate Wallet Deposit
**Endpoint**: `POST /wallet/deposit`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**:
```json
{
  "amount": 50.00,
  "payment_method": "paystack",
  "currency": "GHS"
}
```

**Expected Response** (201):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Deposit initiated successfully",
  "data": {
    "depositId": "uuid",
    "amount": "GHS 50.00",
    "status": "pending",
    "authorization_url": "https://checkout.paystack.com/...",
    "reference": "WDL20260413000001"
  }
}
```

**Validation Checks**:
- ✓ Deposit is created with `pending` status
- ✓ Amount must be positive
- ✓ Payment gateway URL is provided
- ✓ Audit log records deposit initiation
- ✓ Wallet balance updates after successful payment

---

## Admin Operations

### Phase 11: Admin Dashboard

#### Step 28: Get Dashboard Stats
**Endpoint**: `GET /admin/dashboard`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Dashboard stats retrieved successfully",
  "data": {
    "totalUsers": 563,
    "totalOrders": 1250,
    "totalRevenue": "GHS 45,230.50",
    "pendingOrders": 87,
    "todayRevenue": "GHS 2,100.00",
    "todayNewUsers": 15
  }
}
```

**Validation Checks**:
- ✓ Only admin users can access
- ✓ User without admin role gets 403 Forbidden
- ✓ Stats are calculated correctly
- ✓ Stats are updated in real-time

---

### Phase 12: Admin User Management

#### Step 29: List Users (Paginated)
**Endpoint**: `GET /admin/users?page=1&limit=20&sort=createdAt&order=desc`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Users retrieved successfully",
  "data": {
    "users": [
      {
        "id": "uuid",
        "email": "testuser@example.com",
        "name": "Test User",
        "role": "user",
        "status": "active",
        "created_at": "2026-04-13T00:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 563,
      "pages": 29
    }
  }
}
```

**Validation Checks**:
- ✓ Only admins can access
- ✓ Includes all users (active and inactive)
- ✓ Pagination works correctly
- ✓ Sorting works in both directions

---

#### Step 30: List Users (Filtered)
**Endpoint**: `GET /admin/users?status=active&role=user&page=1&limit=10`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Users retrieved successfully",
  "data": {
    "users": [
      {
        "id": "uuid",
        "email": "testuser@example.com",
        "name": "Test User",
        "role": "user",
        "status": "active",
        "created_at": "2026-04-13T00:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 500,
      "pages": 50
    }
  }
}
```

**Validation Checks**:
- ✓ Filters work correctly
- ✓ Status filter: active, inactive, deleted
- ✓ Role filter: user, admin
- ✓ Multiple filters can be combined

---

#### Step 31: Get User By ID (Admin)
**Endpoint**: `GET /admin/users/{{user_id}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "User retrieved successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "name": "Test User",
    "phone_number": "+233591234567",
    "role": "user",
    "status": "active",
    "email_verified": true,
    "created_at": "2026-04-13T00:00:00Z",
    "last_login": "2026-04-13T02:30:00Z"
  }
}
```

**Validation Checks**:
- ✓ Admin can view any user
- ✓ Non-existent user returns 404
- ✓ Includes full user details

---

#### Step 32: Update User Status
**Endpoint**: `PATCH /admin/users/{{user_id}}/status`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "status": "inactive"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "User status updated successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "status": "inactive",
    "updated_at": "2026-04-13T03:00:00Z"
  }
}
```

**Validation Checks**:
- ✓ Status can be set to active/inactive
- ✓ Audit log records status change
- ✓ Inactive users cannot login
- ✓ Invalid status returns 400

---

#### Step 33: Update User Role
**Endpoint**: `PATCH /admin/users/{{user_id}}/role`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "role": "admin"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "User role updated successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "role": "admin",
    "updated_at": "2026-04-13T03:05:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only admins can change roles
- ✓ Role can be set to user/admin
- ✓ Audit log records role change
- ✓ User permissions update immediately
- ✓ Invalid role returns 400

---

#### Step 34: Update User Details
**Endpoint**: `PATCH /admin/users/{{user_id}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "name": "Admin Updated Name",
  "phone_number": "+233599999999"
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "User updated successfully",
  "data": {
    "id": "uuid",
    "email": "testuser@example.com",
    "name": "Admin Updated Name",
    "phone_number": "+233599999999",
    "updated_at": "2026-04-13T03:10:00Z"
  }
}
```

**Validation Checks**:
- ✓ Admin can update user fields
- ✓ Email cannot be changed
- ✓ Audit log records updates
- ✓ Invalid phone format returns 400

---

#### Step 35: Delete User (Soft Delete)
**Endpoint**: `DELETE /admin/users/{{user_id}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "User deleted successfully"
}
```

**Validation Checks**:
- ✓ Only admins can delete users
- ✓ User data is preserved (soft delete)
- ✓ Deleted user cannot login
- ✓ Audit log records deletion

---

### Phase 13: Admin Bundle Management

#### Step 36: Create Bundle
**Endpoint**: `POST /admin/bundles`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "name": "Vodafone 2GB Data",
  "network": "VODAFONE",
  "type": "data",
  "data_volume": "2GB",
  "validity_period": "30 days",
  "description": "2GB data valid for 30 days",
  "price": 15.00,
  "is_active": true
}
```

**Expected Response** (201):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Bundle created successfully",
  "data": {
    "id": "uuid",
    "name": "Vodafone 2GB Data",
    "network": "VODAFONE",
    "type": "data",
    "data_volume": "2GB",
    "validity_period": "30 days",
    "price": "GHS 15.00",
    "is_active": true,
    "created_at": "2026-04-13T03:15:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only admins can create bundles
- ✓ Price must be positive
- ✓ Required fields are validated
- ✓ Audit log records bundle creation
- ✓ Bundle is immediately available

---

#### Step 37: List Bundles (Admin, Paginated)
**Endpoint**: `GET /admin/bundles?page=1&limit=20&sort=createdAt&order=desc`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundles retrieved successfully",
  "data": {
    "bundles": [
      {
        "id": "uuid",
        "name": "MTN 1GB Data",
        "network": "MTN",
        "type": "data",
        "data_volume": "1GB",
        "validity_period": "30 days",
        "price": "GHS 10.00",
        "is_active": true,
        "created_at": "2026-04-13T00:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "pages": 3
    }
  }
}
```

**Validation Checks**:
- ✓ Admin can see all bundles including deleted
- ✓ Pagination works correctly
- ✓ Sorting works in both directions

---

#### Step 38: List Bundles (Admin, Filtered)
**Endpoint**: `GET /admin/bundles?network=MTN&bundleType=data&isActive=true&includeDeleted=true&page=1&limit=10`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundles retrieved successfully",
  "data": {
    "bundles": [
      {
        "id": "uuid",
        "name": "MTN 1GB Data",
        "network": "MTN",
        "type": "data",
        "data_volume": "1GB",
        "price": "GHS 10.00",
        "is_active": true
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 15,
      "pages": 2
    }
  }
}
```

**Validation Checks**:
- ✓ Network filter works
- ✓ Type filter works
- ✓ Active status filter works
- ✓ Can include deleted bundles when requested

---

#### Step 39: Update Bundle
**Endpoint**: `PATCH /admin/bundles/{{bundle_id}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "name": "MTN 1.5GB Data",
  "data_volume": "1.5GB",
  "price": 12.00,
  "is_active": true
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundle updated successfully",
  "data": {
    "id": "uuid",
    "name": "MTN 1.5GB Data",
    "data_volume": "1.5GB",
    "price": "GHS 12.00",
    "updated_at": "2026-04-13T03:20:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only admins can update
- ✓ Price must be positive
- ✓ Audit log records update
- ✓ Changes take effect immediately

---

#### Step 40: Delete Bundle (Soft Delete)
**Endpoint**: `DELETE /admin/bundles/{{bundle_id}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundle deleted successfully"
}
```

**Validation Checks**:
- ✓ Only admins can delete
- ✓ Bundle data is preserved (soft delete)
- ✓ Deleted bundles don't show to regular users
- ✓ Audit log records deletion

---

#### Step 41: Restore Bundle
**Endpoint**: `PATCH /admin/bundles/{{bundle_id}}/restore`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Bundle restored successfully",
  "data": {
    "id": "uuid",
    "name": "MTN 1GB Data",
    "is_active": true,
    "restored_at": "2026-04-13T03:25:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only admins can restore
- ✓ Bundle is visible again to users
- ✓ Historical data is preserved
- ✓ Audit log records restoration

---

### Phase 14: Admin Order Management

#### Step 42: List Orders (Admin, Paginated)
**Endpoint**: `GET /admin/orders?page=1&limit=20&sort=createdAt&order=desc`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Orders retrieved successfully",
  "data": {
    "orders": [
      {
        "id": "uuid",
        "reference_code": "ORD20260413000001",
        "user_id": "uuid",
        "status": "pending_payment",
        "network": "MTN",
        "amount": "GHS 10.00",
        "created_at": "2026-04-13T02:30:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1250,
      "pages": 63
    }
  }
}
```

**Validation Checks**:
- ✓ Only admins can view all orders
- ✓ Pagination works correctly
- ✓ Includes all orders from all users

---

#### Step 43: List Orders (Admin, Filtered)
**Endpoint**: `GET /admin/orders?status=pending_payment&network=MTN&page=1&limit=10`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Orders retrieved successfully",
  "data": {
    "orders": [
      {
        "id": "uuid",
        "reference_code": "ORD20260413000001",
        "user_id": "uuid",
        "status": "pending_payment",
        "network": "MTN",
        "amount": "GHS 10.00"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 87,
      "pages": 9
    }
  }
}
```

**Validation Checks**:
- ✓ Status filter works
- ✓ Network filter works
- ✓ Can combine multiple filters

---

#### Step 44: Refund Order
**Endpoint**: `POST /admin/orders/{{order_id}}/refund`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "reason": "Customer requested cancellation",
  "refund_amount": 10.00
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Order refund processed successfully",
  "data": {
    "id": "uuid",
    "reference_code": "ORD20260413000001",
    "status": "refunded",
    "refund_amount": "GHS 10.00",
    "refund_date": "2026-04-13T03:30:00Z"
  }
}
```

**Validation Checks**:
- ✓ Only admins can refund
- ✓ Refund amount must equal order amount or be partial
- ✓ Order status changes to `refunded`
- ✓ Refund confirmation email is sent
- ✓ Audit log records refund with reason

---

### Phase 15: Admin Analytics

#### Step 45: Analytics - Daily
**Endpoint**: `GET /admin/analytics/daily`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Daily analytics retrieved successfully",
  "data": {
    "date": "2026-04-13",
    "totalOrders": 25,
    "totalRevenue": "GHS 250.00",
    "newUsers": 5,
    "completedOrders": 20,
    "failedOrders": 2,
    "pendingOrders": 3
  }
}
```

**Validation Checks**:
- ✓ Returns data for today
- ✓ All metrics are accurate
- ✓ Totals add up correctly

---

#### Step 46: Analytics - Weekly
**Endpoint**: `GET /admin/analytics/weekly`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Weekly analytics retrieved successfully",
  "data": {
    "week": "2026-04-07 to 2026-04-13",
    "totalOrders": 175,
    "totalRevenue": "GHS 1,750.00",
    "newUsers": 35,
    "averageDailyOrders": 25,
    "averageDailyRevenue": "GHS 250.00"
  }
}
```

**Validation Checks**:
- ✓ Aggregates data for 7 days
- ✓ Calculated averages are correct
- ✓ Week range is accurate

---

#### Step 47: Analytics - Monthly
**Endpoint**: `GET /admin/analytics/monthly`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Monthly analytics retrieved successfully",
  "data": {
    "month": "April 2026",
    "totalOrders": 750,
    "totalRevenue": "GHS 7,500.00",
    "newUsers": 150,
    "averageDailyOrders": 24,
    "averageDailyRevenue": "GHS 241.94"
  }
}
```

**Validation Checks**:
- ✓ Aggregates data for full month
- ✓ Calculated metrics are accurate
- ✓ Month period is correct

---

#### Step 48: Analytics - Revenue
**Endpoint**: `GET /admin/analytics/revenue?network=MTN`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Revenue analytics retrieved successfully",
  "data": {
    "network": "MTN",
    "totalRevenue": "GHS 3,250.00",
    "orderCount": 325,
    "averageOrderValue": "GHS 10.00",
    "topBundles": [
      {
        "name": "1GB Data",
        "sales": 150,
        "revenue": "GHS 1,500.00"
      }
    ]
  }
}
```

**Validation Checks**:
- ✓ Network filter works
- ✓ Metrics are calculated correctly
- ✓ Top bundles are ranked by sales

---

#### Step 49: Analytics - Performance
**Endpoint**: `GET /admin/analytics/performance`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Performance metrics retrieved successfully",
  "data": {
    "successRate": 98.5,
    "averageProcessingTime": "2.3s",
    "failureRate": 1.5,
    "topPerformingBundles": ["MTN 1GB Data", "Vodafone 500MB"],
    "lowPerformingBundles": ["AIRTEL 2GB Data"],
    "systemUptime": 99.9
  }
}
```

**Validation Checks**:
- ✓ Success rate is calculated correctly
- ✓ Performance metrics are accurate
- ✓ Top/low performers identified correctly

---

### Phase 16: Admin Audit & Settings

#### Step 50: Get Audit Logs
**Endpoint**: `GET /admin/audit-logs?page=1&limit=20`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Audit logs retrieved successfully",
  "data": {
    "logs": [
      {
        "id": "uuid",
        "action": "user_created",
        "actor_id": "admin-uuid",
        "actor_type": "admin",
        "resource_type": "user",
        "resource_id": "user-uuid",
        "metadata": {
          "email": "testuser@example.com"
        },
        "timestamp": "2026-04-13T02:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 5432,
      "pages": 272
    }
  }
}
```

**Validation Checks**:
- ✓ Audit logs are recorded for all actions
- ✓ Admin can view all audit logs
- ✓ Pagination works correctly
- ✓ Metadata captures relevant details

---

#### Step 51: List System Settings
**Endpoint**: `GET /admin/settings`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "System settings retrieved successfully",
  "data": {
    "settings": [
      {
        "key": "otp.max_attempts",
        "value": "5",
        "description": "Maximum OTP attempts before lockout",
        "is_public": false
      },
      {
        "key": "platform.support_email",
        "value": "support@example.com",
        "description": "Public support email",
        "is_public": true
      }
    ]
  }
}
```

**Validation Checks**:
- ✓ All settings are retrieved
- ✓ Private settings are marked correctly
- ✓ Values are accurate

---

#### Step 52: Get System Setting By Key
**Endpoint**: `GET /admin/settings/{{setting_key}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Setting retrieved successfully",
  "data": {
    "key": "otp.max_attempts",
    "value": "5",
    "description": "Maximum OTP attempts before lockout",
    "is_public": false
  }
}
```

**Validation Checks**:
- ✓ Correct setting is returned
- ✓ Invalid key returns 404

---

#### Step 53: Upsert System Setting
**Endpoint**: `PUT /admin/settings/{{setting_key}}`  
**Authentication**: Required (Bearer token with Admin role)  
**Headers**: `Authorization: Bearer {{admin_access_token}}`  
**Request Body**:
```json
{
  "value": "10",
  "description": "Increased from 5 to 10",
  "is_public": false
}
```

**Expected Response** (200):
```json
{
  "success": true,
  "statusCode": 200,
  "message": "Setting updated successfully",
  "data": {
    "key": "otp.max_attempts",
    "value": "10",
    "description": "Increased from 5 to 10",
    "updated_at": "2026-04-13T03:35:00Z"
  }
}
```

**Validation Checks**:
- ✓ New setting is created if not exists
- ✓ Existing setting is updated
- ✓ Audit log records the change
- ✓ System uses new value immediately

---

## Negative Scenarios & Error Handling

### Phase 17: Error Cases

#### Step 54: Missing Bundle (404)
**Endpoint**: `GET /bundles/00000000-0000-0000-0000-000000000000`  
**Authentication**: Not Required

**Expected Response** (404):
```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Bundle not found"
  },
  "meta": {
    "timestamp": "2026-04-13T03:40:00Z",
    "path": "/api/v1/bundles/00000000-0000-0000-0000-000000000000"
  }
}
```

**Validation Checks**:
- ✓ Returns 404 status code
- ✓ Error message is descriptive
- ✓ Correlation ID is included

---

#### Step 55: Unauthorized Access (401)
**Endpoint**: `GET /users/profile`  
**Authentication**: Not Provided

**Expected Response** (401):
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "No authorization token was found"
  },
  "meta": {
    "timestamp": "2026-04-13T03:45:00Z",
    "path": "/api/v1/users/profile"
  }
}
```

**Validation Checks**:
- ✓ Returns 401 status code
- ✓ Missing token triggers authorization error
- ✓ Expired token triggers authorization error
- ✓ Invalid token format triggers authorization error

---

#### Step 56: Forbidden Access (403)
**Endpoint**: `GET /admin/dashboard`  
**Authentication**: Required (Bearer token with User role)  
**Headers**: `Authorization: Bearer {{user_access_token}}`

**Expected Response** (403):
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Insufficient permissions to access this resource"
  },
  "meta": {
    "timestamp": "2026-04-13T03:50:00Z",
    "path": "/api/v1/admin/dashboard"
  }
}
```

**Validation Checks**:
- ✓ Returns 403 status code
- ✓ User without admin role cannot access admin endpoints
- ✓ Error message is descriptive

---

#### Step 57: Invalid Request Data (400)
**Endpoint**: `POST /orders`  
**Authentication**: Required (Bearer token)  
**Headers**: `Authorization: Bearer {{access_token}}`  
**Request Body**:
```json
{
  "bundle_id": "not-a-uuid",
  "phone_number": "invalid-phone",
  "quantity": -1
}
```

**Expected Response** (400):
```json
{
  "success": false,
  "error": {
    "code": "BAD_REQUEST",
    "message": "Validation failed",
    "details": [
      {
        "field": "bundle_id",
        "message": "bundle_id must be a valid UUID"
      },
      {
        "field": "phone_number",
        "message": "phone_number must be a valid phone number"
      },
      {
        "field": "quantity",
        "message": "quantity must be a positive integer"
      }
    ]
  },
  "meta": {
    "timestamp": "2026-04-13T03:55:00Z",
    "path": "/api/v1/orders"
  }
}
```

**Validation Checks**:
- ✓ Returns 400 status code
- ✓ All validation errors are listed
- ✓ Field names are clear
- ✓ Error messages are descriptive

---

#### Step 58: Duplicate Resource (409)
**Endpoint**: `POST /auth/register`  
**Authentication**: Public  
**Request Body**:
```json
{
  "email": "existing@example.com",
  "password": "SecurePass@123",
  "name": "Duplicate User",
  "phone_number": "+233591234567"
}
```

**Expected Response** (201 or 400):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "User registered successfully",
  "data": {
    "id": "uuid",
    "email": "existing@example.com"
  }
}
```

**Note**: Returns 201 (same as new user) to prevent email enumeration

**Validation Checks**:
- ✓ Duplicate email does not throw error
- ✓ Same response as new registration
- ✓ Prevents email enumeration attack

---

#### Step 59: Invalid Order Data (400)
**Endpoint**: `POST /orders`  
**Authentication**: Required  
**Request Body**:
```json
{
  "bundle_id": "valid-uuid",
  "phone_number": "+233591234567",
  "quantity": 1,
  "network": "INVALID_NETWORK"
}
```

**Expected Response** (400):
```json
{
  "success": false,
  "error": {
    "code": "BAD_REQUEST",
    "message": "Invalid network. Allowed: MTN, VODAFONE, AIRTEL",
    "details": {
      "field": "network",
      "allowed_values": ["MTN", "VODAFONE", "AIRTEL"]
    }
  }
}
```

**Validation Checks**:
- ✓ Invalid network returns error
- ✓ Error message lists allowed values
- ✓ Enum validation works correctly

---

## End-to-End Workflows

### Workflow 1: Complete User Registration & Verification

1. **Register** → `POST /auth/register`
2. **Receive** verification OTP in email (check logs)
3. **Verify Email** → `POST /auth/verification/verify-otp`
4. **Login** → `POST /auth/login`
5. **Verify MFA** (if enabled) → `POST /auth/verify-mfa`
6. **Get Profile** → `GET /users/profile`

**Expected Outcome**: User is fully registered, verified, and authenticated

---

### Workflow 2: Browse & Purchase Data Bundle

1. **List Bundles** → `GET /bundles?page=1&limit=20`
2. **Get Bundle Details** → `GET /bundles/{{bundle_id}}`
3. **Create Order** → `POST /orders` (authenticated)
4. **Initialize Payment** → `POST /payments/initialize` (authenticated)
5. **Complete Payment** in Paystack (external)
6. **Webhook Called** → `POST /payments/webhooks/paystack`
7. **Check Order Status** → `GET /orders/{{order_id}}`

**Expected Outcome**: Order is paid and marked as processing

---

### Workflow 3: Admin Bundle & User Management

**As Admin**:
1. **Login** → `POST /auth/login`
2. **View Dashboard** → `GET /admin/dashboard`
3. **Create Bundle** → `POST /admin/bundles`
4. **List Users** → `GET /admin/users?page=1&limit=20`
5. **Update User Role** → `PATCH /admin/users/{{user_id}}/role`
6. **View Audit Logs** → `GET /admin/audit-logs`

**Expected Outcome**: Admin successfully manages platform

---

### Workflow 4: Error Handling & Recovery

1. **Attempt Unauthorized Access** → Returns 401
2. **Provide Expired Token** → Returns 401
3. **Submit Invalid Data** → Returns 400 with details
4. **Access Forbidden Resource** → Returns 403
5. **Request Non-existent Resource** → Returns 404
6. **Retry with Correct Data** → Succeeds

**Expected Outcome**: Proper error handling at each step

---

## Testing Checklist

- [ ] All authentication endpoints work
- [ ] Email verification OTP is sent and rendered correctly
- [ ] MFA works when enabled
- [ ] Password reset flow works end-to-end
- [ ] User profile CRUD operations work
- [ ] Bundle browsing & filtering works
- [ ] Order creation & management works
- [ ] Payment initialization & webhook handling works
- [ ] Wallet balance & deposit works
- [ ] Admin dashboard & analytics work
- [ ] Admin user management works
- [ ] Admin bundle management works
- [ ] Audit logs record all actions
- [ ] All error scenarios return correct status codes
- [ ] Rate limiting is enforced
- [ ] Soft deletes work correctly
- [ ] Pagination works correctly
- [ ] Filtering works correctly
- [ ] Sorting works correctly
- [ ] Correlation IDs are included in all responses
- [ ] Timestamps are in ISO 8601 format
- [ ] Decimal values are formatted as strings (GHS format)

---

## Performance Baselines

- **Register endpoint**: <200ms
- **Login endpoint**: <200ms  
- **List bundles**: <300ms
- **Create order**: <500ms
- **Payment initialization**: <1000ms
- **Admin dashboare**: <500ms

---

## Rate Limiting

- **Auth endpoints**: 20 requests/minute
- **Order endpoints**: 50 requests/minute
- **General endpoints**: 500 requests/minute

---

## Notes

- All timestamps should be in ISO 8601 format (Z suffix)
- All monetary values are returned as strings (e.g., "GHS 10.00")
- UUIDs are used for all IDs
- Soft deletes preserve data in the database
- All actions are audited and logged
- Correlation IDs track requests end-to-end
- Email templates should render variables correctly (APP_NAME, SUPPORT_EMAIL, etc.)
