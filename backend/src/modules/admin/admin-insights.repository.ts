import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Read-only counts for the admin console, across users, plants, scans and
 * plant chat. A reporting read model: it never writes, and it returns numbers,
 * never anyone's content.
 */
export interface DashboardCounts {
  gardeners: {
    total: number;
    new_7d: number;
    pending_deletion: number;
    active_7d: number;
  };
  plants_growing: number;
  scans_7d: number;
  plant_chat: { users_on: number; messages_today: number };
}

@Injectable()
export class AdminInsightsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The dashboard counts, all at once. `weekAgo` and `dayStart` bound the windows. */
  async dashboard(bounds: {
    weekAgo: Date;
    dayStart: Date;
  }): Promise<DashboardCounts> {
    const { weekAgo, dayStart } = bounds;
    const [
      total,
      newWeek,
      pendingDeletion,
      activeWeek,
      plantsGrowing,
      scansWeek,
      chatUsers,
      chatToday,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { created_at: { gte: weekAgo } } }),
      this.prisma.user.count({ where: { deletion_due_at: { not: null } } }),
      this.prisma.user.count({ where: { last_seen_at: { gte: weekAgo } } }),
      this.prisma.plant.count({ where: { ended_at: null } }),
      this.prisma.diagnosisSession.count({
        where: { created_at: { gte: weekAgo } },
      }),
      this.prisma.user.count({ where: { plant_chat_access: true } }),
      this.prisma.plantChatTurn.count({
        where: { role: 'USER', created_at: { gte: dayStart } },
      }),
    ]);
    return {
      gardeners: {
        total,
        new_7d: newWeek,
        pending_deletion: pendingDeletion,
        active_7d: activeWeek,
      },
      plants_growing: plantsGrowing,
      scans_7d: scansWeek,
      plant_chat: { users_on: chatUsers, messages_today: chatToday },
    };
  }

  async plantCounts(
    userId: string,
  ): Promise<{ growing: number; ended: number }> {
    const [growing, ended] = await Promise.all([
      this.prisma.plant.count({ where: { user_id: userId, ended_at: null } }),
      this.prisma.plant.count({
        where: { user_id: userId, ended_at: { not: null } },
      }),
    ]);
    return { growing, ended };
  }
}
