import { AppError } from '../middleware/error.js';
import { DUES_STATUS_LABEL } from '../config/dues.js';
import type { BillFilter, FinanceRepo, Paginated } from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type {
  AuthUser,
  BillRecord,
  MutationRecord,
  PaymentMethod,
  PocketRecord,
  PocketType,
  ProofRecord,
} from '../types/domain.js';

const n = (v: bigint) => Number(v);

const billView = (b: BillRecord) => ({
  id: b.id,
  pos: b.pos,
  period: b.period,
  amount: n(b.amount),
  dueDate: b.dueDate.toISOString(),
  status: b.status,
  statusLabel: DUES_STATUS_LABEL[b.status] ?? b.status,
  paidAt: b.paidAt?.toISOString() ?? null,
});
const mutationView = (m: MutationRecord) => ({
  id: m.id, pocketId: m.pocketId, direction: m.direction, amount: n(m.amount),
  balanceAfter: n(m.balanceAfter), description: m.description, category: m.category,
  occurredAt: m.occurredAt.toISOString(), createdById: m.createdById,
});
const pocketView = (p: PocketRecord) => ({ id: p.id, type: p.type, balance: n(p.balance) });
const page = <T, V>(res: Paginated<T>, map: (t: T) => V) => ({ items: res.items.map(map), total: res.total });

export interface FinanceService {
  listMyBills(u: AuthUser, f: BillFilter, page: number, size: number): Promise<unknown>;
  submitProof(u: AuthUser, billId: string, data: { method: PaymentMethod; filePath: string; fileMime: string; fileData?: Buffer }): Promise<unknown>;
  getProofFile(u: AuthUser, proofId: string): Promise<{ data: Buffer; mime: string }>;
  generateBills(u: AuthUser, period: string): Promise<{ created: number; period: string }>;
  listRtBills(u: AuthUser, f: BillFilter, page: number, size: number): Promise<unknown>;
  listPendingProofs(u: AuthUser, page: number, size: number): Promise<unknown>;
  verifyProof(u: AuthUser, proofId: string, decision: 'APPROVE' | 'REJECT', reason?: string): Promise<unknown>;
  listPockets(u: AuthUser): Promise<unknown>;
  createExpense(u: AuthUser, data: { pocketType: PocketType; amount: number; description: string; category?: string }): Promise<unknown>;
  listMutations(u: AuthUser, pocketType: PocketType | undefined, page: number, size: number): Promise<unknown>;
}

function requireRt(u: AuthUser): string {
  if (!u.rtId) throw new AppError(403, 'AKSES', 'Akun ini tidak terhubung ke RT manapun.');
  return u.rtId;
}

