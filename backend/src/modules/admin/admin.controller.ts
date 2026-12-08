import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { RateLimit } from '../../common/rate-limit';
import { AdminAuthService } from './admin-auth.service';
import { AdminUsersService } from './admin-users.service';
import { AdminOperationsService } from './admin-operations.service';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminAuditService } from './admin-audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';
import { AdminCatalogueService } from './admin-catalogue.service';
import { CatalogueQueryDto } from './dto/catalogue-query.dto';
import { AdminPlantsService } from './admin-plants.service';
import { AdminReferenceService } from './admin-reference.service';
import { PlantsOverviewQueryDto } from './dto/plants-overview.dto';
import { ADMIN_JWT, type AuthedAdminRequest } from './admin-token';
import { AdminLoginDto } from './dto/admin-login.dto';
import { SearchUsersQueryDto } from './dto/search-users.dto';
import { SetPlantChatDto } from './dto/set-plant-chat.dto';

@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  /** Email and password in, an admin token (8 hours) out. */
  @Post('login')
  @RateLimit('adminLogin')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: AdminLoginDto) {
    return this.auth.login(dto.email, dto.password);
  }
}

@Controller('admin/users')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  /** Gardeners whose email or name contains `q`, newest first, 20 a page. */
  @Get()
  search(@Query() query: SearchUsersQueryDto) {
    return this.users.search(query.q, query);
  }

  /** One gardener's admin page. */
  @Get(':userId')
  detail(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.users.detail(userId);
  }

  /** Ends every sign-in of the gardener's account. */
  @Post(':userId/sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(
    @Request() req: AuthedAdminRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.users.signOut(req.user.id, userId);
  }

  /** Turns plant chat on or off for one account. */
  @Put(':userId/plant-chat')
  setPlantChat(
    @Request() req: AuthedAdminRequest,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetPlantChatDto,
  ) {
    return this.users.setPlantChat(req.user.id, userId, dto.enabled);
  }
}

@Controller('admin/dashboard')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  /** The console's first screen: counts only. */
  @Get()
  get() {
    return this.dashboard.dashboard();
  }
}

@Controller('admin/audit')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  /** The admins' own actions, newest first, 50 a page. */
  @Get()
  list(@Query() query: AuditQueryDto) {
    return this.audit.page(query.action, query);
  }
}

@Controller('admin/operations')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminOperationsController {
  constructor(private readonly operations: AdminOperationsService) {}

  /** Gemini requests per IST day and feature, last 30 days, with estimated cost. */
  @Get('ai')
  ai() {
    return this.operations.ai();
  }

  /** Reminders sent per IST day, last 30 days. */
  @Get('reminders')
  reminders() {
    return this.operations.reminders();
  }

  /** Accounts waiting to be erased, soonest due first. */
  @Get('deletions')
  deletions() {
    return this.operations.deletions();
  }
}

@Controller('admin/catalogue')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminCatalogueController {
  constructor(private readonly catalogue: AdminCatalogueService) {}

  /** The catalogue version and how many entries are draft, approved, retired. */
  @Get()
  summary() {
    return this.catalogue.summary();
  }

  /** One kind's entries, all statuses, 20 a page. */
  @Get(':kind')
  list(@Param('kind') kind: string, @Query() query: CatalogueQueryDto) {
    return this.catalogue.list(kind, query, query);
  }

  /** One entry, laid out for reading; an unreadable one says why. */
  @Get(':kind/:key')
  entry(@Param('kind') kind: string, @Param('key') key: string) {
    return this.catalogue.entry(kind, key);
  }
}

@Controller('admin/plants')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminPlantsController {
  constructor(private readonly plants: AdminPlantsService) {}

  /** What gardeners grow, as counts: most grown, not in the catalogue, care not reviewed. */
  @Get('overview')
  overview(@Query() query: PlantsOverviewQueryDto) {
    return this.plants.overview(query.district);
  }
}

@Controller('admin/reference')
@UseGuards(AuthGuard(ADMIN_JWT))
export class AdminReferenceController {
  constructor(private readonly reference: AdminReferenceService) {}

  /** The regions, each with its climate group, size and gardeners. */
  @Get('regions')
  regions() {
    return this.reference.regions();
  }

  /** One region: its states and districts, fruit trees cared for there, season tips. */
  @Get('regions/:region')
  region(@Param('region') region: string) {
    return this.reference.region(region);
  }

  /** The growing methods, each with the vegetables and flowers using it. */
  @Get('methods')
  methods() {
    return this.reference.methods();
  }

  /** The care steps, each with the crops using it. */
  @Get('care-steps')
  careSteps() {
    return this.reference.careSteps();
  }
}
