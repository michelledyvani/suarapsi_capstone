import { describe, it, expect } from 'vitest';
import { formatRupiah, duesStatusLabel } from './format';

describe('formatRupiah', () => {
  it('memformat ribuan dengan pemisah titik', () => {
    expect(formatRupiah(1234567)).toBe('Rp1.234.567');
    expect(formatRupiah(0)).toBe('Rp0');
    expect(formatRupiah(15000)).toBe('Rp15.000');
  });
});

describe('duesStatusLabel', () => {
  it('memakai bahasa sehari-hari', () => {
    expect(duesStatusLabel('BELUM_BAYAR')).toBe('Belum Dibayar');
    expect(duesStatusLabel('TERLAMBAT')).toBe('Terlambat');
    expect(duesStatusLabel('MENUNGGU_VERIFIKASI')).toBe('Sedang Dicek Pengurus');
    expect(duesStatusLabel('LUNAS')).toBe('Sudah Lunas');
  });
});
