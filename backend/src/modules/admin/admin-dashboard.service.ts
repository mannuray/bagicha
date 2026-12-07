import { Injectable } from '@nestjs/common';
import { Clock } from '../../common/time';
import { istDayStart } from '../../common/time/ist';
import { AdminInsightsRepository } from './admin-insights.repository';
import {
  toAdminDashboardView,
  type AdminDashboardView,
} from './views/admin-dashboard.view';

const WEEK_MS = 7 * 24 * 3_600_000;

/** The numbers on the console's first screen. */
@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly insights: AdminInsightsRepository,
    private readonly clock: Clock,
  ) {}

  async dashboard(): Promise<AdminDashboardView> {
    const now = this.clock.now();
    const counts = await this.insights.dashboard({
      weekAgo: new Date(now.getTime() - WEEK_MS),
      dayStart: istDayStart(now),
    });
    return toAdminDashboardView(counts);
  }
}
