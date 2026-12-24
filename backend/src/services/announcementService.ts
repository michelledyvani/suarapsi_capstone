import { EventEmitter } from 'node:events';
import { AppError } from '../middleware/error.js';
import type { AnnouncementRepo } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type { AnnouncementLevel, AnnouncementRecord, AuthUser } from '../types/domain.js';

export interface AnnouncementService {
  list(u: AuthUser, page: number, size: number): Promise<unknown>;
  create(u: AuthUser, data: { level: AnnouncementLevel; title: string; body: string }): Promise<unknown>;
  markRead(u: AuthUser, id: string): Promise<unknown>;
  unread(u: AuthUser): Promise<{ unread: number }>;
  /** Berlangganan pengumuman baru untuk satu RT (dipakai SSE). */
  subscribe(rtId: string, cb: (a: AnnouncementRecord) => void): () => void;
}

const shareText = (a: AnnouncementRecord) => `*${a.level}* ${a.title}\n${a.body}`;

export function makeAnnouncementService(repo: AnnouncementRepo, audit: AuditService): AnnouncementService {
  const bus = new EventEmitter();
  bus.setMaxListeners(0);

  return {
    async list(u, page, size) {
      if (!u.rtId) return { items: [], total: 0, page, pageSize: size };
      const res = await repo.listByRt(u.rtId, page, size);
      return {
        total: res.total, page, pageSize: size,
        items: res.items.map((a) => ({
          id: a.id, level: a.level, title: a.title, body: a.body, createdAt: a.createdAt.toISOString(),
          waShareUrl: `https://wa.me/?text=${encodeURIComponent(shareText(a))}`,
        })),
      };
    },
    async create(u, data) {
      if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun tidak terhubung ke RT.');
      const a = await repo.create({ rtId: u.rtId, level: data.level, title: data.title, body: data.body, createdById: u.id });
      await audit.append({ actorId: u.id, action: 'announcement.created', entity: 'Announcement', entityId: a.id, rtId: u.rtId, payload: { level: a.level } });
      bus.emit(u.rtId, a); // dorong ke pelanggan SSE
      return { id: a.id, level: a.level, title: a.title };
    },
    async markRead(u, id) {
      const a = await repo.getById(id);
      if (!a || (u.role !== 'KETUA_RW' && a.rtId !== u.rtId)) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pengumuman tidak ditemukan.');
      await repo.markRead(id, u.id);
      return { ok: true };
    },
    async unread(u) {
      if (!u.rtId) return { unread: 0 };
      return { unread: await repo.unreadCount(u.rtId, u.id) };
    },
    subscribe(rtId, cb) {
      bus.on(rtId, cb);
      return () => bus.off(rtId, cb);
    },
  };
}
