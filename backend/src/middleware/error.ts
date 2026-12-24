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
    this.status = status;
    this.code = code;
    this.friendly = friendly;
  }
}

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Halaman tidak ditemukan.' } });
}

/** Global error handler: selalu kirim pesan ramah, sembunyikan detail teknis. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: {
        code: 'VALIDASI',
        message: 'Ada isian yang belum benar. Mohon periksa kembali.',
        fields: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      },
    });
  }
  if (err instanceof MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran berkas terlalu besar (maksimal 2 MB).'
        : 'Berkas yang diunggah tidak valid.';
    return res.status(400).json({ error: { code: 'UNGGAH', message } });
  }
  if (err instanceof InvalidImageError) {
    return res.status(400).json({
      error: { code: 'BERKAS', message: 'Berkas harus berupa foto JPG atau PNG yang sah.' },
    });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.friendly } });
  }
  // eslint-disable-next-line no-console
  console.error('[UNHANDLED]', err);
  return res.status(500).json({
    error: { code: 'KESALAHAN', message: 'Maaf, terjadi gangguan. Silakan coba lagi beberapa saat.' },
  });
}
