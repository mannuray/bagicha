import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedError } from '../../common/errors';
import { Clock } from '../../common/time';
import { AuditAction, AuditService } from '../audit';
import { hashPassword, verifyPassword } from './admin-password';
import { AdminRepository } from './admin.repository';
import { ADMIN_AUDIENCE, type AdminPrincipal } from './admin-token';

/** The JwtService that signs admin tokens (its own instance: the app's stays untouched). */
export const ADMIN_JWT_SERVICE = Symbol('ADMIN_JWT_SERVICE');

export interface AdminSession {
  access_token: string;
  admin: AdminPrincipal;
}

function loginFailed(): UnauthorizedError {
  // One answer for an unknown email and a wrong password: nothing to learn from it.
  return new UnauthorizedError(
    'ADMIN_LOGIN_FAILED',
    'Email or password is not right',
  );
}

@Injectable()
export class AdminAuthService {
  /** Checked against when the email is unknown, so both failures take as long. */
  private decoy?: Promise<string>;

  constructor(
    private readonly admins: AdminRepository,
    @Inject(ADMIN_JWT_SERVICE) private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async login(email: string, password: string): Promise<AdminSession> {
    const admin = await this.admins.findByEmail(email);
    if (!admin) {
      this.decoy ??= hashPassword('decoy password, never valid');
      await verifyPassword(password, await this.decoy);
      throw loginFailed();
    }
    if (!(await verifyPassword(password, admin.password_hash))) {
      throw loginFailed();
    }
    await this.admins.recordLogin(admin.id, this.clock.now());
    await this.audit.record({
      actorUserId: null,
      action: AuditAction.ADMIN_SIGNED_IN,
      targetType: 'admin',
      targetId: admin.id,
      snapshot: {},
    });
    return {
      access_token: this.jwt.sign(
        { sub: admin.id },
        { audience: ADMIN_AUDIENCE },
      ),
      admin: { id: admin.id, email: admin.email },
    };
  }
}
