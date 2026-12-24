/**
 * Validasi berkas bukti bayar berdasarkan MAGIC BYTE (bukan hanya ekstensi/mime
 * dari klien) dan penghapusan metadata (EXIF/XMP/teks) tanpa dependensi native.
 * Dukungan: JPEG & PNG.
 */
export type ImageKind = 'jpeg' | 'png';

export interface SanitizeResult {
  buffer: Buffer;
  mime: string;
  ext: string;
  kind: ImageKind;
}

export class InvalidImageError extends Error {}

const JPEG_SIG = [0xff, 0xd8, 0xff];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function detectImageKind(buf: Buffer): ImageKind | null {
  if (buf.length >= 3 && JPEG_SIG.every((b, i) => buf[i] === b)) return 'jpeg';
  if (buf.length >= 8 && PNG_SIG.every((b, i) => buf[i] === b)) return 'png';
  return null;
}

/** Buang segmen APPn (kecuali APP0/JFIF) & COM dari JPEG -> menghapus EXIF/XMP/ICC. */
function stripJpeg(buf: Buffer): Buffer {
  const out: Buffer[] = [Buffer.from([0xff, 0xd8])]; // SOI
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; } // lewati byte pengisi
    let marker = buf[i + 1]!;
    while (marker === 0xff && i + 1 < buf.length) { i++; marker = buf[i + 1]!; }

    if (marker === 0xd9) break; // EOI
    if (marker === 0xda) { out.push(buf.subarray(i)); break; } // SOS -> salin sisa apa adanya
    if (marker >= 0xd0 && marker <= 0xd7) { i += 2; continue; } // RSTn (tanpa panjang)

    const len = buf.readUInt16BE(i + 2);
    const segment = buf.subarray(i, i + 2 + len);
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const isCom = marker === 0xfe;
    const keep = !((isApp && marker !== 0xe0) || isCom); // buang APP1..APP15 & COM
    if (keep) out.push(segment);
    i += 2 + len;
  }
  return Buffer.concat(out);
}

const PNG_DROP = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);

/** Buang chunk metadata ancillary dari PNG. */
function stripPng(buf: Buffer): Buffer {
  const out: Buffer[] = [buf.subarray(0, 8)]; // signature
  let i = 8;
  while (i + 8 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('ascii', i + 4, i + 8);
    const end = i + 12 + len; // len + type(4) + data + crc(4)
    if (end > buf.length) break;
    if (!PNG_DROP.has(type)) out.push(buf.subarray(i, end));
    if (type === 'IEND') break;
    i = end;
  }
  return Buffer.concat(out);
}

/**
 * Validasi + bersihkan. Melempar InvalidImageError bila bukan JPEG/PNG asli.
 */
export function sanitizeImage(buf: Buffer): SanitizeResult {
  const kind = detectImageKind(buf);
  if (!kind) throw new InvalidImageError('Berkas bukan gambar JPEG/PNG yang sah.');
  if (kind === 'jpeg') return { buffer: stripJpeg(buf), mime: 'image/jpeg', ext: 'jpg', kind };
  return { buffer: stripPng(buf), mime: 'image/png', ext: 'png', kind };
}
