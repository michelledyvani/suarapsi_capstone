import { test, expect, request } from '@playwright/test';

const API = process.env.E2E_API_URL ?? 'http://localhost:4000';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'GantiAku#2026';

test('beranda menampilkan status layanan', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Sistem Manajemen RT Digital/i })).toBeVisible();
});

test('alur login API + akses dashboard (KETUA_RT)', async () => {
  const ctx = await request.newContext({ baseURL: API });

  // login
  const login = await ctx.post('/api/auth/login', { data: { email: 'ketua@rt.id', password: DEMO_PASSWORD } });
  expect(login.ok()).toBeTruthy();
  const { accessToken } = await login.json();
  expect(accessToken).toBeTruthy();

  // dashboard eksekutif
  const sie = await ctx.get('/api/executive/sie', { headers: { Authorization: `Bearer ${accessToken}` } });
  expect(sie.ok()).toBeTruthy();
  const body = await sie.json();
  expect(Array.isArray(body.kpis)).toBeTruthy();
  expect(body.kpis.length).toBe(6);

  // warga ditolak dari dashboard
  const wLogin = await ctx.post('/api/auth/login', { data: { email: 'warga@rt.id', password: DEMO_PASSWORD } });
  const { accessToken: wToken } = await wLogin.json();
  const denied = await ctx.get('/api/executive/sie', { headers: { Authorization: `Bearer ${wToken}` } });
  expect(denied.status()).toBe(403);

  await ctx.dispose();
});
