import { createHash, randomUUID } from 'node:crypto';
import { AppError } from '../middleware/error.js';
import { buildLetterPdf } from '../lib/pdf.js';
import { qrMatrix } from '../lib/qr.js';
import type {
  ComplaintRepo, LetterRepo, MeetingRepo, TransparencyRepo, UserRepo,
} from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type {
  AuthUser, ComplaintCategory, ComplaintRecord, LetterRecord, LetterType,
} from '../types/domain.js';

const isAdmin = (u: AuthUser) => u.role === 'PENGURUS' || u.role === 'KETUA_RT';
const nnum = (v: bigint) => Number(v);

export interface CommunityService {
  // arsip
  searchMeetings(u: AuthUser, q: string | undefined, page: number, size: number): Promise<unknown>;
  meetingAttachment(u: AuthUser, id: string): Promise<{ path: string }>;
  // aduan
  createComplaint(u: AuthUser, d: { category: ComplaintCategory; title: string; description: string; isAnonymous: boolean; targetHours: number }): Promise<unknown>;
  listComplaints(u: AuthUser, category: ComplaintCategory | undefined, page: number, size: number): Promise<unknown>;
  upvote(u: AuthUser, id: string): Promise<unknown>;
  setComplaintStatus(u: AuthUser, id: string, status: ComplaintRecord['status']): Promise<unknown>;
  // surat
  requestLetter(u: AuthUser, d: { type: LetterType; purpose: string }): Promise<unknown>;
  listMyLetters(u: AuthUser, page: number, size: number): Promise<unknown>;
  approveLetter(u: AuthUser, id: string): Promise<unknown>;
  rejectLetter(u: AuthUser, id: string): Promise<unknown>;
  letterPdf(u: AuthUser, id: string): Promise<{ buffer: Buffer; checksum: string; filename: string }>;
  verifyLetter(code: string): Promise<unknown>;
  // transparansi (publik)
  transparency(): Promise<unknown>;
}

