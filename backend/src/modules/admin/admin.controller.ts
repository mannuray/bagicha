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
import { ADMIN_JWT, type AuthedAdminRequest } from './admin-token';
import { AdminLoginDto } from './dto/admin-login.dto';
import { FindUsersQueryDto } from './dto/find-users.dto';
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

  /** App accounts with this email (any letter case). */
  @Get()
  find(@Query() query: FindUsersQueryDto) {
    return this.users.findByEmail(query.email);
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
