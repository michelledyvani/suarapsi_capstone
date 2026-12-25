import { randomUUID } from 'node:crypto';
import { GENESIS_HASH } from '../src/lib/audit.js';
import type {
  AuditRepo,
  CreatePendingUserInput,
  RefreshTokenRepo,
  RtRepo,
  UserRepo,
} from '../src/repositories/interfaces.js';
import type { Repos } from '../src/services/index.js';
import { DUES_DEFINITIONS, POS_TO_POCKET } from '../src/config/dues.js';
import { encrypt, decrypt } from '../src/lib/crypto.js';
import { maskNik, maskPhone } from '../src/lib/mask.js';
import type {
  AccountRepo, AnnouncementRepo, ComplaintRepo, CorrectionItem, DashboardExtraRepo,
  DashboardRepo, EventRepo, FinanceRepo, LetterRepo, MeetingRepo, TransparencyRepo,
} from '../src/repositories/interfaces.js';
import type {
  AuditRow,
  BillRecord,
  BlockBreakdownPoint,
  CashHistoryPoint,
  DuesPos,
  DuesStatus,
  MutationRecord,
  PaymentMethod,
  PocketRecord,
  PocketType,
  ProofRecord,
  RefreshTokenRecord,
  RtFinanceSummary,
  RtRecord,
  Role,
  UserRecord,
  UserStatus,
} from '../src/types/domain.js';

interface BillFull {
  id: string; userId: string; pos: DuesPos; period: string; amount: bigint;
  dueDate: Date; status: DuesStatus; paidAt: Date | null;
}
interface ProofFull {
  id: string; billId: string; userId: string; method: PaymentMethod; amount: bigint;
  filePath: string; fileMime: string; fileData?: Buffer | null; status: ProofStatusLite; verifiedById: string | null;
}
type ProofStatusLite = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';

export interface SeedUserInput {
  email: string;
  passwordHash: string;
  role: Role;
  status?: UserStatus;
  rtId: string | null;
  fullName?: string;
  block?: string | null;
  houseCode?: string | null;
  nikBlindIndex?: string;
  nik?: string;
  phone?: string;
}

