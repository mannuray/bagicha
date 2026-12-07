import { Idempotent } from '../../common/http/idempotent.decorator';
import type { AuthedRequest } from '../../common/auth/authed-request';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FinalizeDiagnosisDto } from './dto/finalize-diagnosis.dto';
import { RecentOutcomesQueryDto } from './dto/recent-outcomes-query.dto';
import { DiagnosisRepository } from './repositories/diagnosis.repository';
import { DiagnosisPipelineService } from './services/diagnosis-pipeline.service';
import { RateLimit } from '../../common/rate-limit';

@Controller('diagnosis')
@UseGuards(AuthGuard('jwt'))
export class DiagnosisController {
  constructor(
    private readonly pipeline: DiagnosisPipelineService,
    private readonly diagnoses: DiagnosisRepository,
  ) {}

  /** Recent diagnoses for the Scan screen, built field by field. */
  @Get('outcomes')
  async recent(
    @Request() req: AuthedRequest,
    @Query() q: RecentOutcomesQueryDto,
  ) {
    const rows = await this.diagnoses.listRecentOutcomes(req.user.id, q.limit);
    return {
      items: rows.map((o) => ({
        id: o.id,
        plant_id: o.plant_id,
        primary_issue: o.primary_issue,
        severity: o.severity,
        event_at: o.event_at.toISOString(),
      })),
    };
  }

  @Post('finalize')
  @Idempotent()
  @RateLimit('ai')
  @HttpCode(HttpStatus.OK)
  async finalize(
    @Request() req: AuthedRequest,
    @Body() dto: FinalizeDiagnosisDto,
  ) {
    return this.pipeline.finalize(req.user.id, dto);
  }
}
