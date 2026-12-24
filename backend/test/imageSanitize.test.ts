import { describe, it, expect } from 'vitest';
import { detectImageKind, sanitizeImage, InvalidImageError } from '../src/lib/imageSanitize.js';

describe('Validasi & pembersihan gambar', () => {
  it('mengenali JPEG & PNG dari magic byte', () => {
    expect(detectImageKind(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe('jpeg');
    expect(detectImageKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(detectImageKind(Buffer.from('hello world'))).toBeNull();
  });

  it('menolak berkas non-gambar', () => {
    expect(() => sanitizeImage(Buffer.from('bukan gambar'))).toThrow(InvalidImageError);
  });

  it('menghapus segmen EXIF (APP1) dari JPEG', () => {
    // SOI + APP1(EXIF) + EOI
    const app1Payload = Buffer.from('Exif\0\0rahasia-exif');
    const len = app1Payload.length + 2;
    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8]), // SOI
      Buffer.from([0xff, 0xe1, (len >> 8) & 0xff, len & 0xff]),
      app1Payload,
      Buffer.from([0xff, 0xd9]), // EOI
    ]);
    expect(jpeg.includes(Buffer.from('rahasia-exif'))).toBe(true);
    const out = sanitizeImage(jpeg);
    expect(out.kind).toBe('jpeg');
    expect(out.buffer.includes(Buffer.from('rahasia-exif'))).toBe(false);
    expect(out.buffer.includes(Buffer.from('Exif'))).toBe(false);
  });

  it('menghapus chunk tEXt dari PNG', () => {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const mkChunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
      return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)]);
    };
    const png = Buffer.concat([
      sig,
      mkChunk('IHDR', Buffer.alloc(13)),
      mkChunk('tEXt', Buffer.from('Comment\0rahasia-teks')),
      mkChunk('IEND', Buffer.alloc(0)),
    ]);
    expect(png.includes(Buffer.from('rahasia-teks'))).toBe(true);
    const out = sanitizeImage(png);
    expect(out.buffer.includes(Buffer.from('rahasia-teks'))).toBe(false);
  });
});
