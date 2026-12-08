import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { CatalogueModule } from '../catalogue';
import { PlantLedgerModule } from '../plant-ledger';
import { UserModule } from '../user';
import { ADMIN_JWT_SERVICE, AdminAuthService } from './admin-auth.service';
import {
  AdminAuditController,
  AdminAuthController,
  AdminCatalogueController,
  AdminDashboardController,
  AdminOperationsController,
  AdminPlantsController,
  AdminReferenceController,
  AdminUsersController,
} from './admin.controller';
import { AdminAuditRepository } from './admin-audit.repository';
import { AdminAuditService } from './admin-audit.service';
import { AdminCatalogueService } from './admin-catalogue.service';
import { AdminPlantsService } from './admin-plants.service';
import { AdminReferenceService } from './admin-reference.service';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminOperationsService } from './admin-operations.service';
import { AdminJwtStrategy } from './admin-jwt.strategy';
import { AdminRepository } from './admin.repository';
import { AdminInsightsRepository } from './admin-insights.repository';
import { AdminUsersService } from './admin-users.service';
import { ADMIN_TOKEN_TTL } from './admin-token';

@Module({
  imports: [UserModule, CatalogueModule, PlantLedgerModule, PassportModule],
  controllers: [
    AdminAuthController,
    AdminUsersController,
    AdminDashboardController,
    AdminOperationsController,
    AdminAuditController,
    AdminCatalogueController,
    AdminPlantsController,
    AdminReferenceController,
  ],
  providers: [
    AdminRepository,
    AdminInsightsRepository,
    AdminAuditRepository,
    AdminDashboardService,
    AdminOperationsService,
    AdminAuditService,
    AdminCatalogueService,
    AdminPlantsService,
    AdminReferenceService,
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
