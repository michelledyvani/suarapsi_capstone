import type {
  AnnouncementLevel,
  AnnouncementRecord,
  AttendanceMethod,
  AttendanceRecord,
  AuditRow,
  BillRecord,
  BiodataView,
  BlockBreakdownPoint,
  CashHistoryPoint,
  ComplaintCategory,
  ComplaintRecord,
  CorrectionStatus,
  DuesStatus,
  EventRecord,
  LetterRecord,
  LetterType,
  MeetingRecord,
  MutationRecord,
  PaymentMethod,
  PocketRecord,
  PocketType,
  ProofRecord,
  RefreshTokenRecord,
  RsvpStatus,
  RtFinanceSummary,
  RtRecord,
  UserRecord,
} from '../types/domain.js';

export interface Paginated<T> {
  items: T[];
  total: number;
}

export interface CreatePendingUserInput {
  email: string;
  passwordHash: string;
  rtId: string;
  fullName: string;
  nikEnc: Uint8Array<ArrayBuffer>;
  kkEnc: Uint8Array<ArrayBuffer>;
  phoneEnc: Uint8Array<ArrayBuffer>;
  keyVersion: number;
  nikBlindIndex: string;
  privacyConsentAt: Date;
}

export interface UserRepo {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  findByNikBlindIndex(blindIndex: string): Promise<UserRecord | null>;
  createPending(input: CreatePendingUserInput): Promise<UserRecord>;
  /** Reset counter gagal + buka kunci saat login berhasil. */
  recordLoginSuccess(id: string): Promise<void>;
  /** Simpan jumlah gagal + waktu kunci (null bila belum terkunci). */
  recordLoginFailure(id: string, failedCount: number, lockedUntil: Date | null): Promise<void>;
  /** Verifikasi warga: PENDING -> ACTIVE oleh Ketua RT. */
  activate(
    id: string,
    data: { verifiedById: string; houseCode?: string; block?: string },
  ): Promise<UserRecord>;
  /** Tolak pendaftaran: PENDING -> ERASED. */
  reject(id: string, data: { reviewedById: string }): Promise<UserRecord>;
  listPendingByRt(rtId: string, page: number, pageSize: number): Promise<Paginated<UserRecord>>;
  /** MFA/TOTP: simpan secret dan/atau status aktif. */
  updateMfa(id: string, data: { secret?: string | null; enabled?: boolean }): Promise<void>;
  /** Ganti hash kata sandi (Argon2id). */
  updatePassword(id: string, passwordHash: string): Promise<void>;
}

export interface RtRepo {
  findByJoinCode(code: string): Promise<RtRecord | null>;
  findById(id: string): Promise<RtRecord | null>;
}

export interface CreateRefreshInput {
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  userAgent?: string | null;
  ip?: string | null;
}

export interface RefreshTokenRepo {
  create(input: CreateRefreshInput): Promise<RefreshTokenRecord>;
  findByHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  markReplaced(id: string, replacedById: string): Promise<void>;
  revoke(id: string): Promise<void>;
  revokeFamily(familyId: string): Promise<void>;
  /** Cabut SEMUA sesi aktif milik user (mis. setelah ganti kata sandi). */
  revokeAllForUser(userId: string): Promise<void>;
}

export interface AuditAppendInput {
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  rtId: string | null;
  payload: unknown;
}

export interface AuditRepo {
  /**
   * Menambah satu baris secara atomik & berurutan.
   * Implementasi Prisma WAJIB: pg_advisory_xact_lock + ambil seq & prevHash
   * terakhir + hitung hash + insert dalam satu transaksi.
   * `compute` menerima seq & prevHash, mengembalikan {hash, id, createdAt}.
   */
  append(
    input: AuditAppendInput,
    compute: (seq: bigint, prevHash: string, createdAt: Date) => { id: string; hash: string },
  ): Promise<AuditRow>;
  /** Ambil baris berurutan seq untuk verifikasi rantai (dengan paging). */
  listOrdered(afterSeq: bigint, limit: number): Promise<AuditRow[]>;
  /** Daftar audit terbaru (seq menurun) untuk tampilan UI /admin/audit-logs. */
  listRecent(page: number, pageSize: number): Promise<Paginated<AuditRow>>;
  count(): Promise<number>;
}

