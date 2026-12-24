import { PrismaClient, AnnouncementLevel as PLevel } from '@prisma/client';
import type { AnnouncementRepo, Paginated } from '../interfaces.js';
import type { AnnouncementLevel, AnnouncementRecord } from '../../types/domain.js';

const SELECT = { id: true, rtId: true, level: true, title: true, body: true, createdById: true, createdAt: true } as const;
const map = (a: { id: string; rtId: string; level: string; title: string; body: string; createdById: string; createdAt: Date }): AnnouncementRecord =>
  ({ ...a, level: a.level as AnnouncementLevel });

export function createAnnouncementRepo(prisma: PrismaClient): AnnouncementRepo {
  return {
    async listByRt(rtId, page, pageSize): Promise<Paginated<AnnouncementRecord>> {
      const where = { rtId };
      const [items, total] = await Promise.all([
        prisma.announcement.findMany({ where, select: SELECT, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.announcement.count({ where }),
      ]);
      return { items: items.map(map), total };
    },
    async create(input) {
      const a = await prisma.announcement.create({ data: { ...input, level: input.level as PLevel }, select: SELECT });
      return map(a);
    },
    async markRead(announcementId, userId) {
      await prisma.announcementRead.upsert({
        where: { announcementId_userId: { announcementId, userId } },
        create: { announcementId, userId }, update: {},
      });
    },
    async unreadCount(rtId, userId) {
      return prisma.announcement.count({ where: { rtId, reads: { none: { userId } } } });
    },
    async getById(id) {
      const a = await prisma.announcement.findUnique({ where: { id }, select: SELECT });
      return a ? map(a) : null;
    },
  };
}
