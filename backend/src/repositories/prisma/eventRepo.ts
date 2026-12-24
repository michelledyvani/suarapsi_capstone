import { PrismaClient, Prisma, RsvpStatus as PRsvp, AttendanceMethod as PAtt } from '@prisma/client';
import type { EventRepo, Paginated } from '../interfaces.js';
import type { AttendanceMethod, AttendanceRecord, EventRecord, RsvpStatus } from '../../types/domain.js';

const mapEvent = (e: { id: string; rtId: string; title: string; description: string; startsAt: Date; location: string; quota: number | null }): EventRecord => e;

export function createEventRepo(prisma: PrismaClient): EventRepo {
  return {
    async listByRt(rtId, page, pageSize): Promise<Paginated<EventRecord>> {
      const where = { rtId };
      const [items, total] = await Promise.all([
        prisma.event.findMany({ where, orderBy: { startsAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
          select: { id: true, rtId: true, title: true, description: true, startsAt: true, location: true, quota: true } }),
        prisma.event.count({ where }),
      ]);
      return { items: items.map(mapEvent), total };
    },
    async getById(id) {
      const e = await prisma.event.findUnique({ where: { id }, select: { id: true, rtId: true, title: true, description: true, startsAt: true, location: true, quota: true } });
      return e ? mapEvent(e) : null;
    },
    async create(input) {
      const e = await prisma.event.create({ data: input, select: { id: true, rtId: true, title: true, description: true, startsAt: true, location: true, quota: true } });
      return mapEvent(e);
    },
    async rsvpCount(eventId, status) {
      return prisma.eventRsvp.count({ where: { eventId, ...(status ? { status: status as PRsvp } : {}) } });
    },
    async guestsSum(eventId) {
      const a = await prisma.eventRsvp.aggregate({ _sum: { guests: true }, where: { eventId, status: PRsvp.HADIR } });
      return a._sum.guests ?? 0;
    },
    async upsertRsvp(eventId, userId, status, guests) {
      await prisma.eventRsvp.upsert({
        where: { eventId_userId: { eventId, userId } },
        create: { eventId, userId, status: status as PRsvp, guests },
        update: { status: status as PRsvp, guests },
      });
    },
    async checkIn(eventId, userId, method: AttendanceMethod) {
      try {
        await prisma.eventAttendance.create({ data: { eventId, userId, method: method as PAtt } });
        return true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return false;
        throw e;
      }
    },
    async attendanceCount(eventId) {
      return prisma.eventAttendance.count({ where: { eventId } });
    },
    async listAttendance(eventId, page, pageSize): Promise<Paginated<AttendanceRecord>> {
      const where = { eventId };
      const [rows, total] = await Promise.all([
        prisma.eventAttendance.findMany({ where, orderBy: { checkedInAt: 'asc' }, skip: (page - 1) * pageSize, take: pageSize,
          select: { id: true, eventId: true, userId: true, method: true, checkedInAt: true } }),
        prisma.eventAttendance.count({ where }),
      ]);
      return { items: rows.map((r) => ({ ...r, method: r.method as AttendanceMethod })), total };
    },
  };
}