export function makeCommunityService(
  meetingRepo: MeetingRepo, complaintRepo: ComplaintRepo, letterRepo: LetterRepo,
  transparencyRepo: TransparencyRepo, userRepo: UserRepo, audit: AuditService,
): CommunityService {
  function requireRt(u: AuthUser): string {
    if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun tidak terhubung ke RT.');
    return u.rtId;
  }

  /** Bangun PDF surat secara deterministik (agar hash stabil). */
  function renderLetterPdf(l: LetterRecord, fullName: string): Buffer {
    const lines = [
      `Nomor/Kode: ${l.code}`,
      `Jenis Surat: ${l.type}`,
      `Nama: ${fullName}`,
      `Keperluan: ${l.purpose}`,
      '',
      'Keaslian surat dapat diperiksa dengan memindai QR di kanan atau',
      `membuka: /verifikasi-surat/${l.code}`,
      '',
      'Catatan: QR & hash SHA-256 untuk verifikasi keaslian,',
      'bukan tanda tangan elektronik tersertifikasi.',
    ];
    return buildLetterPdf('Surat Keterangan RT/RW', lines, qrMatrix(`/verifikasi-surat/${l.code}`));
  }

  return {
    async searchMeetings(u, q, page, size) {
      const res = await meetingRepo.searchByRt(requireRt(u), q, page, size);
      return { total: res.total, page, pageSize: size, items: res.items.map((m) => ({ id: m.id, title: m.title, heldAt: m.heldAt.toISOString(), notesText: m.notesText, hasAttachment: !!m.attachmentPath })) };
    },
    async meetingAttachment(u, id) {
      const m = await meetingRepo.getById(id);
      if (!m || (u.role !== 'KETUA_RW' && m.rtId !== requireRt(u))) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Notulen tidak ditemukan.');
      if (!m.attachmentPath) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Tidak ada lampiran.');
      return { path: m.attachmentPath };
    },

    async createComplaint(u, d) {
      const rtId = requireRt(u);
      if (d.targetHours !== 24 && d.targetHours !== 48 && d.targetHours !== 72) {
        throw new AppError(400, 'VALIDASI', 'Target penyelesaian harus 24, 48, atau 72 jam.');
      }
      const c = await complaintRepo.create({ rtId, reporterId: u.id, ...d });
      await audit.append({ actorId: u.id, action: 'complaint.created', entity: 'Complaint', entityId: c.id, rtId, payload: { category: c.category, isAnonymous: c.isAnonymous } });
      return { id: c.id, status: c.status, targetDueAt: c.targetDueAt.toISOString() };
    },
    async listComplaints(u, category, page, size) {
      const rtId = requireRt(u);
      const res = await complaintRepo.listByRt(rtId, category, page, size);
      const viewerIsAdmin = isAdmin(u);
      const items = await Promise.all(res.items.map(async (c) => {
        const canSeeIdentity = viewerIsAdmin || c.reporterId === u.id || !c.isAnonymous;
        let pelapor: string | null = null;
        if (canSeeIdentity) pelapor = (await userRepo.findById(c.reporterId))?.fullName ?? null;
        const late = c.resolvedAt ? c.resolvedAt > c.targetDueAt : new Date() > c.targetDueAt;
        return {
          id: c.id, category: c.category, title: c.title, description: c.description,
          anonim: c.isAnonymous, pelapor: c.isAnonymous && !canSeeIdentity ? 'Anonim' : pelapor,
          status: c.status, targetHours: c.targetHours, targetDueAt: c.targetDueAt.toISOString(),
          tepatWaktu: c.status === 'SELESAI' ? !late : null, terlambat: late, upvotes: c.upvotes,
        };
      }));
      return { total: res.total, page, pageSize: size, items };
    },
    async upvote(u, id) {
      const c = await complaintRepo.getById(id);
      if (!c || c.rtId !== requireRt(u)) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Aduan tidak ditemukan.');
      const ok = await complaintRepo.upvote(id, u.id);
      if (!ok) throw new AppError(409, 'SUDAH_UPVOTE', 'Anda sudah memberi dukungan pada aduan ini.');
      return { message: 'Dukungan tercatat.' };
    },
    async setComplaintStatus(u, id, status) {
      const c = await complaintRepo.getById(id);
      if (!c || c.rtId !== requireRt(u)) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Aduan tidak ditemukan.');
      await complaintRepo.setStatus(id, status, status === 'SELESAI' ? new Date() : null);
      await audit.append({ actorId: u.id, action: 'complaint.status', entity: 'Complaint', entityId: id, rtId: c.rtId, payload: { status } });
      return { id, status };
    },

    async requestLetter(u, d) {
      const code = `SRT-${randomUUID().slice(0, 8).toUpperCase()}`;
      const l = await letterRepo.create({ userId: u.id, type: d.type, purpose: d.purpose, code });
      await audit.append({ actorId: u.id, action: 'letter.requested', entity: 'LetterRequest', entityId: l.id, rtId: u.rtId, payload: { type: d.type } });
      return { id: l.id, code: l.code, status: l.status };
    },
    async listMyLetters(u, page, size) {
      const res = await letterRepo.listByUser(u.id, page, size);
      return { total: res.total, page, pageSize: size, items: res.items.map((l) => ({ id: l.id, type: l.type, purpose: l.purpose, status: l.status, code: l.code })) };
    },
    async approveLetter(u, id) {
      const l = await letterRepo.getById(id);
      if (!l) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Permohonan surat tidak ditemukan.');
      const requester = await userRepo.findById(l.userId);
      if (!requester || requester.rtId !== u.rtId) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Permohonan surat tidak ditemukan di RT Anda.');
      const pdf = renderLetterPdf(l, requester.fullName);
      const hash = createHash('sha256').update(pdf).digest('hex');
      const updated = await letterRepo.approve(id, u.id, hash);
      await audit.append({ actorId: u.id, action: 'letter.approved', entity: 'LetterRequest', entityId: id, rtId: u.rtId, payload: { type: l.type } });
      return { id, code: updated.code, status: updated.status, hash };
    },
    async rejectLetter(u, id) {
      const l = await letterRepo.getById(id);
      if (!l) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Permohonan surat tidak ditemukan.');
      const requester = await userRepo.findById(l.userId);
      if (!requester || requester.rtId !== u.rtId) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Permohonan tidak ditemukan di RT Anda.');
      await letterRepo.reject(id, u.id);
      return { id, status: 'DITOLAK' };
    },
    async letterPdf(u, id) {
      const l = await letterRepo.getById(id);
      if (!l) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Surat tidak ditemukan.');
      const requester = await userRepo.findById(l.userId);
      const canAccess = l.userId === u.id || (isAdmin(u) && requester?.rtId === u.rtId) || u.role === 'KETUA_RW';
      if (!canAccess) throw new AppError(403, 'AKSES', 'Anda tidak berhak membuka surat ini.');
      if (l.status !== 'DISETUJUI' && l.status !== 'SELESAI') throw new AppError(409, 'BELUM_DISETUJUI', 'Surat belum disetujui.');
      const pdf = renderLetterPdf(l, requester?.fullName ?? '-');
      const checksum = createHash('sha256').update(pdf).digest('hex');
      return { buffer: pdf, checksum, filename: `surat-${l.code}.pdf` };
    },
    async verifyLetter(code) {
      const l = await letterRepo.getByCode(code);
      if (!l || (l.status !== 'DISETUJUI' && l.status !== 'SELESAI')) {
        return { valid: false, message: 'Surat tidak ditemukan atau belum disahkan.' };
      }
      return { valid: true, code: l.code, jenis: l.type, atasNama: l.fullName, status: l.status, hashSHA256: l.hash,
        catatan: 'Cocokkan hash ini dengan berkas PDF untuk memastikan keaslian.' };
    },

    async transparency() {
      const rows = await transparencyRepo.publicSummary();
      let total = 0;
      const perRt = rows.map((r) => {
        const kas = { OPERASIONAL: nnum(r.pockets.OPERASIONAL), SOSIAL_KEMATIAN: nnum(r.pockets.SOSIAL_KEMATIAN), PEMBANGUNAN: nnum(r.pockets.PEMBANGUNAN), DARURAT: nnum(r.pockets.DARURAT), total: nnum(r.pockets.total) };
        total += kas.total;
        return { rt: r.rtNumber, kas };
      });
      return { catatan: 'Data kas publik tanpa informasi pribadi warga.', totalSaldoRW: total, perRt };
    },
  };
}
