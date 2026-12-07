import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UnauthorizedError } from '../../common/errors';
import { AdminRepository } from './admin.repository';
import { ADMIN_AUDIENCE, ADMIN_JWT, type AdminPrincipal } from './admin-token';

/** Guards the admin API: an admin token (by audience) whose admin still exists. */
@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, ADMIN_JWT) {
  constructor(
    config: ConfigService,
    private readonly admins: AdminRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['HS256'],
      audience: ADMIN_AUDIENCE,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: { sub: string }): Promise<AdminPrincipal> {
    const admin = await this.admins.findById(payload.sub);
    if (!admin) {
      throw new UnauthorizedError(
        'ADMIN_NOT_FOUND',
        'This admin account no longer exists',
      );
    }
    return { id: admin.id, email: admin.email };
  }
}
