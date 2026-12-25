/**
 * Skrip ETL + rekonsiliasi saldo (jalur terjadwal opsional untuk SIE).
 * Jalankan dari folder backend:  npm run etl           (periode berjalan)
 *                                npm run etl 2026-12    (periode tertentu)
 * Butuh variabel .env (DATABASE_URL dll). Dimuat otomatis dari backend/.env bila ada.
 */
import { readFileSync, existsSync } from 'node:fs';

// Pemuat .env minimal (tanpa dependensi) — hanya mengisi var yang belum ada.
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, '');
  }
}

const { runEtlAndReconcile } = await import('../src/services/etlService.js');
const { currentPeriod } = await import('../src/services/dashboardService.js');

const period = process.argv[2] ?? currentPeriod();
try {
  const result = await runEtlAndReconcile(period);
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
} catch (e) {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
}
