import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { RedisService } from '../../../redis/redis.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    const jwtConfig = configService.get('jwt');
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        // Try Authorization Bearer header first, then httpOnly cookie.
        // `req.cookies` is only populated when cookie-parser middleware ran
        // AND a Cookie header was present — guard both conditions to avoid
        // crashing on requests that have neither (e.g. agent API-key calls).
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: Request): string | null => {
          const cookies = req.cookies as
            | Record<string, string>
            | undefined
            | null;
          if (!cookies) return null;
          return cookies['access_token'] ?? null;
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: jwtConfig.publicKey, // Use public key for RSA verification
      algorithms: ['RS256'], // Only accept RS256 algorithm
      passReqToCallback: false,
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    // Check JWT blacklist — token has been logged out
    const isBlacklisted = await this.redisService.isMemberOfSet(
      'jwt:blacklist',
      payload.jti,
    );

    if (isBlacklisted) {
      throw new UnauthorizedException('Token has been revoked');
    }

    return payload;
  }
}
