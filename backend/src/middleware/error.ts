import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { MulterError } from 'multer';
import { InvalidImageError } from '../lib/imageSanitize.js';

/** Error aplikasi dengan status + pesan ramah untuk warga (tanpa istilah teknis). */
export class AppError extends Error {
  status: number;
  friendly: string;
  code: string;
  constructor(status: number, code: string, friendly: string, message?: string) {
    super(message ?? friendly);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.friendly = friendly;
  }
}

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Halaman tidak ditemukan.' } });
}

// Pencocokan berbasis bentuk/nama, bukan `instanceof`.
// Di bundel serverless (Vercel), satu class bisa termuat dari dua salinan modul
// sehingga `instanceof` gagal dan semua error jatuh ke 500. Cek nama + properti lebih tahan banting.
function isZod(e: any): boolean {
  return e instanceof ZodError || (e?.name === 'ZodError' && Array.isArray(e?.issues));
}
function isMulter(e: any): boolean {
  return e instanceof MulterError || (e?.name === 'MulterError' && typeof e?.code === 'string');
}
function isInvalidImage(e: any): boolean {
  return e instanceof InvalidImageError || e?.name === 'InvalidImageError';
}
function isAppError(e: any): boolean {
  return (
    e instanceof AppError ||
    (e?.name === 'AppError' && typeof e?.status === 'number' && typeof e?.friendly === 'string')
  );
}

/** Global error handler: selalu kirim pesan ramah, sembunyikan detail teknis. */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const e = err as any;

  if (isZod(e)) {
    const issues = Array.isArray(e?.issues) ? e.issues : [];
    return res.status(400).json({
      error: {
        code: 'VALIDASI',
        message: 'Ada isian yang belum benar. Mohon periksa kembali.',
        fields: issues.map((i: any) => ({ field: (i?.path ?? []).join('.'), message: i?.message })),
      },
    });
  }
  if (isMulter(e)) {
    const message =
      e.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran berkas terlalu besar (maksimal 2 MB).'
        : 'Berkas yang diunggah tidak valid.';
    return res.status(400).json({ error: { code: 'UNGGAH', message } });
  }
  if (isInvalidImage(e)) {
    return res.status(400).json({
      error: { code: 'BERKAS', message: 'Berkas harus berupa foto JPG atau PNG yang sah.' },
    });
  }
  if (isAppError(e)) {
    return res.status(e.status).json({ error: { code: e.code, message: e.friendly } });
  }
  // eslint-disable-next-line no-console
  console.error('[UNHANDLED]', err);
  // Debug hanya saat header x-debug: 1 (dipakai untuk diagnosa; tidak bocor ke pengguna biasa).
  const wantDebug = req.headers['x-debug'] === '1';
  return res.status(500).json({
    error: {
      code: 'KESALAHAN',
      message: 'Maaf, terjadi gangguan. Silakan coba lagi beberapa saat.',
      ...(wantDebug
        ? { debug: { name: e?.name ?? null, msg: String(e?.message ?? e).slice(0, 400) } }
        : {}),
    },
  });
}
