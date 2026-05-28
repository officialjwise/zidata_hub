import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  InternalServerErrorException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationQueueService } from '../../queue/services/notification-queue.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { Mfa2faInitiatedDto, VerifyMfaDto } from './dto/mfa.dto';
import { RedisService } from '../../redis/redis.service';
import { validateGhanaianPhone } from '../../common/utils/phone-validator';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { MESSAGES } from '../../common/messages';
import { Argon2Service } from '../../common/security/argon2.hash';
import { InputSanitizationService } from '../../common/security/input-sanitization.service';
import { StructuredLoggingService } from '../../common/logging/structured-logging.service';

const MFA_SESSION_TTL = 600; // 10 minutes to complete MFA

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private googleClient: OAuth2Client | null = null;

  constructor(
    private readonly usersService: UsersService,
    private readonly notificationsService: NotificationsService,
    private readonly notificationQueueService: NotificationQueueService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly argon2Service: Argon2Service,
    private readonly inputSanitizationService: InputSanitizationService,
    private readonly loggingService: StructuredLoggingService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto | null> {
    const normalizedPhone = validateGhanaianPhone(dto.phone_number);
    if (!normalizedPhone) {
      throw new BadRequestException(MESSAGES.VALIDATION.INVALID_PHONE);
    }

    // Always hash BEFORE the DB lookup — prevents timing side-channels that
    // reveal whether an email is registered (OWASP A07 enumeration prevention).
    const passwordHash = await this.argon2Service.hash(dto.password);

    let user: Awaited<ReturnType<typeof this.usersService.create>>;
    try {
      user = await this.usersService.create({
        email: dto.email,
        passwordHash,
        name: dto.name,
        phoneNumber: normalizedPhone,
        // MFA stays OFF by default for new users so they can complete first
        // login without an extra verification step. Users can opt in later.
        mfaEnabled: false,
        emailVerified: false,
      });
    } catch (e) {
      if (e instanceof ConflictException) {
        // Email already registered — do NOT reveal this to the caller.
        // Log for security monitoring, return null so the controller sends
        // the same 201 + generic message without tokens.
        this.loggingService.logSecurityEvent(
          'Registration attempt for existing email',
          'info',
          { email: dto.email },
        );
        return null;
      }
      throw e;
    }

    // Fire-and-forget: enqueue the welcome email so we never block /register
    // on SMTP latency. Failures are logged but do not roll back signup.
    this.enqueueWelcomeEmail(user.id).catch((error) => {
      this.logger.error(
        `Failed to enqueue welcome email for userId=${user.id}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    });

    this.logger.log(`User registered: userId=${user.id}`);
    this.loggingService.logAuthEvent('login', user.id, { email: dto.email });

    return this.buildAuthResponse(user);
  }

  /**
   * Login flow with optional 2FA.
   * If user has 2FA enabled, returns an MFA challenge; otherwise returns the
   * full auth tokens.
   */
  async login(dto: LoginDto): Promise<AuthResponseDto | Mfa2faInitiatedDto> {
    const user = await this.usersService.findByEmail(dto.email);

    if (!user) {
      // Constant-time comparison prevents email enumeration via timing.
      await this.argon2Service.verify(
        dto.password,
        '$argon2id$v=19$m=65540,t=3,p=4$invalidhashfortimingprotection',
      );
      this.loggingService.logSecurityEvent(
        'Login failed: user not found',
        'info',
        { email: dto.email },
      );
      throw new UnauthorizedException(MESSAGES.USER.INVALID_CREDENTIALS);
    }

    if (!user.isActive) {
      this.loggingService.logSecurityEvent(
        'Login attempt on disabled account',
        'warn',
        { userId: user.id },
      );
      throw new UnauthorizedException(MESSAGES.USER.ACCOUNT_DISABLED);
    }

    if (!user.passwordHash) {
      throw new UnauthorizedException(
        'Password login not enabled. Use Google sign in.',
      );
    }

    const passwordValid = await this.argon2Service.verify(
      dto.password,
      user.passwordHash,
    );
    if (!passwordValid) {
      this.loggingService.logSecurityEvent(
        'Login failed: invalid password',
        'info',
        { userId: user.id },
      );
      throw new UnauthorizedException(MESSAGES.USER.INVALID_CREDENTIALS);
    }

    if (!this.argon2Service.isValidArgon2Hash(user.passwordHash)) {
      throw new InternalServerErrorException(
        'Invalid password hash format - contact support',
      );
    }

    this.loggingService.logAuthEvent('login', user.id, { email: dto.email });

    if (user.mfaEnabled) {
      return this.initiateMfaChallenge(user);
    }

    this.logger.log(`User logged in (no 2FA): userId=${user.id}`);
    return this.buildAuthResponse(user);
  }

  /**
   * Initiate the 2FA challenge — email-only OTP.
   */
  private async initiateMfaChallenge(user: {
    id: string;
    email: string;
    emailVerified?: boolean;
  }): Promise<Mfa2faInitiatedDto> {
    const sessionId = crypto.randomUUID();
    const sessionKey = `mfa:session:${sessionId}`;
    const otpTtl =
      this.configService.get<number>('MFA_OTP_EXPIRY_SECONDS') ?? 300;

    if (!user.email) {
      throw new BadRequestException(
        'No email address on file for MFA delivery.',
      );
    }

    await this.redisService.set(
      sessionKey,
      JSON.stringify({
        userId: user.id,
        target: user.email,
        createdAt: new Date().toISOString(),
      }),
      MFA_SESSION_TTL,
    );

    try {
      const otp = this.generateNumericOtp();
      await this.redisService.set(`mfa:otp:${sessionId}`, otp, otpTtl);
      await this.notificationsService.sendOtpEmail(
        user.email,
        otp,
        Math.ceil(otpTtl / 60),
      );

      this.logger.log(
        `MFA challenge initiated: sessionId=${sessionId}, userId=${user.id}`,
      );

      return {
        sessionId,
        status: 'MFA_REQUIRED',
        channelTargetMasked: this.maskEmail(user.email),
        otpChannel: 'email',
        expiresIn: otpTtl,
        message: MESSAGES.AUTH.MFA_REQUIRED,
      };
    } catch (error) {
      await this.redisService.del(sessionKey);
      this.logger.error(
        `Failed to send OTP for MFA: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      throw error;
    }
  }

  /**
   * Verify 2FA with OTP and complete login.
   */
  async verifyMfa(dto: VerifyMfaDto): Promise<AuthResponseDto> {
    const sessionKey = `mfa:session:${dto.sessionId}`;
    const sessionData = await this.redisService.get(sessionKey);

    if (!sessionData) {
      throw new UnauthorizedException(MESSAGES.AUTH.SESSION_EXPIRED);
    }

    const parsedSession = JSON.parse(sessionData) as {
      userId: string;
      target?: string;
    };

    const userId = parsedSession.userId;
    const target = parsedSession.target;

    if (!target) {
      throw new UnauthorizedException(MESSAGES.AUTH.SESSION_EXPIRED);
    }

    const expectedOtp = await this.redisService.get(`mfa:otp:${dto.sessionId}`);
    if (!expectedOtp || !this.safeCompareOtp(expectedOtp, dto.otp)) {
      throw new BadRequestException(MESSAGES.AUTH.OTP_INVALID);
    }

    await this.redisService.del(sessionKey);
    await this.redisService.del(`mfa:otp:${dto.sessionId}`);

    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException(MESSAGES.USER.NOT_FOUND);
    }

    this.logger.log(`User logged in with 2FA: userId=${userId}`);

    return this.buildAuthResponse(user);
  }

  private buildAuthResponse(user: {
    id: string;
    email: string;
    name: string;
    role: string;
    isActive: boolean;
    emailVerified: boolean;
  }): AuthResponseDto {
    const jti = crypto.randomUUID();
    const accessExpiry = (this.configService.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
    ) ?? '1h') as JwtSignOptions['expiresIn'];
    const refreshExpiry = (this.configService.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
    ) ?? '7d') as JwtSignOptions['expiresIn'];

    const accessToken = this.jwtService.sign(
      { sub: user.id, role: user.role, jti },
      { expiresIn: accessExpiry },
    );

    const refreshToken = this.jwtService.sign(
      { sub: user.id, role: user.role, jti: crypto.randomUUID() },
      { expiresIn: refreshExpiry },
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.isActive ? 'active' : 'inactive',
        email_verified: user.emailVerified,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  async logout(jti: string, exp: number): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    const remainingTtl = exp - now;

    if (remainingTtl > 0) {
      await this.redisService.addToSet('jwt:blacklist', jti, remainingTtl);
    }

    this.logger.log('User logged out successfully');
  }

  async refreshToken(refreshToken: string): Promise<AuthResponseDto> {
    try {
      const payload = this.jwtService.verify<JwtPayload>(refreshToken);

      const user = await this.usersService.findById(payload.sub);
      if (!user || !user.isActive) {
        throw new UnauthorizedException(MESSAGES.AUTH.TOKEN_INVALID);
      }

      return this.buildAuthResponse(user);
    } catch {
      throw new UnauthorizedException(MESSAGES.AUTH.TOKEN_INVALID);
    }
  }

  /**
   * Request password reset. Generates a secure token, stores it in Redis with
   * a 1-hour expiry, and emails the reset link.
   */
  async requestPasswordReset(email: string): Promise<{
    message: string;
    expiresIn: number;
  }> {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      this.loggingService.logSecurityEvent(
        'Password reset requested for non-existent email',
        'info',
        { email },
      );
      return {
        message:
          'If an account exists with this email, password reset instructions have been sent.',
        expiresIn: 3600,
      };
    }

    const rateLimitKey = `password-reset:ratelimit:${email}`;
    const requestCountStr = await this.redisService.get(rateLimitKey);
    const requestCount = requestCountStr ? parseInt(requestCountStr, 10) : 0;

    if (requestCount >= 3) {
      this.logger.warn(`Password reset rate limit exceeded for: ${email}`);
      throw new BadRequestException(
        'Too many password reset requests. Please try again later.',
      );
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenKey = `password-reset:token:${resetToken}`;

    await this.redisService.set(
      resetTokenKey,
      JSON.stringify({
        userId: user.id,
        email: user.email,
        createdAt: new Date().toISOString(),
      }),
      3600,
    );

    await this.redisService.set(
      rateLimitKey,
      (requestCount + 1).toString(),
      3600,
    );

    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') ??
      'https://app.example.com';
    const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;

    try {
      await this.notificationsService.sendPasswordResetEmail(
        user.email,
        user.name,
        resetUrl,
        '1 hour',
      );
    } catch (error) {
      this.logger.error(
        `Failed to send password reset email: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      // Don't fail the request — token still works, just notification failed.
    }

    this.loggingService.logAuthEvent('password_reset', user.id, { email });

    return {
      message: 'Password reset email has been sent. Valid for 1 hour.',
      expiresIn: 3600,
    };
  }

  async validateResetPasswordToken(token: string): Promise<{
    message: string;
    valid: boolean;
  }> {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      throw new BadRequestException(
        'Invalid reset token format. Please request a new password reset.',
      );
    }

    const resetTokenKey = `password-reset:token:${token}`;
    const tokenData = await this.redisService.get(resetTokenKey);

    if (!tokenData) {
      throw new BadRequestException(
        'Invalid or expired reset token. Please request a new password reset.',
      );
    }

    let payload: { userId: string; email: string };
    try {
      payload = JSON.parse(tokenData);
    } catch {
      throw new BadRequestException('Invalid reset token format.');
    }

    const user = await this.usersService.findById(payload.userId);
    if (!user) {
      throw new BadRequestException(
        'User not found. Please request a new password reset.',
      );
    }

    return {
      message: 'Reset token is valid. You can now set a new password.',
      valid: true,
    };
  }

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ message: string; nextStep: string }> {
    const resetTokenKey = `password-reset:token:${token}`;
    const tokenData = await this.redisService.get(resetTokenKey);

    if (!tokenData) {
      throw new BadRequestException(
        'Invalid or expired reset token. Please request a new password reset.',
      );
    }

    let payload: { userId: string; email: string };
    try {
      payload = JSON.parse(tokenData);
    } catch {
      throw new BadRequestException('Invalid reset token format.');
    }

    const user = await this.usersService.findById(payload.userId);
    if (!user) {
      throw new BadRequestException(
        'User not found. Please request a new password reset.',
      );
    }

    const passwordHash = await this.argon2Service.hash(newPassword);
    await this.usersService.updatePassword(user.id, passwordHash);
    await this.redisService.del(resetTokenKey);
    await this.redisService.del(`mfa:session:*`);

    this.logger.log(`Password reset completed: userId=${user.id}`);
    this.loggingService.logAuthEvent('password_reset', user.id, {
      email: user.email,
    });

    return {
      message:
        'Your password has been successfully reset. You can now log in with your new password.',
      nextStep: 'Please log in with your new credentials.',
    };
  }

  /**
   * Resend the MFA OTP for an active challenge session. Rate-limited to 3
   * resends per 30 minutes per session.
   */
  async resendOtp(mfaSessionId: string): Promise<{
    channelTargetMasked: string;
    channel: 'email';
    expiresIn: number;
    message: string;
    attemptsRemaining: number;
  }> {
    const sessionKey = `mfa:session:${mfaSessionId}`;
    const sessionData = await this.redisService.get(sessionKey);

    if (!sessionData) {
      throw new UnauthorizedException(MESSAGES.AUTH.SESSION_EXPIRED);
    }

    let session: { userId: string; target: string };
    try {
      session = JSON.parse(sessionData);
    } catch {
      throw new UnauthorizedException(MESSAGES.AUTH.SESSION_EXPIRED);
    }

    const user = await this.usersService.findByIdWithPassword(session.userId);
    if (!user) {
      throw new UnauthorizedException(MESSAGES.USER.NOT_FOUND);
    }

    const target = session.target ?? user.email;
    if (!target) {
      throw new BadRequestException(
        'No email address available for OTP resend.',
      );
    }

    const resendLimitKey = `otp:resend:${mfaSessionId}`;
    const resendCountStr = await this.redisService.get(resendLimitKey);
    const resendCount = resendCountStr ? parseInt(resendCountStr, 10) : 0;

    if (resendCount >= 3) {
      throw new BadRequestException(
        'Too many OTP resend requests. Please request a new login.',
      );
    }

    const otpTtl =
      this.configService.get<number>('MFA_OTP_EXPIRY_SECONDS') ?? 300;
    try {
      const otp = this.generateNumericOtp();
      await this.redisService.set(`mfa:otp:${mfaSessionId}`, otp, otpTtl);
      await this.notificationsService.sendOtpEmail(
        target,
        otp,
        Math.ceil(otpTtl / 60),
      );

      await this.redisService.set(
        resendLimitKey,
        (resendCount + 1).toString(),
        1800,
      );

      this.logger.log(
        `OTP resent: sessionId=${mfaSessionId}, userId=${session.userId}`,
      );

      return {
        channelTargetMasked: this.maskEmail(target),
        channel: 'email',
        expiresIn: otpTtl,
        message: 'New OTP has been sent to your registered email.',
        attemptsRemaining: 3 - (resendCount + 1),
      };
    } catch (error) {
      this.logger.error(
        `Failed to resend OTP: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      throw error;
    }
  }

  async googleSignup(idToken: string): Promise<AuthResponseDto> {
    const googleIdentity = await this.verifyGoogleIdentityToken(idToken);
    const existing = await this.usersService.findByEmail(googleIdentity.email);

    if (existing) {
      throw new ConflictException(
        'Account already exists. Use Google sign in.',
      );
    }

    const user = await this.usersService.create({
      email: googleIdentity.email,
      name: googleIdentity.name,
      passwordHash: null,
      mfaEnabled: false,
      emailVerified: true,
      oauthProvider: 'google',
      oauthSubject: googleIdentity.sub,
    });

    this.logger.log(`Google signup completed: userId=${user.id}`);
    return this.buildAuthResponse(user);
  }

  async googleSignin(
    idToken: string,
  ): Promise<AuthResponseDto | Mfa2faInitiatedDto> {
    const googleIdentity = await this.verifyGoogleIdentityToken(idToken);
    const user = await this.usersService.findByEmail(googleIdentity.email);

    if (
      !user ||
      user.oauthProvider !== 'google' ||
      user.oauthSubject !== googleIdentity.sub
    ) {
      throw new UnauthorizedException(
        'Google sign in not available. Sign up with Google first.',
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException(MESSAGES.USER.ACCOUNT_DISABLED);
    }

    if (user.mfaEnabled) {
      return this.initiateMfaChallenge(user);
    }

    return this.buildAuthResponse(user);
  }

  buildGoogleOAuthAuthorizationUrl(
    redirectUri: string,
    mode: 'signup' | 'signin',
  ): string {
    const clientId = this.configService.getOrThrow<string>(
      'GOOGLE_OAUTH_CLIENT_ID',
    );
    const clientSecret = this.configService.get<string>(
      'GOOGLE_OAUTH_CLIENT_SECRET',
    );

    if (!clientSecret) {
      throw new InternalServerErrorException(
        'GOOGLE_OAUTH_CLIENT_SECRET is not configured.',
      );
    }

    const statePayload = { mode };
    const state = Buffer.from(JSON.stringify(statePayload), 'utf8').toString(
      'base64url',
    );

    const client = new OAuth2Client(clientId, clientSecret, redirectUri);
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['openid', 'email', 'profile'],
      state,
    });
  }

  async exchangeGoogleAuthorizationCode(
    code: string,
    redirectUri: string,
  ): Promise<string> {
    const clientId = this.configService.getOrThrow<string>(
      'GOOGLE_OAUTH_CLIENT_ID',
    );
    const clientSecret = this.configService.get<string>(
      'GOOGLE_OAUTH_CLIENT_SECRET',
    );

    if (!clientSecret) {
      throw new InternalServerErrorException(
        'GOOGLE_OAUTH_CLIENT_SECRET is not configured.',
      );
    }

    try {
      const client = new OAuth2Client(clientId, clientSecret, redirectUri);
      const { tokens } = await client.getToken(code);
      if (!tokens.id_token) {
        throw new UnauthorizedException(
          'Google OAuth did not return id_token.',
        );
      }
      return tokens.id_token;
    } catch {
      throw new UnauthorizedException(
        'Google authorization code exchange failed.',
      );
    }
  }

  private generateNumericOtp(length = 6): string {
    const max = 10 ** length;
    const value = crypto.randomInt(0, max);
    return value.toString().padStart(length, '0');
  }

  private safeCompareOtp(expected: string, actual: string): boolean {
    if (expected.length !== actual.length) {
      return false;
    }

    const expectedBuf = Buffer.from(expected, 'utf8');
    const actualBuf = Buffer.from(actual, 'utf8');
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
  }

  private maskEmail(target: string): string {
    const [localPart, domain] = target.split('@');
    if (!localPart || !domain) {
      return '***';
    }
    return `${localPart.slice(0, 2)}***@${domain}`;
  }

  private async enqueueWelcomeEmail(userId: string): Promise<void> {
    const user = await this.usersService.findById(userId);
    if (!user) return;

    const appName = this.configService.get<string>('APP_NAME') || 'Zidata Hub';
    const supportEmail =
      this.configService.get<string>('SUPPORT_EMAIL') ||
      'support@zidatahub.com';
    const supportPhone =
      this.configService.get<string>('SUPPORT_PHONE') || '+233800000000';
    const appUrl =
      this.configService.get<string>('APP_URL') || 'https://app.example.com';

    await this.notificationQueueService.enqueueTemplatedEmail(
      user.email,
      'welcome',
      {
        NAME: user.name,
        EMAIL: user.email,
        PHONE: user.phoneNumber ?? '',
        CREATED_AT: new Date().toISOString(),
        APP_NAME: appName,
        APP_URL: appUrl,
        SUPPORT_EMAIL: supportEmail,
        SUPPORT_PHONE: supportPhone,
        CURRENT_YEAR: String(new Date().getFullYear()),
      },
    );
  }

  private getGoogleClient(): OAuth2Client {
    if (this.googleClient) {
      return this.googleClient;
    }

    const googleClientId = this.configService.getOrThrow<string>(
      'GOOGLE_OAUTH_CLIENT_ID',
    );
    this.googleClient = new OAuth2Client(googleClientId);
    return this.googleClient;
  }

  private async verifyGoogleIdentityToken(
    idToken: string,
  ): Promise<{ email: string; name: string; sub: string }> {
    try {
      const client = this.getGoogleClient();
      const googleClientId = this.configService.getOrThrow<string>(
        'GOOGLE_OAUTH_CLIENT_ID',
      );

      const ticket = await client.verifyIdToken({
        idToken,
        audience: googleClientId,
      });

      const payload = ticket.getPayload();
      if (!payload?.email || !payload?.sub || !payload?.email_verified) {
        throw new UnauthorizedException(
          'Invalid Google identity token payload.',
        );
      }

      const sanitizedEmail = this.inputSanitizationService.sanitizeEmail(
        payload.email,
      );
      if (!sanitizedEmail) {
        throw new UnauthorizedException('Invalid Google email address.');
      }

      return {
        email: sanitizedEmail,
        name: this.inputSanitizationService.sanitizeString(
          payload.name ?? 'Google User',
        ),
        sub: payload.sub,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Google authentication failed.');
    }
  }
}
