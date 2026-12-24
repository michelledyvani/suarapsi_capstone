import { AppError } from '../middleware/error.js';
import type { UserRepo, Paginated } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type { AuthUser, UserRecord } from '../types/domain.js';

export interface PendingWarga {
  id: string;
  email: string;
  fullName: string;
  rtId: string | null;
}

export interface UserAdminService {
  listPending(ketua: AuthUser, page: number, pageSize: number): Promise<Paginated<PendingWarga>>;
  verifyWarga(
    ketua: AuthUser,
    targetId: string,
    data: { houseCode?: string; block?: string },
  ): Promise<UserRecord>;
  rejectWarga(ketua: AuthUser, targetId: string, reason: string): Promise<{ id: string }>;
}

export function makeUserAdminService(userRepo: UserRepo, audit: AuditService): UserAdminService {
  /** Pastikan Ketua RT hanya menyentuh warga di RT-nya (cegah IDOR lintas RT). */
  async function assertSameRt(ketua: AuthUser, targetId: string): Promise<UserRecord> {
    if (!ketua.rtId) throw new AppError(403, 'AKSES', 'Akun ini tidak terhubung ke RT manapun.');
    const target = await userRepo.findById(targetId);
    // Jawaban sama (404) baik saat tidak ada maupun beda RT -> tidak membocorkan keberadaan data.
    if (!target || target.rtId !== ketua.rtId) {
      throw new AppError(404, 'TIDAK_DITEMUKAN', 'Data warga tidak ditemukan di RT Anda.');
    }
    return target;
  }

  return {
    async listPending(ketua, page, pageSize) {
      if (!ketua.rtId) throw new AppError(403, 'AKSES', 'Akun ini tidak terhubung ke RT manapun.');
      const res = await userRepo.listPendingByRt(ketua.rtId, page, pageSize);
      return {
        total: res.total,
        items: res.items.map((u) => ({ id: u.id, email: u.email, fullName: u.fullName, rtId: u.rtId })),
      };
    },

    async verifyWarga(ketua, targetId, data) {
      const target = await assertSameRt(ketua, targetId);
      if (target.status !== 'PENDING') {
        throw new AppError(409, 'STATUS', 'Warga ini sudah diproses sebelumnya.');
      }
      const updated = await userRepo.activate(target.id, {
        verifiedById: ketua.id,
        houseCode: data.houseCode,
        block: data.block,
      });
      await audit.append({
        actorId: ketua.id, action: 'user.verified', entity: 'User', entityId: target.id,
        rtId: ketua.rtId, payload: { houseCode: data.houseCode ?? null, block: data.block ?? null },
      });
      return updated;
    },

    async rejectWarga(ketua, targetId, reason) {
      const target = await assertSameRt(ketua, targetId);
      if (target.status !== 'PENDING') {
        throw new AppError(409, 'STATUS', 'Warga ini sudah diproses sebelumnya.');
      }
      await userRepo.reject(target.id, { reviewedById: ketua.id });
      await audit.append({
        actorId: ketua.id, action: 'user.rejected', entity: 'User', entityId: target.id,
        rtId: ketua.rtId, payload: { reason },
      });
      return { id: target.id };
    },
  };
}
