/* eslint-disable no-console */
/**
 * Seed data sintetis 2022-2026 (>= 100.000 baris) via createMany.
 * Invarian yang dijaga:
 *  - Distribusi tagihan ~ 75% lunas, 15% terlambat, 10% belum bayar.
 *  - Saldo tiap kantong = total mutasi (MASUK - KELUAR), tidak pernah negatif.
 *  - Rantai audit log valid (prevHash -> hash, seq kontigu dari 1).
 *  - rtId null hanya untuk KETUA_RW; role lain wajib punya rtId (divalidasi).
 *  - Akun demo memakai password dari .env (DEMO_PASSWORD), di-hash Argon2id.
 */
import { randomUUID, randomInt } from 'node:crypto';
import argon2 from 'argon2';
import {
  PrismaClient,
  Prisma,
  Role,
  UserStatus,
  PocketType,
  DuesPos,
  DuesStatus,
  PaymentMethod,
  ProofStatus,
  MutationDirection,
  RsvpStatus,
  AttendanceMethod,
  AnnouncementLevel,
  ComplaintCategory,
  ComplaintStatus,
  LetterType,
  LetterStatus,
  CorrectionStatus,
} from '@prisma/client';
import { env } from '../src/config/env.js';
import { encrypt, blindIndex, currentKeyVersion } from '../src/lib/crypto.js';
import { computeAuditHash, GENESIS_HASH, type AuditEntryInput } from '../src/lib/audit.js';
import { computePocketBalances, type MutationIntent } from '../src/lib/finance.js';

const prisma = new PrismaClient({ log: ['error'] });

// ------------------------------- util -----------------------------------

const NOW = new Date('2026-12-24T00:00:00.000Z');
const id = () => randomUUID();

/** PRNG deterministik (mulberry32) agar seed dapat direproduksi. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20260101);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;
const chance = (p: number) => rng() < p;
const daysFrom = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

/** createMany berbatch untuk tabel besar + log progres. */
async function insertMany<T>(
  label: string,
  rows: T[],
  fn: (chunk: T[]) => Promise<unknown>,
  size = 5000,
): Promise<number> {
  for (let i = 0; i < rows.length; i += size) {
    await fn(rows.slice(i, i + size));
  }
  console.log(`  + ${label}: ${rows.length.toLocaleString('id-ID')} baris`);
  return rows.length;
}

// ---------------------------- konstanta ----------------------------------

const RT_COUNT = 5;
const KK_PER_RT = 60;
const BLOCKS = ['A', 'B', 'C', 'D', 'E', 'F'] as const; // 10 KK per blok
const PENGURUS_PER_RT = 3;

const DUES_POS: { pos: DuesPos; amount: number; pocket: PocketType }[] = [
  { pos: DuesPos.KAS_RT, amount: 15_000, pocket: PocketType.OPERASIONAL },
  { pos: DuesPos.KEBERSIHAN, amount: 20_000, pocket: PocketType.OPERASIONAL },
  { pos: DuesPos.KEAMANAN, amount: 25_000, pocket: PocketType.OPERASIONAL },
  { pos: DuesPos.SOSIAL, amount: 10_000, pocket: PocketType.SOSIAL_KEMATIAN },
];
const POCKET_TYPES: PocketType[] = [
  PocketType.OPERASIONAL,
  PocketType.SOSIAL_KEMATIAN,
  PocketType.PEMBANGUNAN,
  PocketType.DARURAT,
];

/** Daftar periode 2022-01 .. 2026-12. */
function buildPeriods() {
  const out: { period: string; year: number; month: number; dueDate: Date }[] = [];
  for (let y = 2022; y <= 2026; y++) {
    for (let m = 1; m <= 12; m++) {
      out.push({
        period: `${y}-${String(m).padStart(2, '0')}`,
        year: y,
        month: m,
        dueDate: new Date(Date.UTC(y, m - 1, 10)),
      });
    }
  }
  return out;
}

const FIRST_NAMES = ['Budi', 'Siti', 'Agus', 'Dewi', 'Eko', 'Rina', 'Joko', 'Wati', 'Hadi', 'Nur', 'Slamet', 'Yuni', 'Bambang', 'Lestari', 'Teguh', 'Sri', 'Andi', 'Mega', 'Dedi', 'Ratna'];
const LAST_NAMES = ['Santoso', 'Wijaya', 'Pratama', 'Hidayat', 'Kurniawan', 'Saputra', 'Lestari', 'Nugroho', 'Setiawan', 'Rahmawati', 'Susanto', 'Halim', 'Permana', 'Utami', 'Firmansyah'];

