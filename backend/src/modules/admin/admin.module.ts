import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UserModule } from '../user';
import { ADMIN_JWT_SERVICE, AdminAuthService } from './admin-auth.service';
import { AdminAuthController, AdminUsersController } from './admin.controller';
import { AdminJwtStrategy } from './admin-jwt.strategy';
import { AdminRepository } from './admin.repository';
import { AdminInsightsRepository } from './admin-insights.repository';
import { AdminUsersService } from './admin-users.service';
import { ADMIN_TOKEN_TTL } from './admin-token';

@Module({
  imports: [UserModule, PassportModule],
  controllers: [AdminAuthController, AdminUsersController],
  providers: [
    AdminRepository,
    AdminInsightsRepository,
    AdminAuthService,
    AdminUsersService,
    AdminJwtStrategy,
    {
      provide: ADMIN_JWT_SERVICE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new JwtService({
          secret: config.getOrThrow<string>('JWT_SECRET'),
          signOptions: { expiresIn: ADMIN_TOKEN_TTL, algorithm: 'HS256' },
          verifyOptions: { algorithms: ['HS256'] },
        }),
    },
  ],
})
export class AdminModule {}