// ------------------------------ KEUANGAN --------------------------------

export interface BillFilter {
  status?: DuesStatus;
  period?: string;
}

export interface CreateProofInput {
  billId: string;
  userId: string;
  method: PaymentMethod;
  amount: bigint;
  filePath: string;
  fileMime: string;
  /** Byte gambar bukti (disimpan di DB agar jalan di serverless). Opsional demi kompatibilitas. */
  fileData?: Buffer | null;
}

export interface CreateExpenseInput {
  rtId: string;
  pocketType: PocketType;
  amount: bigint;
  description: string;
  category: string | null;
  createdById: string;
  occurredAt: Date;
}

/** Hasil persetujuan bukti bayar (atomik, anti double-approve). */
export type ApproveResult =
  | { applied: true; mutation: MutationRecord; billId: string }
  | { applied: false };

export type ExpenseResult =
  | { ok: true; mutation: MutationRecord }
  | { ok: false; reason: 'SALDO_KURANG' | 'KANTONG_TIDAK_ADA'; balance?: bigint };

export interface FinanceRepo {
  listBillsForUser(userId: string, filter: BillFilter, page: number, pageSize: number): Promise<Paginated<BillRecord>>;
  listBillsByRt(rtId: string, filter: BillFilter, page: number, pageSize: number): Promise<Paginated<BillRecord>>;
  getBillById(id: string): Promise<BillRecord | null>;
  /** Tagihan massal: buat 4 pos untuk semua warga ACTIVE di RT pada periode. */
  generateBills(rtId: string, period: string, dueDate: Date): Promise<{ created: number }>;

  createProof(input: CreateProofInput): Promise<ProofRecord>;
  getProofById(id: string): Promise<ProofRecord | null>;
  /** Ambil byte berkas bukti dari penyimpanan (DB). Null bila tak ada berkas. */
  getProofBytes(id: string): Promise<{ fileData: Buffer; fileMime: string } | null>;
  listPendingProofsByRt(rtId: string, page: number, pageSize: number): Promise<Paginated<ProofRecord>>;
  /** Setujui bukti -> dalam 1 transaksi: CAS status MENUNGGU, buat mutasi MASUK, saldo, bill LUNAS. */
  approveProof(proofId: string, verifierId: string): Promise<ApproveResult>;
  /** Tolak bukti -> CAS MENUNGGU->DITOLAK, kembalikan status tagihan. */
  rejectProof(proofId: string, verifierId: string, reason: string): Promise<{ applied: boolean }>;

  listPocketsByRt(rtId: string): Promise<PocketRecord[]>;
  createExpense(input: CreateExpenseInput): Promise<ExpenseResult>;
  listMutationsByRt(rtId: string, pocketType: PocketType | undefined, page: number, pageSize: number): Promise<Paginated<MutationRecord>>;
}

// ------------------------------ DASHBOARD -------------------------------

export interface BlockBillView {
  id: string;
  houseCode: string | null;
  block: string | null;
  pos: string;
  amount: bigint;
  status: DuesStatus;
}

export interface DashboardRepo {
  listRts(): Promise<Array<{ id: string; number: number }>>;
  rtFinanceSummary(rtId: string, period: string): Promise<RtFinanceSummary>;
  blockBreakdown(rtId: string, period: string): Promise<BlockBreakdownPoint[]>;
  /** Riwayat arus kas `months` periode berakhir di `endPeriod` (termasuk). */
  cashHistory(rtId: string, endPeriod: string, months: number): Promise<CashHistoryPoint[]>;
  billsByBlock(rtId: string, period: string, block: string | undefined, page: number, pageSize: number): Promise<Paginated<BlockBillView>>;
}

// --------------------------- TAHAP 5: AKUN ------------------------------

export interface CorrectionItem {
  id: string; userId: string; userRtId: string | null; field: string;
  oldValue: string; newValue: string; status: CorrectionStatus; createdAt: Date;
}

export interface AccountRepo {
  getBiodata(userId: string): Promise<BiodataView | null>;
  revealNik(userId: string): Promise<string | null>;
  submitCorrection(input: { userId: string; field: string; oldValue: string; newValue: string }): Promise<CorrectionItem>;
  listPendingCorrectionsByRt(rtId: string, page: number, pageSize: number): Promise<Paginated<CorrectionItem>>;
  getCorrection(id: string): Promise<CorrectionItem | null>;
  decideCorrection(id: string, decision: 'DISETUJUI' | 'DITOLAK'): Promise<void>;
  pseudonymize(userId: string): Promise<void>;
}

