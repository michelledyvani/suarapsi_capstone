import {
  PrismaClient, Prisma,
  ComplaintCategory as PCat, ComplaintStatus as PCStat,
  LetterType as PLType, LetterStatus as PLStat,
} from '@prisma/client';
import type {
  ComplaintRepo, LetterRepo, MeetingRepo, Paginated, TransparencyRepo,
} from '../interfaces.js';
import type {
  ComplaintCategory, ComplaintRecord, ComplaintStatus,
  LetterRecord, LetterType, MeetingRecord, PocketType,
} from '../../types/domain.js';

// ---- Meeting ----
export function createMeetingRepo(prisma: PrismaClient): MeetingRepo {
  const SELECT = { id: true, rtId: true, title: true, heldAt: true, notesText: true, attachmentPath: true } as const;
  const map = (m: { id: string; rtId: string; title: string; heldAt: Date; notesText: string; attachmentPath: string | null }): MeetingRecord => m;
  return {
    async searchByRt(rtId, q, page, pageSize): Promise<Paginated<MeetingRecord>> {
      const where: Prisma.MeetingArchiveWhereInput = {
        rtId,
        ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { notesText: { contains: q, mode: 'insensitive' } }] } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.meetingArchive.findMany({ where, select: SELECT, orderBy: { heldAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.meetingArchive.count({ where }),
      ]);
      return { items: items.map(map), total };
    },
    async getById(id) {
      const m = await prisma.meetingArchive.findUnique({ where: { id }, select: SELECT });
      return m ? map(m) : null;
    },
  };
}

// ---- Complaint ----
export function createComplaintRepo(prisma: PrismaClient): ComplaintRepo {
  const mapC = (c: {
    id: string; rtId: string; category: string; title: string; description: string; isAnonymous: boolean;
    reporterId: string; status: string; targetHours: number; targetDueAt: Date; resolvedAt: Date | null; createdAt: Date;
    _count?: { upvotes: number };
  }): ComplaintRecord => ({
    id: c.id, rtId: c.rtId, category: c.category as ComplaintCategory, title: c.title, description: c.description,
    isAnonymous: c.isAnonymous, reporterId: c.reporterId, status: c.status as ComplaintStatus,
    targetHours: c.targetHours, targetDueAt: c.targetDueAt, resolvedAt: c.resolvedAt, createdAt: c.createdAt,
    upvotes: c._count?.upvotes ?? 0,
  });
  return {
    async create(input) {
      const createdAt = new Date();
      const c = await prisma.complaint.create({
        data: {
          rtId: input.rtId, category: input.category as PCat, title: input.title, description: input.description,
          isAnonymous: input.isAnonymous, reporterId: input.reporterId, targetHours: input.targetHours,
          targetDueAt: new Date(createdAt.getTime() + input.targetHours * 3_600_000), createdAt,
        },
        include: { _count: { select: { upvotes: true } } },
      });
      return mapC(c);
    },
    async listByRt(rtId, category, page, pageSize): Promise<Paginated<ComplaintRecord>> {
      const where = { rtId, ...(category ? { category: category as PCat } : {}) };
      const [items, total] = await Promise.all([
        prisma.complaint.findMany({ where, include: { _count: { select: { upvotes: true } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.complaint.count({ where }),
      ]);
      return { items: items.map(mapC), total };
    },
    async getById(id) {
      const c = await prisma.complaint.findUnique({ where: { id }, include: { _count: { select: { upvotes: true } } } });
      return c ? mapC(c) : null;
    },
    async upvote(complaintId, userId) {
      try {
        await prisma.complaintUpvote.create({ data: { complaintId, userId } });
        return true;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return false;
        throw e;
      }
    },
    async setStatus(id, status, resolvedAt) {
      await prisma.complaint.update({ where: { id }, data: { status: status as PCStat, resolvedAt } });
    },
  };
}

// ---- Letter ----
export function createLetterRepo(prisma: PrismaClient): LetterRepo {
  const SELECT = { id: true, userId: true, type: true, purpose: true, status: true, code: true, hash: true, createdAt: true } as const;
  const map = (l: { id: string; userId: string; type: string; purpose: string; status: string; code: string; hash: string | null; createdAt: Date }): LetterRecord =>
    ({ ...l, type: l.type as LetterType, status: l.status as LetterRecord['status'] });
  return {
    async create(input) {
      const l = await prisma.letterRequest.create({ data: { userId: input.userId, type: input.type as PLType, purpose: input.purpose, code: input.code }, select: SELECT });
      return map(l);
    },
    async listByUser(userId, page, pageSize): Promise<Paginated<LetterRecord>> {
      const where = { userId };
      const [items, total] = await Promise.all([
        prisma.letterRequest.findMany({ where, select: SELECT, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
        prisma.letterRequest.count({ where }),
      ]);
      return { items: items.map(map), total };
    },
    async getById(id) {
      const l = await prisma.letterRequest.findUnique({ where: { id }, select: SELECT });
      return l ? map(l) : null;
    },
    async getByCode(code) {
      const l = await prisma.letterRequest.findUnique({ where: { code }, include: { user: { select: { rtId: true, fullName: true } } } });
      return l ? { ...map(l), userRtId: l.user.rtId, fullName: l.user.fullName } : null;
    },
    async approve(id, approvedById, hash) {
      const l = await prisma.letterRequest.update({ where: { id }, data: { status: PLStat.DISETUJUI, approvedById, approvedAt: new Date(), hash }, select: SELECT });
      return map(l);
    },
    async reject(id, approvedById) {
      await prisma.letterRequest.update({ where: { id }, data: { status: PLStat.DITOLAK, approvedById, approvedAt: new Date() } });
    },
  };
}

// ---- Transparency ----
export function createTransparencyRepo(prisma: PrismaClient): TransparencyRepo {
  return {
    async publicSummary() {
      const rts = await prisma.rT.findMany({ select: { number: true, pockets: { select: { type: true, balance: true } } }, orderBy: { number: 'asc' } });
      return rts.map((rt) => {
        const pockets: Record<PocketType, bigint> & { total: bigint } = { OPERASIONAL: 0n, SOSIAL_KEMATIAN: 0n, PEMBANGUNAN: 0n, DARURAT: 0n, total: 0n };
        for (const p of rt.pockets) { pockets[p.type as PocketType] = p.balance; pockets.total += p.balance; }
        return { rtNumber: rt.number, pockets };
      });
    },
  };
}
