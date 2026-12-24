import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('menampilkan label ramah untuk LUNAS', () => {
    render(<StatusBadge status="LUNAS" />);
    expect(screen.getByText('Sudah Lunas')).toBeInTheDocument();
  });

  it('memiliki aria-label status untuk aksesibilitas', () => {
    render(<StatusBadge status="TERLAMBAT" />);
    const el = screen.getByRole('status');
    expect(el).toHaveAttribute('aria-label', 'Status: Terlambat');
  });

  it('tidak menampilkan istilah teknis', () => {
    render(<StatusBadge status="MENUNGGU_VERIFIKASI" />);
    expect(screen.getByText('Sedang Dicek Pengurus')).toBeInTheDocument();
    expect(screen.queryByText(/MENUNGGU_VERIFIKASI/)).toBeNull();
  });
});
