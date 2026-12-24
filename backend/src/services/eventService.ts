import { AppError } from '../middleware/error.js';
import { generateAttendanceToken, verifyAttendanceToken } from '../lib/attendanceToken.js';
import type { EventRepo } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type { AuthUser, EventRecord, RsvpStatus } from '../types/domain.js';

export interface EventService {
  list(u: AuthUser, page: number, size: number): Promise<unknown>;
  detail(u: AuthUser, id: string): Promise<unknown>;
  create(u: AuthUser, data: { title: string; description: string; startsAt: string; location: string; quota?: number }): Promise<unknown>;
  rsvp(u: AuthUser, id: string, status: RsvpStatus, guests: number): Promise<unknown>;
  qrToken(u: AuthUser, id: string): Promise<unknown>;
  checkInQr(u: AuthUser, id: string, token: string): Promise<unknown>;
  manualCheckIn(u: AuthUser, id: string, userId: string): Promise<unknown>;
  attendance(u: AuthUser, id: string, page: number, size: number): Promise<unknown>;
}

export function makeEventService(repo: EventRepo, audit: AuditService): EventService {
  async function loadInScope(u: AuthUser, id: string): Promise<EventRecord> {
    const e = await repo.getById(id);
    if (!e) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Kegiatan tidak ditemukan.');
    if (u.role !== 'KETUA_RW' && e.rtId !== u.rtId) throw new AppError(403, 'AKSES', 'Kegiatan ini bukan di RT Anda.');
    return e;
  }
  const view = (e: EventRecord) => ({ id: e.id, title: e.title, description: e.description, startsAt: e.startsAt.toISOString(), location: e.location, quota: e.quota });

  return {
    async list(u, page, size) {
      if (!u.rtId) return { items: [], total: 0, page, pageSize: size };
      const res = await repo.listByRt(u.rtId, page, size);
      return { total: res.total, page, pageSize: size, items: res.items.map(view) };
    },
    async detail(u, id) {
      const e = await loadInScope(u, id);
      const [hadir, guests, att] = await Promise.all([repo.rsvpCount(id, 'HADIR'), repo.guestsSum(id), repo.attendanceCount(id)]);
      const estimasiLogistik = Math.ceil((hadir + guests) * 1.15);
      return { ...view(e), rsvpHadir: hadir, tamu: guests, estimasiLogistik, hadirTercatat: att };
    },
    async create(u, data) {
      if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun tidak terhubung ke RT.');
      const e = await repo.create({ rtId: u.rtId, title: data.title, description: data.description, startsAt: new Date(data.startsAt), location: data.location, quota: data.quota ?? null, createdById: u.id });
      await audit.append({ actorId: u.id, action: 'event.created', entity: 'Event', entityId: e.id, rtId: u.rtId, payload: { quota: e.quota } });
      return view(e);
    },
    async rsvp(u, id, status, guests) {
      const e = await loadInScope(u, id);
      if (status === 'HADIR' && e.quota != null) {
        const current = await repo.rsvpCount(id, 'HADIR');
        // perkiraan: tolak bila kuota sudah penuh (toleransi: user yang sudah HADIR tidak menambah).
        if (current >= e.quota) throw new AppError(409, 'KUOTA_PENUH', 'Maaf, kuota kehadiran sudah penuh.');
      }
      await repo.upsertRsvp(id, u.id, status, status === 'HADIR' ? guests : 0);
      return { message: 'RSVP tersimpan.', status };
    },
    async qrToken(u, id) {
      await loadInScope(u, id);
      const { token, expiresInMs } = generateAttendanceToken(id);
      return { token, berlakuDetik: Math.round(expiresInMs / 1000) };
    },
    async checkInQr(u, id, token) {
      await loadInScope(u, id);
      if (!verifyAttendanceToken(id, token)) throw new AppError(400, 'QR_TIDAK_VALID', 'Kode QR tidak valid atau sudah kedaluwarsa. Mohon pindai ulang.');
      const ok = await repo.checkIn(id, u.id, 'QR');
      if (!ok) throw new AppError(409, 'SUDAH_HADIR', 'Anda sudah tercatat hadir.');
      await audit.append({ actorId: u.id, action: 'attendance.checkin', entity: 'EventAttendance', entityId: id, rtId: u.rtId, payload: { method: 'QR' } });
      return { message: 'Kehadiran tercatat. Terima kasih!' };
    },
    async manualCheckIn(u, id, userId) {
      await loadInScope(u, id);
      const ok = await repo.checkIn(id, userId, 'MANUAL');
      if (!ok) throw new AppError(409, 'SUDAH_HADIR', 'Warga ini sudah tercatat hadir.');
      await audit.append({ actorId: u.id, action: 'attendance.checkin', entity: 'EventAttendance', entityId: id, rtId: u.rtId, payload: { method: 'MANUAL', userId } });
      return { message: 'Kehadiran manual tercatat.' };
    },
    async attendance(u, id, page, size) {
      await loadInScope(u, id);
      const res = await repo.listAttendance(id, page, size);
      return { total: res.total, page, pageSize: size, items: res.items.map((a) => ({ userId: a.userId, method: a.method, checkedInAt: a.checkedInAt.toISOString() })) };
    },
  };
}
