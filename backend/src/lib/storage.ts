import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { env } from '../config/env.js';

const UPLOAD_ROOT = path.resolve(env.UPLOAD_DIR);

/** Simpan buffer bukti bayar; kembalikan nama berkas (relatif). */
export async function saveUploadBuffer(buffer: Buffer, ext: string): Promise<string> {
  await mkdir(UPLOAD_ROOT, { recursive: true });
  const filename = `${randomUUID()}.${ext}`;
  await writeFile(path.join(UPLOAD_ROOT, filename), buffer);
  return filename;
}

/** Resolusi path aman di dalam folder uploads (cegah path traversal). */
export function resolveUploadPath(stored: string): string {
  const safe = path.basename(stored); // buang komponen direktori
  return path.join(UPLOAD_ROOT, safe);
}