export function makeFinanceService(repo: FinanceRepo, audit: AuditService): FinanceService {
  async function loadOwnProof(u: AuthUser, proofId: string): Promise<ProofRecord> {
    const proof = await repo.getProofById(proofId);
    if (!proof) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Bukti bayar tidak ditemukan.');
    return proof;
  }

  return {
    async listMyBills(u, f, p, size) {
      return { ...page(await repo.listBillsForUser(u.id, f, p, size), billView), page: p, pageSize: size };
    },

    async submitProof(u, billId, data) {
      const bill = await repo.getBillById(billId);
      if (!bill || bill.userId !== u.id) {
        throw new AppError(404, 'TIDAK_DITEMUKAN', 'Tagihan tidak ditemukan.');
      }
      if (bill.status === 'LUNAS') throw new AppError(409, 'SUDAH_LUNAS', 'Tagihan ini sudah lunas.');
      if (bill.status === 'MENUNGGU_VERIFIKASI') {
        throw new AppError(409, 'SEDANG_DICEK', 'Bukti bayar sebelumnya masih diperiksa pengurus.');
      }
      const proof = await repo.createProof({
        billId: bill.id, userId: u.id, method: data.method, amount: bill.amount,
        filePath: data.filePath, fileMime: data.fileMime, fileData: data.fileData ?? null,
      });
      await audit.append({
        actorId: u.id, action: 'payment.proof_submitted', entity: 'DuesPaymentProof',
        entityId: proof.id, rtId: bill.userRtId, payload: { billId: bill.id, method: data.method },
      });
      return { id: proof.id, status: proof.status, message: 'Bukti bayar terkirim. Mohon tunggu pengecekan pengurus.' };
    },

    async getProofFile(u, proofId) {
      const proof = await loadOwnProof(u, proofId);
      const isOwner = proof.userId === u.id;
      const isRtAdmin = (u.role === 'PENGURUS' || u.role === 'KETUA_RT') && proof.userRtId === u.rtId;
      const isRw = u.role === 'KETUA_RW';
      if (!isOwner && !isRtAdmin && !isRw) {
        throw new AppError(403, 'AKSES', 'Anda tidak berhak membuka berkas ini.');
      }
      const file = await repo.getProofBytes(proofId);
      if (!file) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Berkas tidak ditemukan.');
      return { data: file.fileData, mime: file.fileMime || proof.fileMime };
    },

    async generateBills(u, period) {
      const rtId = requireRt(u);
      const [y, m] = period.split('-').map(Number);
      const dueDate = new Date(Date.UTC(y!, m! - 1, 10));
      const res = await repo.generateBills(rtId, period, dueDate);
      await audit.append({
        actorId: u.id, action: 'dues.generated', entity: 'DuesBill', entityId: null,
        rtId, payload: { period, created: res.created },
      });
      return { created: res.created, period };
    },

    async listRtBills(u, f, p, size) {
      const rtId = requireRt(u);
      return { ...page(await repo.listBillsByRt(rtId, f, p, size), billView), page: p, pageSize: size };
    },

    async listPendingProofs(u, p, size) {
      const rtId = requireRt(u);
      const res = await repo.listPendingProofsByRt(rtId, p, size);
      return {
        total: res.total, page: p, pageSize: size,
        items: res.items.map((x) => ({ id: x.id, billId: x.billId, method: x.method, amount: n(x.amount), status: x.status })),
      };
    },

    async verifyProof(u, proofId, decision, reason) {
      const rtId = requireRt(u);
      const proof = await loadOwnProof(u, proofId);
      if (proof.userRtId !== rtId) {
        throw new AppError(404, 'TIDAK_DITEMUKAN', 'Bukti bayar tidak ditemukan di RT Anda.');
      }
      if (decision === 'APPROVE') {
        const res = await repo.approveProof(proofId, u.id);
        if (!res.applied) throw new AppError(409, 'SUDAH_DIPROSES', 'Bukti ini sudah diproses sebelumnya.');
        await audit.append({
          actorId: u.id, action: 'payment.verified', entity: 'DuesPaymentProof', entityId: proofId,
          rtId, payload: { billId: res.billId, amount: n(res.mutation.amount) },
        });
        return { message: 'Pembayaran disetujui.', mutation: mutationView(res.mutation) };
      }
      const res = await repo.rejectProof(proofId, u.id, reason ?? '');
      if (!res.applied) throw new AppError(409, 'SUDAH_DIPROSES', 'Bukti ini sudah diproses sebelumnya.');
      await audit.append({
        actorId: u.id, action: 'payment.rejected', entity: 'DuesPaymentProof', entityId: proofId,
        rtId, payload: { reason: reason ?? '' },
      });
      return { message: 'Bukti bayar ditolak.' };
    },

    async listPockets(u) {
      const rtId = requireRt(u);
      return { items: (await repo.listPocketsByRt(rtId)).map(pocketView) };
    },

    async createExpense(u, data) {
      const rtId = requireRt(u);
      const res = await repo.createExpense({
        rtId, pocketType: data.pocketType, amount: BigInt(Math.round(data.amount)),
        description: data.description, category: data.category ?? null,
        createdById: u.id, occurredAt: new Date(),
      });
      if (!res.ok) {
        if (res.reason === 'SALDO_KURANG') {
          throw new AppError(400, 'SALDO_KURANG', 'Saldo kantong tidak cukup untuk pengeluaran ini.');
        }
        throw new AppError(404, 'KANTONG', 'Kantong kas tidak ditemukan.');
      }
      await audit.append({
        actorId: u.id, action: 'cash.expense', entity: 'CashMutation', entityId: res.mutation.id,
        rtId, payload: { pocket: data.pocketType, amount: data.amount, category: data.category ?? null },
      });
      return { message: 'Pengeluaran kas dicatat.', mutation: mutationView(res.mutation) };
    },

    async listMutations(u, pocketType, p, size) {
      const rtId = requireRt(u);
      return { ...page(await repo.listMutationsByRt(rtId, pocketType, p, size), mutationView), page: p, pageSize: size };
    },
  };
}
