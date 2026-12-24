/**
 * Tipe domain ringkas (lepas dari @prisma/client) agar service & repo dapat
 * diuji tanpa `prisma generate`. Nilai enum identik dengan skema Prisma.
 */
export type Role = 'WARGA' | 'PENGURUS' | 'KETUA_RT' | 'KETUA_RW';
export type UserStatus = 'PENDING' | 'ACTIVE' | 'ERASED';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: Role;
  status: UserStatus;
  rtId: string | null;
  fullName: string;
  block: string | null;
  houseCode: string | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
  mfaEnabled: boolean;
  mfaSecret: string | null;
}

export interface RtRecord {
  id: string;
  number: number;
  name: string;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedById: string | null;
}

export interface AuditRow {
  id: string;
  seq: bigint;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  rtId: string | null;
  payload: unknown;
  prevHash: string;
  hash: string;
  createdAt: Date;
}

export type DuesPos = 'KEBERSIHAN' | 'KEAMANAN' | 'KAS_RT' | 'SOSIAL';
export type DuesStatus = 'BELUM_BAYAR' | 'TERLAMBAT' | 'MENUNGGU_VERIFIKASI' | 'LUNAS';
export type PaymentMethod = 'QRIS' | 'TRANSFER' | 'TUNAI';
export type ProofStatus = 'MENUNGGU' | 'DISETUJUI' | 'DITOLAK';
export type PocketType = 'OPERASIONAL' | 'SOSIAL_KEMATIAN' | 'PEMBANGUNAN' | 'DARURAT';
export type MutationDir = 'MASUK' | 'KELUAR';

export interface BillRecord {
  id: string;
  userId: string;
  userRtId: string | null;
  pos: DuesPos;
  period: string;
  amount: bigint;
  dueDate: Date;
  status: DuesStatus;
  paidAt: Date | null;
}

export interface ProofRecord {
  id: string;
  billId: string;
  userId: string;
  userRtId: string | null;
  method: PaymentMethod;
  amount: bigint;
  filePath: string;
  fileMime: string;
  status: ProofStatus;
  verifiedById: string | null;
}

export interface PocketRecord {
  id: string;
  rtId: string;
  type: PocketType;
  balance: bigint;
}

export interface MutationRecord {
  id: string;
  pocketId: string;
  direction: MutationDir;
  amount: bigint;
  balanceAfter: bigint;
  description: string;
  category: string | null;
  occurredAt: Date;
  createdById: string;
}

export interface RtFinanceSummary {
  rtId: string;
  rtNumber: number;
  period: string;
  kkCount: number;
  bills: { total: number; lunas: number; terlambat: number; belumBayar: number; menunggu: number };
  pockets: Record<PocketType, bigint> & { total: bigint };
  pendingProofCount: number;
  month: { inflow: bigint; outflow: bigint; net: bigint };
  avgMonthlyOutflow: bigint;
}

export interface CashHistoryPoint {
  period: string;
  inflow: bigint;
  outflow: bigint;
  net: bigint;
}

export interface BlockBreakdownPoint {
  block: string;
  total: number;
  lunas: number;
}

// ---- Tahap 5: fitur lanjutan ----
export type RsvpStatus = 'HADIR' | 'TIDAK_HADIR' | 'MUNGKIN';
export type AttendanceMethod = 'QR' | 'MANUAL';
export type AnnouncementLevel = 'NORMAL' | 'PENTING' | 'DARURAT';
export type ComplaintCategory = 'KEAMANAN' | 'KEBERSIHAN' | 'FASILITAS_UMUM' | 'SOSIAL' | 'LAINNYA';
export type ComplaintStatus = 'BARU' | 'DIPROSES' | 'SELESAI' | 'DITOLAK';
export type LetterType = 'DOMISILI' | 'PENGANTAR_KTP' | 'SKTM' | 'KETERANGAN_USAHA' | 'KELAHIRAN' | 'KEMATIAN' | 'LAINNYA';
export type LetterStatus = 'DIAJUKAN' | 'DIPROSES' | 'DISETUJUI' | 'DITOLAK' | 'SELESAI';
export type CorrectionStatus = 'DIAJUKAN' | 'DISETUJUI' | 'DITOLAK';

export interface BiodataView {
  id: string;
  fullName: string;
  email: string;
  block: string | null;
  houseCode: string | null;
  nikMasked: string | null;
  phoneMasked: string | null;
}

export interface EventRecord {
  id: string; rtId: string; title: string; description: string;
  startsAt: Date; location: string; quota: number | null;
}
export interface RsvpRecord { id: string; eventId: string; userId: string; status: RsvpStatus; guests: number }
export interface AttendanceRecord { id: string; eventId: string; userId: string; method: AttendanceMethod; checkedInAt: Date }

export interface AnnouncementRecord {
  id: string; rtId: string; level: AnnouncementLevel; title: string; body: string; createdById: string; createdAt: Date;
}
export interface MeetingRecord {
  id: string; rtId: string; title: string; heldAt: Date; notesText: string; attachmentPath: string | null;
}
export interface ComplaintRecord {
  id: string; rtId: string; category: ComplaintCategory; title: string; description: string;
  isAnonymous: boolean; reporterId: string; status: ComplaintStatus; targetHours: number;
  targetDueAt: Date; resolvedAt: Date | null; createdAt: Date; upvotes: number;
}
export interface LetterRecord {
  id: string; userId: string; type: LetterType; purpose: string; status: LetterStatus;
  code: string; hash: string | null; createdAt: Date;
}

/** Klaim JWT access token. */
export interface AccessClaims {
  sub: string;
  role: Role;
  rtId: string | null;
}

/** Diteruskan ke req.user oleh middleware auth. */
export interface AuthUser {
  id: string;
  role: Role;
  rtId: string | null;
}
