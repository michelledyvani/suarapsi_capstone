import crypto from 'node:crypto';
const k = () => crypto.randomBytes(32).toString('base64');
Object.assign(process.env, {
  NODE_ENV: 'test', PORT: '4000',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db', DIRECT_URL: 'postgresql://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: k(), JWT_REFRESH_SECRET: k(),
  ACCESS_TOKEN_TTL_MIN: '15', REFRESH_TOKEN_TTL_DAYS: '7',
  LOGIN_MAX_ATTEMPTS: '5', LOGIN_LOCK_MINUTES: '15',
  ENCRYPTION_KEY: k(), ENCRYPTION_KEY_VERSION: '1', BLIND_INDEX_KEY: k(),
  CORS_ORIGINS: 'http://localhost:5173', UPLOAD_DIR: './uploads', MAX_UPLOAD_BYTES: '2097152',
  DEMO_PASSWORD: 'Password#123', SEED_MIN_ROWS: '1',
});
const { buildTestEnv, PASSWORD } = await import('../test/testApp.js');
const env = await buildTestEnv();
env.app.listen(4000, async () => {
  console.log('[mem] backend on http://localhost:4000  (warga1@rt.id / ketua1@rt.id, sandi ' + PASSWORD + ')');
  // Seed 1 aduan agar daftar tidak kosong
  try {
    const r = await fetch('http://localhost:4000/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'warga1@rt.id', password: PASSWORD }) });
    const { accessToken } = await r.json();
    await fetch('http://localhost:4000/api/laporan', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ category: 'KEBERSIHAN', title: 'Sampah menumpuk di pos ronda', description: 'Sudah 3 hari belum diangkut.', isAnonymous: false, targetHours: 48 }) });
    console.log('[mem] seeded 1 aduan');
  } catch (e) { console.log('[mem] seed skip', (e as Error).message); }
});