// ------------------------------ reset ------------------------------------

async function resetAll() {
  console.log('→ Menghapus data lama...');
  // Urutan aman FK (anak -> induk).
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.factRtMetric.deleteMany(),
    prisma.announcementRead.deleteMany(),
    prisma.announcement.deleteMany(),
    prisma.eventAttendance.deleteMany(),
    prisma.eventRsvp.deleteMany(),
    prisma.event.deleteMany(),
    prisma.complaintUpvote.deleteMany(),
    prisma.complaint.deleteMany(),
    prisma.meetingArchive.deleteMany(),
    prisma.letterRequest.deleteMany(),
    prisma.biodataCorrection.deleteMany(),
    prisma.cashMutation.deleteMany(),
    prisma.duesPaymentProof.deleteMany(),
    prisma.duesBill.deleteMany(),
    prisma.cashPocket.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.user.deleteMany(),
    prisma.rT.deleteMany(),
  ]);
}

// ------------------------------- main ------------------------------------

type SeedUser = {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  rtId: string | null;
  rtNumber: number | null;
  fullName: string;
  block: string | null;
  houseCode: string | null;
};

async function main() {
  console.log('=== SEED Sistem Manajemen RT Digital ===');
  console.log(`NOW=${NOW.toISOString()} | target >= ${env.SEED_MIN_ROWS.toLocaleString('id-ID')} baris`);
  await resetAll();

  let totalRows = 0;
  const periods = buildPeriods();

  // --- Hash password demo SEKALI (semua user sintetis pakai password sama) ---
  console.log('→ Hashing password demo (Argon2id)...');
  const passwordHash = await argon2.hash(env.DEMO_PASSWORD, { type: argon2.argon2id });

  // --- 1) RT ---------------------------------------------------------------
  const rts = Array.from({ length: RT_COUNT }, (_, i) => ({
    id: id(),
    number: i + 1,
    name: `RT ${String(i + 1).padStart(2, '0')}`,
    joinCode: `RT0${i + 1}-${Math.floor(rng() * 9000 + 1000)}`,
  }));
  await prisma.rT.createMany({ data: rts });
  totalRows += await insertMany('RT', rts, async () => {});

  // --- 2) User + kantong kas ----------------------------------------------
  const keyVersion = currentKeyVersion();
  const users: SeedUser[] = [];
  const userRows: Prisma.UserCreateManyInput[] = [];
  const pockets: { id: string; rtId: string; type: PocketType }[] = [];
  const ketuaOfRt: Record<string, string> = {}; // rtId -> ketua userId

  let nikCounter = 3_501_010_000_000_001; // 16 digit sintetis
  let houseSeq = 0;

  function makeUser(params: {
    email: string;
    role: Role;
    status: UserStatus;
    rt: (typeof rts)[number] | null;
    block: string | null;
    houseCode: string | null;
  }): SeedUser {
    const uid = id();
    const nik = String(nikCounter++);
    const kk = String(3_501_010_000_000_000 + Math.floor(houseSeq / 1) + 1).padStart(16, '0');
    const phone = `08${randomInt(1000000000, 1999999999)}`;
    const fullName = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;

    // Validasi aturan rtId (spec: null hanya utk KETUA_RW).
    const rtId = params.rt?.id ?? null;
    if (params.role === Role.KETUA_RW && rtId !== null) {
      throw new Error('KETUA_RW tidak boleh punya rtId');
    }
    if (params.role !== Role.KETUA_RW && rtId === null) {
      throw new Error(`Role ${params.role} wajib punya rtId (${params.email})`);
    }

    const su: SeedUser = {
      id: uid,
      email: params.email,
      role: params.role,
      status: params.status,
      rtId,
      rtNumber: params.rt?.number ?? null,
      fullName,
      block: params.block,
      houseCode: params.houseCode,
    };
    users.push(su);
    userRows.push({
      id: uid,
      email: params.email,
      passwordHash,
      role: params.role,
      status: params.status,
      rtId,
      fullName,
      block: params.block,
      houseCode: params.houseCode,
      nikEnc: encrypt(nik),
      kkEnc: encrypt(kk),
      phoneEnc: encrypt(phone),
      keyVersion,
      nikBlindIndex: blindIndex(nik),
      privacyConsentAt: params.status === UserStatus.PENDING ? daysFrom(NOW, -2) : new Date(Date.UTC(2022, 0, 5)),
      verifiedAt: params.status === UserStatus.ACTIVE ? new Date(Date.UTC(2022, 0, 6)) : null,
    });
    return su;
  }

  // KETUA_RW (rtId null, tanpa houseCode)
  makeUser({ email: 'rw@rt.id', role: Role.KETUA_RW, status: UserStatus.ACTIVE, rt: null, block: null, houseCode: null });

  // 300 KK: per RT -> 1 KETUA_RT, 3 PENGURUS, 56 WARGA
  for (const rt of rts) {
    for (let i = 0; i < KK_PER_RT; i++) {
      houseSeq += 1;
      const houseCode = `W-${String(houseSeq).padStart(3, '0')}`;
      const block = BLOCKS[Math.floor(i / 10)]!;
      let role: Role = Role.WARGA;
      if (i === 0) role = Role.KETUA_RT;
      else if (i <= PENGURUS_PER_RT) role = Role.PENGURUS;

      // Email demo khusus RT 01
      let email = `warga.${houseCode.toLowerCase()}@rt.id`;
      if (rt.number === 1 && i === 0) email = 'ketua@rt.id';
      if (rt.number === 1 && i === 1) email = 'pengurus@rt.id';
      if (rt.number === 1 && i === 4) email = 'warga@rt.id';

      const su = makeUser({ email, role, status: UserStatus.ACTIVE, rt, block, houseCode });
      if (role === Role.KETUA_RT) ketuaOfRt[rt.id] = su.id;
    }
    // 4 kantong kas per RT
    for (const type of POCKET_TYPES) pockets.push({ id: id(), rtId: rt.id, type });
  }

  // Warga PENDING (akun demo) - belum diverifikasi, houseCode null
  makeUser({ email: 'pending@rt.id', role: Role.WARGA, status: UserStatus.PENDING, rt: rts[0]!, block: null, houseCode: null });

  totalRows += await insertMany('User', userRows, (c) => prisma.user.createMany({ data: c }));
  await prisma.cashPocket.createMany({ data: pockets });
  totalRows += await insertMany('CashPocket', pockets, async () => {});

  const pocketByRtType = new Map<string, string>();
  for (const p of pockets) pocketByRtType.set(`${p.rtId}:${p.type}`, p.id);

  // Warga ACTIVE yang menerima tagihan (punya houseCode)
  const activeWarga = users.filter((u) => u.status === UserStatus.ACTIVE && u.houseCode && u.rtId);

  // --- 3) DuesBill + Proof + CashMutation (MASUK) --------------------------
  const billRows: Prisma.DuesBillCreateManyInput[] = [];
  const proofRows: Prisma.DuesPaymentProofCreateManyInput[] = [];
  // kumpulan mutasi per pocket -> dihitung balanceAfter belakangan
  const mutByPocket = new Map<string, MutationIntent[]>();
  for (const p of pockets) mutByPocket.set(p.id, []);

  const statusCount: Record<DuesStatus, number> = {
    BELUM_BAYAR: 0,
    TERLAMBAT: 0,
    MENUNGGU_VERIFIKASI: 0,
    LUNAS: 0,
  };

  const latestPeriod = periods[periods.length - 1]!;

  for (const u of activeWarga) {
    const ketuaId = ketuaOfRt[u.rtId!]!;
    for (const p of periods) {
      for (const d of DUES_POS) {
        const billId = id();
        const roll = rng();
        let status: DuesStatus;
        if (roll < 0.75) status = DuesStatus.LUNAS;
        else if (roll < 0.9) status = DuesStatus.TERLAMBAT;
        else status = DuesStatus.BELUM_BAYAR;

        // Tampilkan status "Sedang Dicek" untuk sebagian kecil tagihan bulan terakhir.
        if (status === DuesStatus.BELUM_BAYAR && p.period === latestPeriod.period && chance(0.25)) {
          status = DuesStatus.MENUNGGU_VERIFIKASI;
        }

        let paidAt: Date | null = null;
        if (status === DuesStatus.LUNAS) paidAt = daysFrom(p.dueDate, randomInt(-3, 20));
        statusCount[status] = (statusCount[status] ?? 0) + 1;

        billRows.push({
          id: billId,
          userId: u.id,
          pos: d.pos,
          period: p.period,
          periodYear: p.year,
          periodMonth: p.month,
          amount: BigInt(d.amount),
          dueDate: p.dueDate,
          status,
          paidAt,
        });

        const pocketId = pocketByRtType.get(`${u.rtId}:${d.pocket}`)!;

        if (status === DuesStatus.LUNAS) {
          const mutId = id();
          const verifiedAt = daysFrom(paidAt!, randomInt(0, 3));
          proofRows.push({
            id: id(),
            billId,
            userId: u.id,
            method: pick([PaymentMethod.QRIS, PaymentMethod.TRANSFER, PaymentMethod.TUNAI]),
            amount: BigInt(d.amount),
            filePath: `uploads/seed/${billId}.jpg`,
            fileMime: 'image/jpeg',
            status: ProofStatus.DISETUJUI,
            verifiedById: ketuaId,
            verifiedAt,
            mutationId: mutId,
          });
          mutByPocket.get(pocketId)!.push({
            id: mutId,
            pocketId,
            direction: 'MASUK',
            amount: BigInt(d.amount),
            description: `Iuran ${d.pos} ${p.period} - ${u.houseCode}`,
            category: null,
            relatedProofId: proofRows[proofRows.length - 1]!.id as string,
            createdById: ketuaId,
            occurredAt: verifiedAt,
          });
        } else if (status === DuesStatus.MENUNGGU_VERIFIKASI) {
          proofRows.push({
            id: id(),
            billId,
            userId: u.id,
            method: pick([PaymentMethod.QRIS, PaymentMethod.TRANSFER]),
            amount: BigInt(d.amount),
            filePath: `uploads/seed/${billId}.jpg`,
            fileMime: 'image/jpeg',
            status: ProofStatus.MENUNGGU,
          });
        }
      }
    }
  }

  totalRows += await insertMany('DuesBill', billRows, (c) => prisma.duesBill.createMany({ data: c }));
  totalRows += await insertMany('DuesPaymentProof', proofRows, (c) => prisma.duesPaymentProof.createMany({ data: c }));

  // --- 3b) Pengeluaran kas (KELUAR) + iuran khusus (MASUK) -----------------
  // Iuran khusus ke PEMBANGUNAN & DARURAT agar kantong tsb tidak kosong.
  for (const rt of rts) {
    const ketuaId = ketuaOfRt[rt.id]!;
    for (const p of periods) {
      if (p.month % 3 === 1) {
        const pembId = pocketByRtType.get(`${rt.id}:${PocketType.PEMBANGUNAN}`)!;
        mutByPocket.get(pembId)!.push({
          id: id(), pocketId: pembId, direction: 'MASUK',
          amount: BigInt(50_000 * KK_PER_RT), description: `Iuran pembangunan triwulan ${p.period}`,
          category: 'iuran-khusus', relatedProofId: null, createdById: ketuaId,
          occurredAt: daysFrom(p.dueDate, 5),
        });
        const darId = pocketByRtType.get(`${rt.id}:${PocketType.DARURAT}`)!;
        mutByPocket.get(darId)!.push({
          id: id(), pocketId: darId, direction: 'MASUK',
          amount: BigInt(10_000 * KK_PER_RT), description: `Iuran dana darurat triwulan ${p.period}`,
          category: 'iuran-khusus', relatedProofId: null, createdById: ketuaId,
          occurredAt: daysFrom(p.dueDate, 5),
        });
      }
      // Pengeluaran operasional bulanan.
      const opsId = pocketByRtType.get(`${rt.id}:${PocketType.OPERASIONAL}`)!;
      mutByPocket.get(opsId)!.push({
        id: id(), pocketId: opsId, direction: 'KELUAR',
        amount: BigInt(randomInt(200_000, 600_000)),
        description: pick(['Honor petugas kebersihan', 'Listrik pos ronda', 'Perbaikan lampu jalan', 'ATK & operasional']),
        category: 'operasional', relatedProofId: null, createdById: ketuaId,
        occurredAt: daysFrom(p.dueDate, randomInt(15, 25)),
      });
      // Sesekali santunan dari kantong sosial.
      if (chance(0.15)) {
        const sosId = pocketByRtType.get(`${rt.id}:${PocketType.SOSIAL_KEMATIAN}`)!;
        mutByPocket.get(sosId)!.push({
          id: id(), pocketId: sosId, direction: 'KELUAR',
          amount: BigInt(randomInt(300_000, 800_000)),
          description: 'Santunan duka warga', category: 'sosial',
          relatedProofId: null, createdById: ketuaId,
          occurredAt: daysFrom(p.dueDate, randomInt(1, 27)),
        });
      }
    }
  }

  // Hitung balanceAfter per pocket (urut waktu), clamp KELUAR agar saldo >= 0.
  const mutationRows: Prisma.CashMutationCreateManyInput[] = [];
  const pocketFinalBalance = new Map<string, bigint>();
  for (const [pocketId, list] of mutByPocket) {
    const { rows, finalBalance } = computePocketBalances(list);
    for (const m of rows) {
      mutationRows.push({
        id: m.id,
        pocketId: m.pocketId,
        direction: m.direction as MutationDirection,
        amount: m.amount,
        balanceAfter: m.balanceAfter,
        description: m.description,
        category: m.category,
        relatedProofId: m.relatedProofId,
        createdById: m.createdById,
        occurredAt: m.occurredAt,
      });
    }
    pocketFinalBalance.set(pocketId, finalBalance);
  }

  totalRows += await insertMany('CashMutation', mutationRows, (c) => prisma.cashMutation.createMany({ data: c }));

  // Set saldo akhir tiap kantong = total mutasi.
  for (const [pocketId, bal] of pocketFinalBalance) {
    await prisma.cashPocket.update({ where: { id: pocketId }, data: { balance: bal } });
  }

  // --- 4) Event + RSVP + Attendance ---------------------------------------
  const eventRows: Prisma.EventCreateManyInput[] = [];
  const rsvpRows: Prisma.EventRsvpCreateManyInput[] = [];
  const attRows: Prisma.EventAttendanceCreateManyInput[] = [];
  for (const rt of rts) {
    const ketuaId = ketuaOfRt[rt.id]!;
    const wargaRt = activeWarga.filter((u) => u.rtId === rt.id);
    for (const p of periods) {
      if (p.month % 4 !== 0) continue; // ~3 acara/tahun
      const evId = id();
      const startsAt = daysFrom(p.dueDate, 15);
      const quota = 40;
      eventRows.push({
        id: evId, rtId: rt.id, title: `Kerja Bakti & Rapat ${rt.name} ${p.period}`,
        description: 'Kegiatan rutin warga: kerja bakti dilanjutkan rapat bulanan.',
        startsAt, location: `Balai ${rt.name}`, quota, createdById: ketuaId,
      });
      let rsvpYes = 0;
      for (const w of wargaRt) {
        if (!chance(0.6)) continue;
        const st = pick([RsvpStatus.HADIR, RsvpStatus.HADIR, RsvpStatus.MUNGKIN, RsvpStatus.TIDAK_HADIR]);
        rsvpRows.push({ id: id(), eventId: evId, userId: w.id, status: st, guests: st === RsvpStatus.HADIR ? randomInt(0, 2) : 0 });
        if (st === RsvpStatus.HADIR && rsvpYes < quota && startsAt < NOW && chance(0.85)) {
          attRows.push({ id: id(), eventId: evId, userId: w.id, method: pick([AttendanceMethod.QR, AttendanceMethod.MANUAL]), checkedInAt: startsAt, recordedById: ketuaId });
          rsvpYes++;
        }
      }
    }
  }
  totalRows += await insertMany('Event', eventRows, (c) => prisma.event.createMany({ data: c }));
  totalRows += await insertMany('EventRsvp', rsvpRows, (c) => prisma.eventRsvp.createMany({ data: c }));
  totalRows += await insertMany('EventAttendance', attRows, (c) => prisma.eventAttendance.createMany({ data: c }));

  // --- 5) Announcement + Read ---------------------------------------------
  const annRows: Prisma.AnnouncementCreateManyInput[] = [];
  const readRows: Prisma.AnnouncementReadCreateManyInput[] = [];
  for (const rt of rts) {
    const ketuaId = ketuaOfRt[rt.id]!;
    const wargaRt = activeWarga.filter((u) => u.rtId === rt.id);
    for (const p of periods) {
      if (p.month % 2 !== 0) continue; // ~6/tahun
      const annId = id();
      const level = chance(0.1) ? AnnouncementLevel.PENTING : chance(0.03) ? AnnouncementLevel.DARURAT : AnnouncementLevel.NORMAL;
      annRows.push({ id: annId, rtId: rt.id, level, title: `Pengumuman ${rt.name} ${p.period}`, body: 'Mohon warga memperhatikan jadwal kegiatan dan iuran bulan ini.', createdById: ketuaId, createdAt: daysFrom(p.dueDate, -5) });
      for (const w of wargaRt) {
        if (chance(0.55)) readRows.push({ id: id(), announcementId: annId, userId: w.id, readAt: daysFrom(p.dueDate, -3) });
      }
    }
  }
  totalRows += await insertMany('Announcement', annRows, (c) => prisma.announcement.createMany({ data: c }));
  totalRows += await insertMany('AnnouncementRead', readRows, (c) => prisma.announcementRead.createMany({ data: c }));

  // --- 6) MeetingArchive ---------------------------------------------------
  const meetingRows: Prisma.MeetingArchiveCreateManyInput[] = [];
  for (const rt of rts) {
    const ketuaId = ketuaOfRt[rt.id]!;
    for (const p of periods) {
      if (p.month % 6 !== 0) continue;
      meetingRows.push({ id: id(), rtId: rt.id, title: `Notulen Rapat ${rt.name} ${p.period}`, heldAt: daysFrom(p.dueDate, 15), notesText: 'Pembahasan: laporan keuangan, rencana kegiatan, usulan warga, dan evaluasi kebersihan lingkungan.', attachmentPath: `uploads/seed/notulen-${rt.number}-${p.period}.pdf`, createdById: ketuaId });
    }
  }
  totalRows += await insertMany('MeetingArchive', meetingRows, (c) => prisma.meetingArchive.createMany({ data: c }));

  // --- 7) Complaint + Upvote ----------------------------------------------
  const complaintRows: Prisma.ComplaintCreateManyInput[] = [];
  const upvoteRows: Prisma.ComplaintUpvoteCreateManyInput[] = [];
  const catList = [ComplaintCategory.KEAMANAN, ComplaintCategory.KEBERSIHAN, ComplaintCategory.FASILITAS_UMUM, ComplaintCategory.SOSIAL, ComplaintCategory.LAINNYA];
  for (const rt of rts) {
    const wargaRt = activeWarga.filter((u) => u.rtId === rt.id);
    for (let k = 0; k < 24; k++) {
      const reporter = pick(wargaRt);
      const createdAt = daysFrom(NOW, -randomInt(1, 900));
      const targetHours = pick([24, 48, 72]);
      const status = pick([ComplaintStatus.BARU, ComplaintStatus.DIPROSES, ComplaintStatus.SELESAI, ComplaintStatus.SELESAI, ComplaintStatus.DITOLAK]);
      const cid = id();
      complaintRows.push({
        id: cid, rtId: rt.id, category: pick(catList),
        title: pick(['Lampu jalan mati', 'Sampah menumpuk', 'Saluran air tersumbat', 'Parkir sembarangan', 'Keamanan malam']),
        description: 'Mohon ditindaklanjuti oleh pengurus RT. Terima kasih.',
        isAnonymous: chance(0.25), reporterId: reporter.id, status, targetHours,
        targetDueAt: new Date(createdAt.getTime() + targetHours * 3_600_000),
        resolvedAt: status === ComplaintStatus.SELESAI ? daysFrom(createdAt, randomInt(1, 5)) : null,
        createdAt,
      });
      const voters = wargaRt.filter(() => chance(0.1));
      for (const v of voters) upvoteRows.push({ id: id(), complaintId: cid, userId: v.id });
    }
  }
  totalRows += await insertMany('Complaint', complaintRows, (c) => prisma.complaint.createMany({ data: c }));
  totalRows += await insertMany('ComplaintUpvote', upvoteRows, (c) => prisma.complaintUpvote.createMany({ data: c }));

  // --- 8) LetterRequest ----------------------------------------------------
  const letterRows: Prisma.LetterRequestCreateManyInput[] = [];
  const letterTypes = [LetterType.DOMISILI, LetterType.PENGANTAR_KTP, LetterType.SKTM, LetterType.KETERANGAN_USAHA, LetterType.KELAHIRAN];
  for (const u of activeWarga) {
    if (!chance(0.5)) continue;
    const n = randomInt(1, 2);
    for (let k = 0; k < n; k++) {
      const status = pick([LetterStatus.SELESAI, LetterStatus.SELESAI, LetterStatus.DISETUJUI, LetterStatus.DIPROSES, LetterStatus.DIAJUKAN, LetterStatus.DITOLAK]);
      const done = status === LetterStatus.SELESAI || status === LetterStatus.DISETUJUI;
      letterRows.push({
        id: id(), userId: u.id, type: pick(letterTypes), purpose: 'Keperluan administrasi warga.',
        status, code: `SRT-${randomUUID().slice(0, 8).toUpperCase()}`,
        pdfPath: done ? `uploads/seed/surat-${u.houseCode}-${k}.pdf` : null,
        hash: done ? randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '') : null,
        approvedById: done ? ketuaOfRt[u.rtId!]! : null,
        approvedAt: done ? daysFrom(NOW, -randomInt(1, 400)) : null,
      });
    }
  }
  totalRows += await insertMany('LetterRequest', letterRows, (c) => prisma.letterRequest.createMany({ data: c }));

  // --- 9) BiodataCorrection (nilai lama/baru terenkripsi) ------------------
  const correctionRows: Prisma.BiodataCorrectionCreateManyInput[] = [];
  for (const u of activeWarga.filter(() => chance(0.1))) {
    correctionRows.push({
      id: id(), userId: u.id, field: pick(['phone', 'block']),
      oldValueEnc: encrypt('0812000000'), newValueEnc: encrypt('0813111111'),
      keyVersion, status: pick([CorrectionStatus.DIAJUKAN, CorrectionStatus.DISETUJUI, CorrectionStatus.DITOLAK]),
      requestedById: u.id,
    });
  }
  totalRows += await insertMany('BiodataCorrection', correctionRows, (c) => prisma.biodataCorrection.createMany({ data: c }));

  // --- 10) AuditLog (rantai hash valid) -----------------------------------
  console.log('→ Membangun rantai audit log...');
  const auditRows: Prisma.AuditLogCreateManyInput[] = [];
  let seq = 0n;
  let prevHash = GENESIS_HASH;
  const pushAudit = (e: Omit<AuditEntryInput, 'seq' | 'createdAt'> & { createdAt?: Date }) => {
    seq += 1n;
    const entry: AuditEntryInput = {
      seq,
      actorId: e.actorId,
      action: e.action,
      entity: e.entity,
      entityId: e.entityId,
      rtId: e.rtId,
      payload: e.payload,
      createdAt: e.createdAt ?? NOW,
    };
    const hash = computeAuditHash(prevHash, entry);
    auditRows.push({
      id: id(), seq, actorId: entry.actorId, action: entry.action, entity: entry.entity,
      entityId: entry.entityId, rtId: entry.rtId, payload: entry.payload as Prisma.InputJsonValue,
      prevHash, hash, createdAt: entry.createdAt,
    });
    prevHash = hash;
  };

  for (const rt of rts) pushAudit({ actorId: null, action: 'rt.created', entity: 'RT', entityId: rt.id, rtId: rt.id, payload: { number: rt.number } });
  for (const u of users.filter((x) => x.status === UserStatus.ACTIVE)) {
    pushAudit({ actorId: u.rtId ? ketuaOfRt[u.rtId] ?? null : null, action: 'user.verified', entity: 'User', entityId: u.id, rtId: u.rtId, payload: { role: u.role, rtNumber: u.rtNumber } });
  }
  for (const m of mutationRows) {
    if (m.direction === MutationDirection.KELUAR) {
      pushAudit({ actorId: m.createdById as string, action: 'cash.expense', entity: 'CashMutation', entityId: m.id as string, rtId: null, payload: { amount: Number(m.amount), category: m.category }, createdAt: m.occurredAt as Date });
    }
  }
  for (const a of annRows) pushAudit({ actorId: a.createdById as string, action: 'announcement.created', entity: 'Announcement', entityId: a.id as string, rtId: a.rtId as string, payload: { level: a.level }, createdAt: a.createdAt as Date });
  for (const e of eventRows) pushAudit({ actorId: e.createdById as string, action: 'event.created', entity: 'Event', entityId: e.id as string, rtId: e.rtId as string, payload: { quota: e.quota } });
  for (const l of letterRows.filter((x) => x.approvedById)) pushAudit({ actorId: l.approvedById as string, action: 'letter.approved', entity: 'LetterRequest', entityId: l.id as string, rtId: null, payload: { type: l.type }, createdAt: l.approvedAt as Date });
  // Sampel verifikasi pembayaran (dibatasi agar ringkas).
  let sampled = 0;
  for (const pr of proofRows) {
    if (pr.status !== ProofStatus.DISETUJUI) continue;
    if (sampled >= 2000) break;
    pushAudit({ actorId: pr.verifiedById as string, action: 'payment.verified', entity: 'DuesPaymentProof', entityId: pr.id as string, rtId: null, payload: { amount: Number(pr.amount), method: pr.method }, createdAt: pr.verifiedAt as Date });
    sampled++;
  }

  totalRows += await insertMany('AuditLog', auditRows, (c) => prisma.auditLog.createMany({ data: c }));

  // --- 11) FactRtMetric ----------------------------------------------------
  const metricRows: Prisma.FactRtMetricCreateManyInput[] = [];
  // collection_rate & active_kk per RT per periode (nyata, dari seed).
  const billsByRtPeriod = new Map<string, { total: number; lunas: number }>();
  // hitung dari billRows via pemetaan user->rt
  const userRt = new Map<string, string>();
  for (const u of activeWarga) userRt.set(u.id, u.rtId!);
  for (const b of billRows) {
    const rtId = userRt.get(b.userId as string);
    if (!rtId) continue;
    const key = `${rtId}:${b.period}`;
    const cur = billsByRtPeriod.get(key) ?? { total: 0, lunas: 0 };
    cur.total += 1;
    if (b.status === DuesStatus.LUNAS) cur.lunas += 1;
    billsByRtPeriod.set(key, cur);
  }
  for (const rt of rts) {
    const kk = activeWarga.filter((u) => u.rtId === rt.id).length;
    for (const p of periods) {
      const agg = billsByRtPeriod.get(`${rt.id}:${p.period}`) ?? { total: 0, lunas: 0 };
      const rate = agg.total ? agg.lunas / agg.total : 0;
      metricRows.push({ id: id(), rtId: rt.id, period: p.period, metricKey: 'collection_rate', metricValue: rate.toFixed(4), isSimulated: false });
      metricRows.push({ id: id(), rtId: rt.id, period: p.period, metricKey: 'active_kk', metricValue: kk.toFixed(4), isSimulated: false });
    }
    // Contoh baris proyeksi (isSimulated = true) utk bulan depan.
    metricRows.push({ id: id(), rtId: rt.id, period: '2027-01', metricKey: 'collection_rate_proj', metricValue: '0.7800', isSimulated: true });
  }
  totalRows += await insertMany('FactRtMetric', metricRows, (c) => prisma.factRtMetric.createMany({ data: c }));

  // --------------------------- RINGKASAN ----------------------------------
  const billTotal = billRows.length;
  console.log('\n=== RINGKASAN ===');
  console.log(`Total baris dibuat : ${totalRows.toLocaleString('id-ID')}`);
  console.log('Distribusi tagihan :');
  for (const k of Object.keys(statusCount) as DuesStatus[]) {
    const c = statusCount[k] ?? 0;
    console.log(`  - ${k}: ${c.toLocaleString('id-ID')} (${((c / billTotal) * 100).toFixed(1)}%)`);
  }
  if (totalRows < env.SEED_MIN_ROWS) {
    throw new Error(`Jumlah baris (${totalRows}) di bawah target ${env.SEED_MIN_ROWS}.`);
  }
  console.log('\nAkun demo (password dari DEMO_PASSWORD):');
  console.log('  warga@rt.id | pengurus@rt.id | ketua@rt.id | rw@rt.id | pending@rt.id');
}

main()
  .then(async () => {
    await prisma.$disconnect();
    console.log('\n✓ Seed selesai.');
  })
  .catch(async (e) => {
    console.error('\n✗ Seed gagal:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
