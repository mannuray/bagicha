import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Read-only counts for the admin console, across users, plants, scans and
 * plant chat. A reporting read model: it never writes, and it returns numbers,
 * never anyone's content.
 */
@Injectable()
export class AdminInsightsRepository {
  constructor(private readonly prisma: PrismaService) {}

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
