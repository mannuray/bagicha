import { Injectable } from '@nestjs/common';
import type { Admin } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

/** The admins table. Emails are stored and looked up lower-case. */
@Injectable()
export class AdminRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByEmail(email: string): Promise<Admin | null> {
    return this.prisma.admin.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  findById(id: string): Promise<Admin | null> {
    return this.prisma.admin.findUnique({ where: { id } });
  }

  findManyByIds(ids: string[]): Promise<Admin[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.admin.findMany({ where: { id: { in: ids } } });
  }

  async recordLogin(id: string, at: Date): Promise<void> {
    await this.prisma.admin.update({
      where: { id },
      data: { last_login_at: at },
    });
  }
}
