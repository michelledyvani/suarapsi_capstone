import { PrismaClient, RsvpStatus as PRsvp } from '@prisma/client';
import type { ComplaintCategoryPoint, DashboardExtraRepo, PresencePoint } from '../interfaces.js';

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
function isLate(targetDueAt: Date, resolvedAt: Date | null): boolean {
  return resolvedAt ? resolvedAt.getTime() > targetDueAt.getTime() : Date.now() > targetDueAt.getTime();
}

export function createDashboardExtraRepo(prisma: PrismaClient): DashboardExtraRepo {
  return {
    async presenceByRt(rtId): Promise<PresencePoint[]> {
      const events = await prisma.event.findMany({ where: { rtId }, orderBy: { startsAt: 'desc' }, take: 50, select: { id: true, title: true, startsAt: true } });
      return Promise.all(events.map(async (e) => {
        const [rsvp, hadir] = await Promise.all([
          prisma.eventRsvp.count({ where: { eventId: e.id, status: PRsvp.HADIR } }),
          prisma.eventAttendance.count({ where: { eventId: e.id } }),
        ]);
        return { eventId: e.id, title: e.title, startsAt: e.startsAt, rsvp, hadir };
      }));
    },
    async complaintsByRt(rtId): Promise<ComplaintCategoryPoint[]> {
      const rows = await prisma.complaint.findMany({ where: { rtId }, select: { category: true, targetDueAt: true, resolvedAt: true } });
      const map = new Map<string, { total: number; onTime: number; late: number }>();
      for (const r of rows) {
        const cur = map.get(r.category) ?? { total: 0, onTime: 0, late: 0 };
        cur.total += 1;
        if (isLate(r.targetDueAt, r.resolvedAt)) cur.late += 1; else cur.onTime += 1;
        map.set(r.category, cur);
      }
      return [...map.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => a.category.localeCompare(b.category));
    },
    async complaintLatenessHistory(rtId, endPeriod, months) {
      const [ey, em] = endPeriod.split('-').map(Number);
      const start = new Date(Date.UTC(ey!, em! - months, 1));
      const end = new Date(Date.UTC(ey!, em!, 1));
      const rows = await prisma.complaint.findMany({ where: { rtId, createdAt: { gte: start, lt: end } }, select: { createdAt: true, targetDueAt: true, resolvedAt: true } });
      const buckets = new Map<string, { total: number; late: number }>();
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(ey!, em! - 1 - i, 1));
        buckets.set(monthKey(d), { total: 0, late: 0 });
      }
      for (const r of rows) {
        const k = monthKey(r.createdAt);
        const b = buckets.get(k);
        if (!b) continue;
        b.total += 1; if (isLate(r.targetDueAt, r.resolvedAt)) b.late += 1;
      }
      return [...buckets.entries()].map(([period, v]) => ({ period, ...v }));
    },
  };
}
