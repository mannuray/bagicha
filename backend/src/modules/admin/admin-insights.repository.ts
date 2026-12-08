import { Injectable } from '@nestjs/common';
import type { RegionCluster } from '@prisma/client';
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

/** A group of gardeners with the same chosen region and district. */
export interface GardenerPlace {
  region_cluster: RegionCluster | null;
  district: string | null;
  count: number;
}

/** A plant still growing, with only what says what it is. */
export interface GrowingPlant {
  user_id: string;
  record_kind: 'TREE' | 'FLOWER' | 'CROP';
  crop_id: string | null;
  name: string;
  species: string;
  variety: string | null;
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

  /** How many gardeners share each chosen region and district: what `regionFor` reads. */
  async gardenerPlaces(): Promise<GardenerPlace[]> {
    const groups = await this.prisma.user.groupBy({
      by: ['region_cluster', 'district'],
      _count: { _all: true },
    });
    return groups.map((g) => ({
      region_cluster: g.region_cluster,
      district: g.district,
      count: g._count._all,
    }));
  }

  /** Plants not ended, optionally only those of gardeners in `district` (any letter case). */
  growingPlants(district?: string): Promise<GrowingPlant[]> {
    return this.prisma.plant.findMany({
      where: {
        ended_at: null,
        ...(district
          ? { user: { district: { equals: district, mode: 'insensitive' } } }
          : {}),
      },
      select: {
        user_id: true,
        record_kind: true,
        crop_id: true,
        name: true,
        species: true,
        variety: true,
      },
    });
  }

  /** Districts of gardeners who have a growing plant, sorted. */
  async plantDistricts(): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: { district: { not: null }, plants: { some: { ended_at: null } } },
      select: { district: true },
      distinct: ['district'],
      orderBy: { district: 'asc' },
    });
    return rows.flatMap((r) => (r.district ? [r.district] : []));
  }
}