// ------------------------- TAHAP 5: KEGIATAN ----------------------------

export interface EventRepo {
  listByRt(rtId: string, page: number, pageSize: number): Promise<Paginated<EventRecord>>;
  getById(id: string): Promise<EventRecord | null>;
  create(input: { rtId: string; title: string; description: string; startsAt: Date; location: string; quota: number | null; createdById: string }): Promise<EventRecord>;
  rsvpCount(eventId: string, status?: RsvpStatus): Promise<number>;
  guestsSum(eventId: string): Promise<number>;
  upsertRsvp(eventId: string, userId: string, status: RsvpStatus, guests: number): Promise<void>;
  /** Check-in; false bila sudah pernah hadir (unik per acara+user). */
  checkIn(eventId: string, userId: string, method: AttendanceMethod): Promise<boolean>;
  attendanceCount(eventId: string): Promise<number>;
  listAttendance(eventId: string, page: number, pageSize: number): Promise<Paginated<AttendanceRecord>>;
}

// ------------------------ TAHAP 5: PENGUMUMAN ---------------------------

export interface AnnouncementRepo {
  listByRt(rtId: string, page: number, pageSize: number): Promise<Paginated<AnnouncementRecord>>;
  create(input: { rtId: string; level: AnnouncementLevel; title: string; body: string; createdById: string }): Promise<AnnouncementRecord>;
  markRead(announcementId: string, userId: string): Promise<void>;
  unreadCount(rtId: string, userId: string): Promise<number>;
  getById(id: string): Promise<AnnouncementRecord | null>;
}

// --------------- TAHAP 5: ARSIP / ADUAN / SURAT -------------------------

export interface MeetingRepo {
  searchByRt(rtId: string, q: string | undefined, page: number, pageSize: number): Promise<Paginated<MeetingRecord>>;
  getById(id: string): Promise<MeetingRecord | null>;
}

export interface ComplaintRepo {
  create(input: { rtId: string; category: ComplaintCategory; title: string; description: string; isAnonymous: boolean; reporterId: string; targetHours: number }): Promise<ComplaintRecord>;
  listByRt(rtId: string, category: ComplaintCategory | undefined, page: number, pageSize: number): Promise<Paginated<ComplaintRecord>>;
  getById(id: string): Promise<ComplaintRecord | null>;
  /** Upvote unik; false bila sudah pernah. */
  upvote(complaintId: string, userId: string): Promise<boolean>;
  setStatus(id: string, status: ComplaintRecord['status'], resolvedAt: Date | null): Promise<void>;
}

export interface LetterRepo {
  create(input: { userId: string; type: LetterType; purpose: string; code: string }): Promise<LetterRecord>;
  listByUser(userId: string, page: number, pageSize: number): Promise<Paginated<LetterRecord>>;
  getById(id: string): Promise<LetterRecord | null>;
  getByCode(code: string): Promise<(LetterRecord & { userRtId: string | null; fullName: string }) | null>;
  approve(id: string, approvedById: string, hash: string): Promise<LetterRecord>;
  reject(id: string, approvedById: string): Promise<void>;
}

export interface TransparencyRepo {
  publicSummary(): Promise<Array<{ rtNumber: number; pockets: Record<PocketType, bigint> & { total: bigint } }>>;
}

// ----------------- TAHAP 5: DASHBOARD PRESENSI/ADUAN --------------------

export interface PresencePoint { eventId: string; title: string; startsAt: Date; rsvp: number; hadir: number }
export interface ComplaintCategoryPoint { category: string; total: number; onTime: number; late: number }

export interface DashboardExtraRepo {
  presenceByRt(rtId: string): Promise<PresencePoint[]>;
  complaintsByRt(rtId: string): Promise<ComplaintCategoryPoint[]>;
  /** Riwayat jumlah aduan & yang telat per bulan (untuk proyeksi). */
  complaintLatenessHistory(rtId: string, endPeriod: string, months: number): Promise<Array<{ period: string; total: number; late: number }>>;
}
