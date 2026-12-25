import { AppError } from '../middleware/error.js';
import { verifyPassword, hashPassword } from '../lib/password.js';
import { generateSecret, otpauthURL, verifyTotp } from '../lib/totp.js';
import type { AccountRepo, UserRepo, RefreshTokenRepo } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type { AuthUser } from '../types/domain.js';

export interface AccountService {
  myBiodata(u: AuthUser): Promise<unknown>;
  submitCorrection(u: AuthUser, field: string, oldValue: string, newValue: string): Promise<unknown>;
  listCorrections(u: AuthUser, page: number, size: number): Promise<unknown>;
  decideCorrection(u: AuthUser, id: string, decision: 'DISETUJUI' | 'DITOLAK'): Promise<unknown>;
  revealNik(u: AuthUser, targetId: string, password: string): Promise<{ nik: string }>;
  pseudonymize(u: AuthUser, targetId: string): Promise<{ id: string }>;
  mfaStatus(u: AuthUser): Promise<{ enabled: boolean }>;
  mfaSetup(u: AuthUser): Promise<{ secret: string; otpauthUrl: string }>;
  mfaEnable(u: AuthUser, code: string): Promise<{ enabled: boolean }>;
  mfaDisable(u: AuthUser, password: string): Promise<{ enabled: boolean }>;
  changePassword(u: AuthUser, currentPassword: string, newPassword: string): Promise<{ message: string }>;
}

export function makeAccountService(accountRepo: AccountRepo, userRepo: UserRepo, refreshRepo: RefreshTokenRepo, audit: AuditService): AccountService {
  async function assertSameRt(u: AuthUser, targetId: string) {
    if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun tidak terhubung ke RT.');
    const target = await userRepo.findById(targetId);
    if (!target || target.rtId !== u.rtId) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Warga tidak ditemukan di RT Anda.');
    return target;
  }
  return {
    async myBiodata(u) {
      const bio = await accountRepo.getBiodata(u.id);
      if (!bio) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Data tidak ditemukan.');
      return bio;
    },
    async submitCorrection(u, field, oldValue, newValue) {
      const c = await accountRepo.submitCorrection({ userId: u.id, field, oldValue, newValue });
      await audit.append({ actorId: u.id, action: 'biodata.correction_submitted', entity: 'BiodataCorrection', entityId: c.id, rtId: u.rtId, payload: { field } });
      return { id: c.id, status: c.status, message: 'Usulan koreksi dikirim, menunggu persetujuan Ketua RT.' };
    },
    async listCorrections(u, page, size) {
      if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun tidak terhubung ke RT.');
      const res = await accountRepo.listPendingCorrectionsByRt(u.rtId, page, size);
      return { total: res.total, page, pageSize: size, items: res.items };
    },
    async decideCorrection(u, id, decision) {
      const c = await accountRepo.getCorrection(id);
      if (!c || c.userRtId !== u.rtId) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Usulan koreksi tidak ditemukan.');
      if (c.status !== 'DIAJUKAN') throw new AppError(409, 'STATUS', 'Usulan sudah diproses.');
      await accountRepo.decideCorrection(id, decision);
      await audit.append({ actorId: u.id, action: 'biodata.correction_decided', entity: 'BiodataCorrection', entityId: id, rtId: u.rtId, payload: { decision, field: c.field } });
      return { id, decision, message: decision === 'DISETUJUI' ? 'Koreksi disetujui.' : 'Koreksi ditolak.' };
    },
    async revealNik(u, targetId, password) {
      const ketua = await userRepo.findById(u.id);
      if (!ketua || !(await verifyPassword(ketua.passwordHash, password))) {
        throw new AppError(401, 'SANDI', 'Kata sandi salah. Untuk membuka NIK, masukkan kata sandi Anda lagi.');
      }
      await assertSameRt(u, targetId);
      const nik = await accountRepo.revealNik(targetId);
      if (!nik) throw new AppError(404, 'TIDAK_DITEMUKAN', 'NIK tidak tersedia.');
      await audit.append({ actorId: u.id, action: 'nik.revealed', entity: 'User', entityId: targetId, rtId: u.rtId, payload: {} });
      return { nik };
    },
    async pseudonymize(u, targetId) {
      await assertSameRt(u, targetId);
      await accountRepo.pseudonymize(targetId);
      await audit.append({ actorId: u.id, action: 'user.pseudonymized', entity: 'User', entityId: targetId, rtId: u.rtId, payload: {} });
      return { id: targetId };
    },

    async mfaStatus(u) {
      const me = await userRepo.findById(u.id);
      return { enabled: !!me?.mfaEnabled };
    },
    // Buat secret baru (belum aktif) dan kembalikan otpauth URL untuk QR.
    async mfaSetup(u) {
      const secret = generateSecret();
      await userRepo.updateMfa(u.id, { secret, enabled: false });
      const me = await userRepo.findById(u.id);
      await audit.append({ actorId: u.id, action: 'mfa.setup', entity: 'User', entityId: u.id, rtId: u.rtId, payload: {} });
      return { secret, otpauthUrl: otpauthURL(secret, me?.email ?? u.id) };
    },
    // Aktifkan MFA setelah pengguna membuktikan punya kode valid.
    async mfaEnable(u, code) {
      const me = await userRepo.findById(u.id);
      if (!me?.mfaSecret) throw new AppError(400, 'MFA_BELUM_SIAP', 'Mulai penyiapan MFA terlebih dahulu.');
      if (!verifyTotp(me.mfaSecret, code)) throw new AppError(401, 'MFA_SALAH', 'Kode verifikasi salah atau kedaluwarsa.');
      await userRepo.updateMfa(u.id, { enabled: true });
      await audit.append({ actorId: u.id, action: 'mfa.enabled', entity: 'User', entityId: u.id, rtId: u.rtId, payload: {} });
      return { enabled: true };
    },
    // Nonaktifkan MFA; wajib verifikasi kata sandi (anti penyalahgunaan sesi).
    async mfaDisable(u, password) {
      const me = await userRepo.findById(u.id);
      if (!me || !(await verifyPassword(me.passwordHash, password))) {
        throw new AppError(401, 'SANDI', 'Kata sandi salah.');
      }
      await userRepo.updateMfa(u.id, { enabled: false, secret: null });
      await audit.append({ actorId: u.id, action: 'mfa.disabled', entity: 'User', entityId: u.id, rtId: u.rtId, payload: {} });
      return { enabled: false };
    },
    // Ganti kata sandi sendiri: wajib buktikan kata sandi lama, lalu CABUT semua
    // sesi (refresh token) agar sesi lama/curian tak bisa dipakai lagi; dicatat ke audit.
    async changePassword(u, currentPassword, newPassword) {
      const me = await userRepo.findById(u.id);
      if (!me || !(await verifyPassword(me.passwordHash, currentPassword))) {
        throw new AppError(401, 'SANDI', 'Kata sandi lama salah.');
      }
      if (await verifyPassword(me.passwordHash, newPassword)) {
        throw new AppError(400, 'SANDI_SAMA', 'Kata sandi baru harus berbeda dari yang lama.');
      }
      const newHash = await hashPassword(newPassword);
      await userRepo.updatePassword(u.id, newHash);
      await refreshRepo.revokeAllForUser(u.id); // paksa login ulang di semua perangkat
      await audit.append({ actorId: u.id, action: 'password.changed', entity: 'User', entityId: u.id, rtId: u.rtId, payload: {} });
      return { message: 'Kata sandi berhasil diubah. Silakan masuk kembali.' };
    },
  };
}
