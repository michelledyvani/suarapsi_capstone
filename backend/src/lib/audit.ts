import { createHash } from 'node:crypto';

export const GENESIS_HASH = 'GENESIS';

export interface AuditEntryInput {
  seq: bigint;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  rtId: string | null;
  payload: unknown; // WAJIB tanpa data pribadi
  createdAt: Date;
}

/**
 * JSON kanonik: kunci objek diurutkan agar hash deterministik lintas proses.
 */
function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`)
    .join(',')}}`;
}

/**
 * Hash rantai: H_n = SHA256( prevHash + canonical(entry) ).
 * Mengikat setiap baris ke baris sebelumnya -> manipulasi terdeteksi.
 */
export function computeAuditHash(prevHash: string, entry: AuditEntryInput): string {
  const body = canonicalize({
    seq: entry.seq.toString(),
    actorId: entry.actorId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    rtId: entry.rtId,
    payload: entry.payload,
    createdAt: entry.createdAt.toISOString(),
  });
  return createHash('sha256').update(prevHash).update(body).digest('hex');
}

/**
 * Verifikasi keutuhan rantai pada daftar baris terurut (seq menaik).
 * Mengembalikan indeks baris pertama yang rusak, atau -1 bila valid.
 */
export function verifyChain(
  rows: Array<AuditEntryInput & { prevHash: string; hash: string }>,
): number {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.prevHash !== expectedPrev) return i;
    const h = computeAuditHash(row.prevHash, row);
    if (h !== row.hash) return i;
    expectedPrev = row.hash;
  }
  return -1;
}