export function createInMemoryRepos() {
  const rts = new Map<string, RtRecord>();
  const rtByCode = new Map<string, string>();
  const users = new Map<string, UserRecord>();
  const nikIndex = new Map<string, string>(); // blindIndex -> userId
  const tokens = new Map<string, RefreshTokenRecord>();
  const audit: AuditRow[] = [];
  // finance stores
  const bills = new Map<string, BillFull>();
  const proofs = new Map<string, ProofFull>();
  const pockets = new Map<string, PocketRecord>();
  const mutations: MutationRecord[] = [];
  // stage 5 stores
  const piiEnc = new Map<string, { nikEnc?: Buffer; phoneEnc?: Buffer }>();
  const corrections = new Map<string, { id: string; userId: string; field: string; oldValue: string; newValue: string; status: 'DIAJUKAN' | 'DISETUJUI' | 'DITOLAK'; createdAt: Date }>();
  const events = new Map<string, { id: string; rtId: string; title: string; description: string; startsAt: Date; location: string; quota: number | null }>();
  const rsvps = new Map<string, { eventId: string; userId: string; status: string; guests: number }>();
  const attendance = new Map<string, { id: string; eventId: string; userId: string; method: string; checkedInAt: Date }>();
  const announcements = new Map<string, { id: string; rtId: string; level: string; title: string; body: string; createdById: string; createdAt: Date }>();
  const reads = new Set<string>(); // `${annId}:${userId}`
  const meetings = new Map<string, { id: string; rtId: string; title: string; heldAt: Date; notesText: string; attachmentPath: string | null }>();
  const complaints = new Map<string, { id: string; rtId: string; category: string; title: string; description: string; isAnonymous: boolean; reporterId: string; status: string; targetHours: number; targetDueAt: Date; resolvedAt: Date | null; createdAt: Date }>();
  const upvotes = new Set<string>(); // `${complaintId}:${userId}`
  const letters = new Map<string, { id: string; userId: string; type: string; purpose: string; status: string; code: string; hash: string | null; createdAt: Date }>();

  // ---- preload helpers ----
  function addRt(number: number, joinCode: string): RtRecord {
    const rt: RtRecord = { id: randomUUID(), number, name: `RT ${String(number).padStart(2, '0')}` };
    rts.set(rt.id, rt);
    rtByCode.set(joinCode, rt.id);
    return rt;
  }
  function addUser(input: SeedUserInput): UserRecord {
    const u: UserRecord = {
      id: randomUUID(),
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      status: input.status ?? 'ACTIVE',
      rtId: input.rtId,
      fullName: input.fullName ?? 'Test User',
      block: input.block ?? null,
      houseCode: input.houseCode ?? null,
      failedLoginCount: 0,
      lockedUntil: null,
      mfaEnabled: false,
      mfaSecret: null,
    };
    users.set(u.id, u);
    if (input.nikBlindIndex) nikIndex.set(input.nikBlindIndex, u.id);
    if (input.nik || input.phone) {
      piiEnc.set(u.id, {
        ...(input.nik ? { nikEnc: encrypt(input.nik) } : {}),
        ...(input.phone ? { phoneEnc: encrypt(input.phone) } : {}),
      });
    }
    return u;
  }

  const userRepo: UserRepo = {
    async findByEmail(email) {
      for (const u of users.values()) if (u.email === email.toLowerCase()) return { ...u };
      return null;
    },
    async findById(id) {
      const u = users.get(id);
      return u ? { ...u } : null;
    },
    async findByNikBlindIndex(bi) {
      const id = nikIndex.get(bi);
      return id ? { ...users.get(id)! } : null;
    },
    async createPending(input: CreatePendingUserInput) {
      const u = addUser({
        email: input.email,
        passwordHash: input.passwordHash,
        role: 'WARGA',
        status: 'PENDING',
        rtId: input.rtId,
        fullName: input.fullName,
        nikBlindIndex: input.nikBlindIndex,
      });
      piiEnc.set(u.id, { nikEnc: Buffer.from(input.nikEnc), phoneEnc: Buffer.from(input.phoneEnc) });
      return u;
    },
    async recordLoginSuccess(id) {
      const u = users.get(id);
      if (u) { u.failedLoginCount = 0; u.lockedUntil = null; }
    },
    async recordLoginFailure(id, failedCount, lockedUntil) {
      const u = users.get(id);
      if (u) { u.failedLoginCount = failedCount; u.lockedUntil = lockedUntil; }
    },
    async activate(id, data) {
      const u = users.get(id)!;
      u.status = 'ACTIVE';
      if (data.houseCode) u.houseCode = data.houseCode;
      if (data.block) u.block = data.block;
      return { ...u };
    },
    async reject(id) {
      const u = users.get(id)!;
      u.status = 'ERASED';
      return { ...u };
    },
    async listPendingByRt(rtId, page, pageSize) {
      const all = [...users.values()].filter((u) => u.rtId === rtId && u.status === 'PENDING');
      const start = (page - 1) * pageSize;
      return { items: all.slice(start, start + pageSize).map((u) => ({ ...u })), total: all.length };
    },
    async updateMfa(id, data) {
      const u = users.get(id);
      if (!u) return;
      if (data.secret !== undefined) u.mfaSecret = data.secret;
      if (data.enabled !== undefined) u.mfaEnabled = data.enabled;
    },
    async updatePassword(id, passwordHash) {
      const u = users.get(id);
      if (u) u.passwordHash = passwordHash;
    },
  };

  const rtRepo: RtRepo = {
    async findByJoinCode(code) {
      const id = rtByCode.get(code);
      return id ? { ...rts.get(id)! } : null;
    },
    async findById(id) {
      const rt = rts.get(id);
      return rt ? { ...rt } : null;
    },
  };

  const refreshRepo: RefreshTokenRepo = {
    async create(input) {
      const rec: RefreshTokenRecord = {
        id: randomUUID(), userId: input.userId, tokenHash: input.tokenHash,
        familyId: input.familyId, expiresAt: input.expiresAt, revokedAt: null, replacedById: null,
      };
      tokens.set(rec.id, rec);
      return { ...rec };
    },
    async findByHash(tokenHash) {
      for (const t of tokens.values()) if (t.tokenHash === tokenHash) return { ...t };
      return null;
    },
    async markReplaced(id, replacedById) {
      const t = tokens.get(id);
      if (t) t.replacedById = replacedById;
    },
    async revoke(id) {
      const t = tokens.get(id);
      if (t && !t.revokedAt) t.revokedAt = new Date();
    },
    async revokeAllForUser(userId) {
      for (const t of tokens.values()) if (t.userId === userId && !t.revokedAt) t.revokedAt = new Date();
    },
    async revokeFamily(familyId) {
      for (const t of tokens.values()) if (t.familyId === familyId && !t.revokedAt) t.revokedAt = new Date();
    },
  };

  const auditRepo: AuditRepo = {
    async append(input, compute) {
      const seq = BigInt(audit.length + 1);
      const prevHash = audit.length ? audit[audit.length - 1]!.hash : GENESIS_HASH;
      const createdAt = new Date();
      const { id, hash } = compute(seq, prevHash, createdAt);
      const row: AuditRow = { id, seq, ...input, prevHash, hash, createdAt };
      audit.push(row);
      return { ...row };
    },
    async listOrdered(afterSeq, limit) {
      return audit.filter((r) => r.seq > afterSeq).slice(0, limit).map((r) => ({ ...r }));
    },
    async listRecent(page, pageSize) {
      const sorted = [...audit].sort((a, b) => (a.seq > b.seq ? -1 : 1));
      const start = (page - 1) * pageSize;
      return { items: sorted.slice(start, start + pageSize).map((r) => ({ ...r })), total: audit.length };
    },
    async count() {
      return audit.length;
    },
  };

  // ---- finance helpers ----
  function addPocket(rtId: string, type: PocketType, balance = 0n): PocketRecord {
    const p: PocketRecord = { id: randomUUID(), rtId, type, balance };
    pockets.set(p.id, p);
    return p;
  }
  function addBill(input: { userId: string; pos: DuesPos; period: string; amount: bigint; dueDate: Date; status?: DuesStatus }): BillFull {
    const b: BillFull = {
      id: randomUUID(), userId: input.userId, pos: input.pos, period: input.period,
      amount: input.amount, dueDate: input.dueDate, status: input.status ?? 'BELUM_BAYAR', paidAt: null,
    };
    bills.set(b.id, b);
    return b;
  }
  const rtOf = (userId: string) => users.get(userId)?.rtId ?? null;
  const mapBill = (b: BillFull): BillRecord => ({ ...b, userRtId: rtOf(b.userId) });
  const mapProof = (p: ProofFull): ProofRecord => ({ ...p, userRtId: rtOf(p.userId) });
  const findPocket = (rtId: string, type: PocketType) =>
    [...pockets.values()].find((p) => p.rtId === rtId && p.type === type);

  const financeRepo: FinanceRepo = {
    async listBillsForUser(userId, filter, page, pageSize) {
      let all = [...bills.values()].filter((b) => b.userId === userId);
      if (filter.status) all = all.filter((b) => b.status === filter.status);
      if (filter.period) all = all.filter((b) => b.period === filter.period);
      const start = (page - 1) * pageSize;
      return { items: all.slice(start, start + pageSize).map(mapBill), total: all.length };
    },
    async listBillsByRt(rtId, filter, page, pageSize) {
      let all = [...bills.values()].filter((b) => rtOf(b.userId) === rtId);
      if (filter.status) all = all.filter((b) => b.status === filter.status);
      if (filter.period) all = all.filter((b) => b.period === filter.period);
      const start = (page - 1) * pageSize;
      return { items: all.slice(start, start + pageSize).map(mapBill), total: all.length };
    },
    async getBillById(id) {
      const b = bills.get(id);
      return b ? mapBill(b) : null;
    },
    async generateBills(rtId, period, dueDate) {
      const warga = [...users.values()].filter((u) => u.rtId === rtId && u.status === 'ACTIVE' && u.houseCode);
      let created = 0;
      for (const u of warga) {
        for (const d of DUES_DEFINITIONS) {
          const dup = [...bills.values()].some((b) => b.userId === u.id && b.period === period && b.pos === (d.pos as DuesPos));
          if (dup) continue;
          addBill({ userId: u.id, pos: d.pos as DuesPos, period, amount: BigInt(d.amount), dueDate });
          created++;
        }
      }
      return { created };
    },
    async createProof(input) {
      const proof: ProofFull = {
        id: randomUUID(), billId: input.billId, userId: input.userId, method: input.method,
        amount: input.amount, filePath: input.filePath, fileMime: input.fileMime,
        fileData: input.fileData ?? null,
        status: 'MENUNGGU', verifiedById: null,
      };
      proofs.set(proof.id, proof);
      const bill = bills.get(input.billId);
      if (bill) bill.status = 'MENUNGGU_VERIFIKASI';
      return mapProof(proof);
    },
    async getProofBytes(id) {
      const p = proofs.get(id);
      if (!p || !p.fileData) return null;
      return { fileData: p.fileData, fileMime: p.fileMime };
    },
    async getProofById(id) {
      const p = proofs.get(id);
      return p ? mapProof(p) : null;
    },
    async listPendingProofsByRt(rtId, page, pageSize) {
      const all = [...proofs.values()].filter((p) => p.status === 'MENUNGGU' && rtOf(p.userId) === rtId);
      const start = (page - 1) * pageSize;
      return { items: all.slice(start, start + pageSize).map(mapProof), total: all.length };
    },
    // CAS atomik (tanpa await di dalam) -> aman untuk dua panggilan paralel.
    async approveProof(proofId, verifierId) {
      const proof = proofs.get(proofId);
      if (!proof || proof.status !== 'MENUNGGU') return { applied: false };
      proof.status = 'DISETUJUI';
      proof.verifiedById = verifierId;
      const bill = bills.get(proof.billId)!;
      const pocket = findPocket(rtOf(proof.userId)!, POS_TO_POCKET[bill.pos])!;
      const balanceAfter = pocket.balance + proof.amount;
      const mutation: MutationRecord = {
        id: randomUUID(), pocketId: pocket.id, direction: 'MASUK', amount: proof.amount,
        balanceAfter, description: `Iuran ${bill.pos} ${bill.period}`, category: null,
        occurredAt: new Date(), createdById: verifierId,
      };
      mutations.push(mutation);
      pocket.balance = balanceAfter;
      bill.status = 'LUNAS';
      bill.paidAt = new Date();
      return { applied: true, mutation, billId: bill.id };
    },
    async rejectProof(proofId, verifierId, _reason) {
      const proof = proofs.get(proofId);
      if (!proof || proof.status !== 'MENUNGGU') return { applied: false };
      proof.status = 'DITOLAK';
      proof.verifiedById = verifierId;
      const bill = bills.get(proof.billId);
      if (bill) bill.status = bill.dueDate.getTime() < Date.now() ? 'TERLAMBAT' : 'BELUM_BAYAR';
      return { applied: true };
    },
    async listPocketsByRt(rtId) {
      return [...pockets.values()].filter((p) => p.rtId === rtId).map((p) => ({ ...p }));
    },
    async createExpense(input) {
      const pocket = findPocket(input.rtId, input.pocketType);
      if (!pocket) return { ok: false, reason: 'KANTONG_TIDAK_ADA' };
      if (pocket.balance < input.amount) return { ok: false, reason: 'SALDO_KURANG', balance: pocket.balance };
      const balanceAfter = pocket.balance - input.amount;
      const mutation: MutationRecord = {
        id: randomUUID(), pocketId: pocket.id, direction: 'KELUAR', amount: input.amount,
        balanceAfter, description: input.description, category: input.category,
        occurredAt: input.occurredAt, createdById: input.createdById,
      };
      mutations.push(mutation);
      pocket.balance = balanceAfter;
      return { ok: true, mutation };
    },
    async listMutationsByRt(rtId, pocketType, page, pageSize) {
      const pocketIds = new Set([...pockets.values()].filter((p) => p.rtId === rtId && (!pocketType || p.type === pocketType)).map((p) => p.id));
      const all = mutations.filter((m) => pocketIds.has(m.pocketId));
      const start = (page - 1) * pageSize;
      return { items: all.slice(start, start + pageSize).map((m) => ({ ...m })), total: all.length };
    },
  };

  // ---- dashboard ----
  const prange = (period: string) => {
    const [y, m] = period.split('-').map(Number);
    return { start: Date.UTC(y!, m! - 1, 1), end: Date.UTC(y!, m!, 1) };
  };
  const shift = (period: string, delta: number) => {
    const [y, m] = period.split('-').map(Number);
    const d = new Date(Date.UTC(y!, m! - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const pocketRt = (pocketId: string) => pockets.get(pocketId)?.rtId;
  function flow(rtId: string, period: string) {
    const { start, end } = prange(period);
    let inflow = 0n, outflow = 0n;
    for (const m of mutations) {
      if (pocketRt(m.pocketId) !== rtId) continue;
      const t = m.occurredAt.getTime();
      if (t < start || t >= end) continue;
      if (m.direction === 'MASUK') inflow += m.amount; else outflow += m.amount;
    }
    return { inflow, outflow };
  }

  const dashboardRepo: DashboardRepo = {
    async listRts() {
      return [...rts.values()].map((r) => ({ id: r.id, number: r.number })).sort((a, b) => a.number - b.number);
    },
    async rtFinanceSummary(rtId, period): Promise<RtFinanceSummary> {
      const rt = rts.get(rtId)!;
      const kkCount = [...users.values()].filter((u) => u.rtId === rtId && u.status === 'ACTIVE' && u.houseCode).length;
      const b = { total: 0, lunas: 0, terlambat: 0, belumBayar: 0, menunggu: 0 };
      for (const bill of bills.values()) {
        if (rtOf(bill.userId) !== rtId || bill.period !== period) continue;
        b.total++;
        if (bill.status === 'LUNAS') b.lunas++;
        else if (bill.status === 'TERLAMBAT') b.terlambat++;
        else if (bill.status === 'BELUM_BAYAR') b.belumBayar++;
        else if (bill.status === 'MENUNGGU_VERIFIKASI') b.menunggu++;
      }
      const pk: Record<PocketType, bigint> & { total: bigint } = { OPERASIONAL: 0n, SOSIAL_KEMATIAN: 0n, PEMBANGUNAN: 0n, DARURAT: 0n, total: 0n };
      for (const p of pockets.values()) if (p.rtId === rtId) { pk[p.type] = p.balance; pk.total += p.balance; }
      const pendingProofCount = [...proofs.values()].filter((p) => p.status === 'MENUNGGU' && rtOf(p.userId) === rtId).length;
      const month = flow(rtId, period);
      // rata-rata pengeluaran 6 bulan
      let out6 = 0n;
      for (let i = 0; i < 6; i++) out6 += flow(rtId, shift(period, -i)).outflow;
      return {
        rtId, rtNumber: rt.number, period, kkCount, bills: b, pockets: pk, pendingProofCount,
        month: { inflow: month.inflow, outflow: month.outflow, net: month.inflow - month.outflow },
        avgMonthlyOutflow: out6 / 6n,
      };
    },
    async blockBreakdown(rtId, period): Promise<BlockBreakdownPoint[]> {
      const map = new Map<string, { total: number; lunas: number }>();
      for (const bill of bills.values()) {
        if (rtOf(bill.userId) !== rtId || bill.period !== period) continue;
        const blk = users.get(bill.userId)?.block ?? '-';
        const cur = map.get(blk) ?? { total: 0, lunas: 0 };
        cur.total++; if (bill.status === 'LUNAS') cur.lunas++;
        map.set(blk, cur);
      }
      return [...map.entries()].map(([block, v]) => ({ block, ...v })).sort((a, b2) => a.block.localeCompare(b2.block));
    },
    async cashHistory(rtId, endPeriod, months): Promise<CashHistoryPoint[]> {
      const out: CashHistoryPoint[] = [];
      for (let i = months - 1; i >= 0; i--) {
        const period = shift(endPeriod, -i);
        const f = flow(rtId, period);
        out.push({ period, inflow: f.inflow, outflow: f.outflow, net: f.inflow - f.outflow });
      }
      return out;
    },
    async billsByBlock(rtId, period, block, page, pageSize) {
      let all = [...bills.values()].filter((b) => rtOf(b.userId) === rtId && b.period === period);
      if (block) all = all.filter((b) => users.get(b.userId)?.block === block);
      const start = (page - 1) * pageSize;
      return {
        total: all.length,
        items: all.slice(start, start + pageSize).map((b) => ({
          id: b.id, houseCode: users.get(b.userId)?.houseCode ?? null, block: users.get(b.userId)?.block ?? null,
          pos: b.pos, amount: b.amount, status: b.status,
        })),
      };
    },
  };

  // ---- stage 5 repos ----
  const uid = () => randomUUID();

  const accountRepo: AccountRepo = {
    async getBiodata(userId) {
      const u = users.get(userId); if (!u) return null;
      const pii = piiEnc.get(userId);
      return {
        id: u.id, fullName: u.fullName, email: u.email, block: u.block, houseCode: u.houseCode,
        nikMasked: maskNik(pii?.nikEnc ? decrypt(pii.nikEnc) : null),
        phoneMasked: maskPhone(pii?.phoneEnc ? decrypt(pii.phoneEnc) : null),
      };
    },
    async revealNik(userId) {
      const pii = piiEnc.get(userId);
      return pii?.nikEnc ? decrypt(pii.nikEnc) : null;
    },
    async submitCorrection(input): Promise<CorrectionItem> {
      const c = { id: uid(), userId: input.userId, field: input.field, oldValue: input.oldValue, newValue: input.newValue, status: 'DIAJUKAN' as const, createdAt: new Date() };
      corrections.set(c.id, c);
      return { ...c, userRtId: rtOf(input.userId) };
    },
    async listPendingCorrectionsByRt(rtId, page, pageSize) {
      const all = [...corrections.values()].filter((c) => c.status === 'DIAJUKAN' && rtOf(c.userId) === rtId);
      const start = (page - 1) * pageSize;
      return { total: all.length, items: all.slice(start, start + pageSize).map((c) => ({ ...c, userRtId: rtOf(c.userId) })) };
    },
    async getCorrection(id) {
      const c = corrections.get(id);
      return c ? { ...c, userRtId: rtOf(c.userId) } : null;
    },
    async decideCorrection(id, decision) {
      const c = corrections.get(id); if (!c) return;
      c.status = decision;
      if (decision === 'DISETUJUI') {
        const u = users.get(c.userId);
        if (u) {
          if (c.field === 'block') u.block = c.newValue;
          else if (c.field === 'fullName') u.fullName = c.newValue;
          else if (c.field === 'phone') piiEnc.set(u.id, { ...piiEnc.get(u.id), phoneEnc: encrypt(c.newValue) });
        }
      }
    },
    async pseudonymize(userId) {
      const u = users.get(userId);
      if (u) { u.status = 'ERASED'; u.fullName = 'Warga Dihapus'; }
      piiEnc.delete(userId);
    },
  };

  const eventRepo: EventRepo = {
    async listByRt(rtId, page, pageSize) {
      const all = [...events.values()].filter((e) => e.rtId === rtId).sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
      const start = (page - 1) * pageSize;
      return { total: all.length, items: all.slice(start, start + pageSize) };
    },
    async getById(id) { return events.get(id) ?? null; },
    async create(input) {
      const e = { id: uid(), rtId: input.rtId, title: input.title, description: input.description, startsAt: input.startsAt, location: input.location, quota: input.quota };
      events.set(e.id, e); return e;
    },
    async rsvpCount(eventId, status) {
      return [...rsvps.values()].filter((r) => r.eventId === eventId && (!status || r.status === status)).length;
    },
    async guestsSum(eventId) {
      return [...rsvps.values()].filter((r) => r.eventId === eventId && r.status === 'HADIR').reduce((a, r) => a + r.guests, 0);
    },
    async upsertRsvp(eventId, userId, status, guests) {
      rsvps.set(`${eventId}:${userId}`, { eventId, userId, status, guests });
    },
    async checkIn(eventId, userId, method) {
      const k = `${eventId}:${userId}`;
      if (attendance.has(k)) return false;
      attendance.set(k, { id: uid(), eventId, userId, method, checkedInAt: new Date() });
      return true;
    },
    async attendanceCount(eventId) {
      return [...attendance.values()].filter((a) => a.eventId === eventId).length;
    },
    async listAttendance(eventId, page, pageSize) {
      const all = [...attendance.values()].filter((a) => a.eventId === eventId);
      const start = (page - 1) * pageSize;
      return { total: all.length, items: all.slice(start, start + pageSize).map((a) => ({ id: a.id, eventId: a.eventId, userId: a.userId, method: a.method as 'QR' | 'MANUAL', checkedInAt: a.checkedInAt })) };
    },
  };

  const announcementRepo: AnnouncementRepo = {
    async listByRt(rtId, page, pageSize) {
      const all = [...announcements.values()].filter((a) => a.rtId === rtId).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const start = (page - 1) * pageSize;
      return { total: all.length, items: all.slice(start, start + pageSize).map((a) => ({ ...a, level: a.level as 'NORMAL' | 'PENTING' | 'DARURAT' })) };
    },
    async create(input) {
      const a = { id: uid(), rtId: input.rtId, level: input.level, title: input.title, body: input.body, createdById: input.createdById, createdAt: new Date() };
      announcements.set(a.id, a); return { ...a };
    },
    async markRead(announcementId, userId) { reads.add(`${announcementId}:${userId}`); },
    async unreadCount(rtId, userId) {
      return [...announcements.values()].filter((a) => a.rtId === rtId && !reads.has(`${a.id}:${userId}`)).length;
    },
    async getById(id) {
      const a = announcements.get(id);
      return a ? { ...a, level: a.level as 'NORMAL' | 'PENTING' | 'DARURAT' } : null;
    },
  };

  const meetingRepo: MeetingRepo = {
    async searchByRt(rtId, q, page, pageSize) {
      let all = [...meetings.values()].filter((m) => m.rtId === rtId);
      if (q) { const s = q.toLowerCase(); all = all.filter((m) => m.title.toLowerCase().includes(s) || m.notesText.toLowerCase().includes(s)); }
      const start = (page - 1) * pageSize;
      return { total: all.length, items: all.slice(start, start + pageSize) };
    },
    async getById(id) { return meetings.get(id) ?? null; },
  };

  const complaintRepo: ComplaintRepo = {
    async create(input) {
      const createdAt = new Date();
      const c = { id: uid(), rtId: input.rtId, category: input.category, title: input.title, description: input.description, isAnonymous: input.isAnonymous, reporterId: input.reporterId, status: 'BARU', targetHours: input.targetHours, targetDueAt: new Date(createdAt.getTime() + input.targetHours * 3_600_000), resolvedAt: null, createdAt };
      complaints.set(c.id, c);
      return { ...c, category: c.category, status: c.status as 'BARU', upvotes: 0 } as any;
    },
    async listByRt(rtId, category, page, pageSize) {
      let all = [...complaints.values()].filter((c) => c.rtId === rtId && (!category || c.category === category)).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      const start = (page - 1) * pageSize;
      return {
        total: all.length,
        items: all.slice(start, start + pageSize).map((c) => ({ ...c, upvotes: [...upvotes].filter((k) => k.startsWith(`${c.id}:`)).length } as any)),
      };
    },
    async getById(id) {
      const c = complaints.get(id);
      return c ? ({ ...c, upvotes: [...upvotes].filter((k) => k.startsWith(`${c.id}:`)).length } as any) : null;
    },
    async upvote(complaintId, userId) {
      const k = `${complaintId}:${userId}`;
      if (upvotes.has(k)) return false;
      upvotes.add(k); return true;
    },
    async setStatus(id, status, resolvedAt) {
      const c = complaints.get(id); if (c) { c.status = status; c.resolvedAt = resolvedAt; }
    },
  };

  const letterRepo: LetterRepo = {
    async create(input) {
      const l = { id: uid(), userId: input.userId, type: input.type, purpose: input.purpose, status: 'DIAJUKAN', code: input.code, hash: null as string | null, createdAt: new Date() };
      letters.set(l.id, l); return { ...l } as any;
    },
    async listByUser(userId, page, pageSize) {
      const all = [...letters.values()].filter((l) => l.userId === userId);
      const start = (page - 1) * pageSize;
      return { total: all.length, items: all.slice(start, start + pageSize).map((l) => ({ ...l } as any)) };
    },
    async getById(id) { const l = letters.get(id); return l ? ({ ...l } as any) : null; },
    async getByCode(code) {
      const l = [...letters.values()].find((x) => x.code === code);
      if (!l) return null;
      const u = users.get(l.userId);
      return { ...l, userRtId: u?.rtId ?? null, fullName: u?.fullName ?? '-' } as any;
    },
    async approve(id, approvedById, hash) {
      const l = letters.get(id)!; l.status = 'DISETUJUI'; l.hash = hash;
      return { ...l } as any;
    },
    async reject(id) { const l = letters.get(id); if (l) l.status = 'DITOLAK'; },
  };

  const transparencyRepo: TransparencyRepo = {
    async publicSummary() {
      return [...rts.values()].sort((a, b) => a.number - b.number).map((rt) => {
        const pk: Record<PocketType, bigint> & { total: bigint } = { OPERASIONAL: 0n, SOSIAL_KEMATIAN: 0n, PEMBANGUNAN: 0n, DARURAT: 0n, total: 0n };
        for (const p of pockets.values()) if (p.rtId === rt.id) { pk[p.type] = p.balance; pk.total += p.balance; }
        return { rtNumber: rt.number, pockets: pk };
      });
    },
  };

  const dashboardExtraRepo: DashboardExtraRepo = {
    async presenceByRt(rtId) {
      return [...events.values()].filter((e) => e.rtId === rtId).map((e) => ({
        eventId: e.id, title: e.title, startsAt: e.startsAt,
        rsvp: [...rsvps.values()].filter((r) => r.eventId === e.id && r.status === 'HADIR').length,
        hadir: [...attendance.values()].filter((a) => a.eventId === e.id).length,
      }));
    },
    async complaintsByRt(rtId) {
      const map = new Map<string, { total: number; onTime: number; late: number }>();
      for (const c of complaints.values()) {
        if (c.rtId !== rtId) continue;
        const cur = map.get(c.category) ?? { total: 0, onTime: 0, late: 0 };
        cur.total++;
        const late = c.resolvedAt ? c.resolvedAt > c.targetDueAt : new Date() > c.targetDueAt;
        if (late) cur.late++; else cur.onTime++;
        map.set(c.category, cur);
      }
      return [...map.entries()].map(([category, v]) => ({ category, ...v }));
    },
    async complaintLatenessHistory(rtId, endPeriod, months) {
      const [ey, em] = endPeriod.split('-').map(Number);
      const out: Array<{ period: string; total: number; late: number }> = [];
      for (let i = months - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(ey!, em! - 1 - i, 1));
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        let total = 0, late = 0;
        for (const c of complaints.values()) {
          if (c.rtId !== rtId) continue;
          const k = `${c.createdAt.getUTCFullYear()}-${String(c.createdAt.getUTCMonth() + 1).padStart(2, '0')}`;
          if (k !== key) continue;
          total++;
          if (c.resolvedAt ? c.resolvedAt > c.targetDueAt : new Date() > c.targetDueAt) late++;
        }
        out.push({ period: key, total, late });
      }
      return out;
    },
  };

  const repos: Repos = {
    userRepo, rtRepo, refreshRepo, auditRepo, financeRepo, dashboardRepo,
    accountRepo, eventRepo, announcementRepo, meetingRepo, complaintRepo, letterRepo, transparencyRepo, dashboardExtraRepo,
  };
  return {
    repos, addRt, addUser, addPocket, addBill,
    addEvent: (e: { rtId: string; title?: string; startsAt?: Date; quota?: number | null }) => {
      const ev = { id: uid(), rtId: e.rtId, title: e.title ?? 'Acara', description: '', startsAt: e.startsAt ?? new Date(), location: 'Balai', quota: e.quota ?? null };
      events.set(ev.id, ev); return ev;
    },
    addMeeting: (m: { rtId: string; title: string; notesText: string; attachmentPath?: string | null }) => {
      const mm = { id: uid(), rtId: m.rtId, title: m.title, heldAt: new Date(), notesText: m.notesText, attachmentPath: m.attachmentPath ?? null };
      meetings.set(mm.id, mm); return mm;
    },
    _store: { users, tokens, audit, bills, proofs, pockets, mutations, corrections, events, complaints, letters, announcements },
  };
}
