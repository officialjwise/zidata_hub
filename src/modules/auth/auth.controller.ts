import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuthResponseDto } from './dto/auth-response.dto';
import { VerifyMfaDto, Mfa2faInitiatedDto } from './dto/mfa.dto';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  PasswordResetResponseDto,
  ResetPasswordCompleteDto,
  ResendOtpDto,
  ResendOtpResponseDto,
} from './dto/password-reset.dto';
import { Public } from '../../common/decorators/public.decorator';
import {
  CurrentUser,
  JwtPayload,
} from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @ResponseMessage(
    'Registration successful. Please check your email to verify your account.',
  )
  @ApiOperation({ summary: 'Register a new user account' })
  @ApiResponse({
    status: 201,
    description: 'User registered',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation error' })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto | null> {
    const result = await this.authService.register(dto);
    // result is null when the email is already registered — same 201 response
    // is returned to prevent email enumeration (OWASP A07).
    if (result) {
      this.setAuthCookies(res, result.access_token, result.refresh_token);
    }
    return result;
  }

  @Public()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Google signup successful')
  @ApiOperation({
    summary:
      'Google OAuth signup (GET): redirects to consent screen, then handles callback code',
  })
  @ApiResponse({
    status: 302,
    description: 'Redirect to Google consent screen',
  })
  @ApiResponse({
    status: 201,
    description: 'OAuth signup successful',
    type: AuthResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'OAuth callback error or invalid request',
  })
  @Get('oauth/google/signup')
  async googleSignupGet(
    @Req() req: Request,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    if (!code) {
      const callbackUri = this.getGoogleRedirectUri('signup', req);
      const googleAuthUrl = this.authService.buildGoogleOAuthAuthorizationUrl(
        callbackUri,
        'signup',
      );
      res.redirect(googleAuthUrl);
      return {} as AuthResponseDto;
    }

    return this.completeGoogleSignup(req, code, state, error, res);
  }

  @Public()
  @Get('oauth/google/signup/callback')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Google signup successful')
  @ApiOperation({ summary: 'Google OAuth signup callback' })
  @ApiResponse({
    status: 201,
    description: 'OAuth signup successful',
    type: AuthResponseDto,
  })
  async googleSignupCallback(
    @Req() req: Request,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    if (!code) {
      throw new BadRequestException('Missing Google OAuth authorization code.');
    }
    return this.completeGoogleSignup(req, code, state, error, res);
  }

  @Public()
  @Get('oauth/google/signin')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Google signin successful')
  @ApiOperation({
    summary:
      'Google OAuth signin (GET): redirects to consent screen, then handles callback code',
  })
  @ApiResponse({
    status: 302,
    description: 'Redirect to Google consent screen',
  })
  @ApiResponse({
    status: 200,
    description: 'OAuth signin successful',
    type: AuthResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'OAuth callback error or invalid request',
  })
  async googleSigninGet(
    @Req() req: Request,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto | Mfa2faInitiatedDto> {
    if (!code) {
      const callbackUri = this.getGoogleRedirectUri('signin', req);
      const googleAuthUrl = this.authService.buildGoogleOAuthAuthorizationUrl(
        callbackUri,
        'signin',
      );
      res.redirect(googleAuthUrl);
      return {} as AuthResponseDto;
    }

    return this.completeGoogleSignin(req, code, state, error, res);
  }

  @Public()
  @Get('oauth/google/signin/callback')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Google signin successful')
  @ApiOperation({ summary: 'Google OAuth signin callback' })
  @ApiResponse({
    status: 200,
    description: 'OAuth signin successful',
    type: AuthResponseDto,
  })
  async googleSigninCallback(
    @Req() req: Request,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto | Mfa2faInitiatedDto> {
    if (!code) {
      throw new BadRequestException('Missing Google OAuth authorization code.');
    }
    return this.completeGoogleSignin(req, code, state, error, res);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Login successful')
  @ApiOperation({
    summary: 'Authenticate with email and password. May return 2FA challenge.',
  })
  @ApiResponse({
    status: 200,
    description: 'Login successful',
    type: AuthResponseDto,
  })
  @ApiResponse({
    status: 200,
    description: '2FA required',
    type: Mfa2faInitiatedDto,
  })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto | Mfa2faInitiatedDto> {
    const result = await this.authService.login(dto);

    // Only set cookies if full auth response (not 2FA challenge)
    if ('access_token' in result) {
      this.setAuthCookies(res, result.access_token, result.refresh_token);
    }

    return result;
  }

  @Public()
  @Post('verify-mfa')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('MFA verified successfully')
  @ApiOperation({ summary: 'Verify 2FA OTP and complete login' })
  @ApiResponse({
    status: 200,
    description: 'MFA verified',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid OTP' })
  @ApiResponse({ status: 401, description: 'Session expired' })
  async verifyMfa(
    @Body() dto: VerifyMfaDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const normalizedDto: VerifyMfaDto = {
      ...dto,
      sessionId: dto.sessionId ?? dto.mfaSessionId!,
    };

    const result = await this.authService.verifyMfa(normalizedDto);
    this.setAuthCookies(res, result.access_token, result.refresh_token);
    return result;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Logout successful')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Invalidate the current access token' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async logout(
    @CurrentUser() user: JwtPayload,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ loggedOut: boolean }> {
    await this.authService.logout(user.jti, user.exp);
    this.clearAuthCookies(res);
    return { loggedOut: true };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Tokens refreshed successfully')
  @ApiOperation({ summary: 'Exchange a refresh token for a new access token' })
  @ApiResponse({
    status: 200,
    description: 'Tokens refreshed',
    type: AuthResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: { refresh_token?: string; refreshToken?: string } = {},
  ): Promise<AuthResponseDto> {
    const refreshToken =
      body.refresh_token ??
      body.refreshToken ??
      (req.cookies as Record<string, string>)['refresh_token'] ??
      (req.headers['x-refresh-token'] as string);

    const result = await this.authService.refreshToken(refreshToken);
    this.setAuthCookies(res, result.access_token, result.refresh_token);
    return result;
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Password reset email sent successfully')
  @ApiOperation({ summary: 'Request password reset email' })
  @ApiResponse({
    status: 200,
    description: 'Reset email sent',
    type: PasswordResetResponseDto,
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @ApiResponse({ status: 429, description: 'Too many reset requests' })
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<PasswordResetResponseDto> {
    return this.authService.requestPasswordReset(dto.email);
  }

  @Public()
  @Get('reset-password')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Reset token validated successfully')
  @ApiOperation({ summary: 'Validate password reset token from email link' })
  @ApiResponse({
    status: 200,
    description: 'Reset token is valid',
  })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async validateResetPasswordToken(@Query('token') token?: string): Promise<{
    message: string;
    valid: boolean;
  }> {
    if (!token) {
      throw new BadRequestException('Reset token is required');
    }

    return this.authService.validateResetPasswordToken(token);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete password reset with token' })
  @ApiResponse({
    status: 200,
    description: 'Password reset successful',
    type: ResetPasswordCompleteDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async resetPassword(
    @Body() dto: ResetPasswordDto,
  ): Promise<ResetPasswordCompleteDto> {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  @Public()
  @Post('mfa/resend-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request new OTP during MFA' })
  @ApiResponse({
    status: 200,
    description: 'OTP resent',
    type: ResendOtpResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid session or rate limit' })
  @ApiResponse({ status: 401, description: 'Session expired' })
  async resendOtp(@Body() dto: ResendOtpDto): Promise<ResendOtpResponseDto> {
    return this.authService.resendOtp(dto.mfaSessionId);
  }

  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
  ): void {
    const isProd = process.env['NODE_ENV'] === 'production';

    res.cookie('access_token', accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      maxAge: 60 * 60 * 1000, // 1 hour
    });

    res.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });
  }

  private clearAuthCookies(res: Response): void {
    res.clearCookie('access_token');
    res.clearCookie('refresh_token');
  }

  private buildRequestUrl(req: Request): string {
    return `${req.protocol}://${req.get('host')}${req.baseUrl}${req.path}`;
  }

  private getGoogleRedirectUri(
    mode: 'signup' | 'signin',
    req: Request,
  ): string {
    const origin = `${req.protocol}://${req.get('host')}`;
    const fallbackSignup = `${origin}${req.baseUrl}/oauth/google/signup/callback`;
    const fallbackSignin = `${origin}${req.baseUrl}/oauth/google/signin/callback`;

    if (mode === 'signup') {
      return (
        this.configService.get<string>('GOOGLE_OAUTH_SIGNUP_CALLBACK_URL') ||
        this.configService.get<string>('GOOGLE_OAUTH_CALLBACK_URL') ||
        fallbackSignup
      );
    }

    return (
      this.configService.get<string>('GOOGLE_OAUTH_SIGNIN_CALLBACK_URL') ||
      fallbackSignin
    );
  }

  private async completeGoogleSignup(
    req: Request,
    code: string,
    state: string | undefined,
    error: string | undefined,
    res: Response,
  ): Promise<AuthResponseDto> {
    if (error) {
      throw new BadRequestException(`Google OAuth failed: ${error}`);
    }

    this.assertState(state, 'signup');
    const idToken = await this.authService.exchangeGoogleAuthorizationCode(
      code,
      this.buildRequestUrl(req),
    );

    const result = await this.authService.googleSignup(idToken);
    this.setAuthCookies(res, result.access_token, result.refresh_token);
    return result;
  }

  private async completeGoogleSignin(
    req: Request,
    code: string,
    state: string | undefined,
    error: string | undefined,
    res: Response,
  ): Promise<AuthResponseDto | Mfa2faInitiatedDto> {
    if (error) {
      throw new BadRequestException(`Google OAuth failed: ${error}`);
    }

    this.assertState(state, 'signin');
    const idToken = await this.authService.exchangeGoogleAuthorizationCode(
      code,
      this.buildRequestUrl(req),
    );

    const result = await this.authService.googleSignin(idToken);
    if ('access_token' in result) {
      this.setAuthCookies(res, result.access_token, result.refresh_token);
    }
    return result;
  }

  private assertState(
    rawState: string | undefined,
    expectedMode: 'signup' | 'signin',
  ): { mode: 'signup' | 'signin' } | undefined {
    if (!rawState) {
      throw new BadRequestException('Missing OAuth state parameter.');
    }

    let parsed: { mode: 'signup' | 'signin' };
    try {
      parsed = JSON.parse(Buffer.from(rawState, 'base64url').toString('utf8'));
    } catch {
      throw new BadRequestException('Invalid OAuth state parameter.');
    }

    if (!parsed?.mode || parsed.mode !== expectedMode) {
      throw new BadRequestException(
        'OAuth state does not match requested flow.',
      );
    }

    return parsed;
  }
}
