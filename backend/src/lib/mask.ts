/** Sensor NIK: tampilkan 4 digit terakhir saja. */
export function maskNik(nik: string | null): string | null {
  if (!nik) return null;
  const last4 = nik.slice(-4);
  return `${'*'.repeat(Math.max(nik.length - 4, 0))}${last4}`;
}

/** Sensor nomor HP: tampilkan 4 digit terakhir. */
export function maskPhone(phone: string | null): string | null {
  if (!phone) return null;
  const last4 = phone.slice(-4);
  return `${'*'.repeat(Math.max(phone.length - 4, 0))}${last4}`;
}
