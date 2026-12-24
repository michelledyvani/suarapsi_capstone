import multer from 'multer';
import { env } from '../config/env.js';

/**
 * Unggah bukti bayar: simpan di memori (divalidasi magic-byte & dibersihkan
 * EXIF sebelum ditulis ke disk). Batas ukuran dari env (default 2 MB).
 */
export const uploadProof = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1 },
}).single('file');
