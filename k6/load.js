import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * Uji beban k6 — target p95 < 500 ms (sesuai spesifikasi).
 * Jalankan dengan backend hidup + database ter-seed:
 *   BASE_URL=http://localhost:4000 DEMO_PASSWORD=... k6 run k6/load.js
 */
const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000';
const DEMO_PASSWORD = __ENV.DEMO_PASSWORD || 'GantiAku#2026';

export const options = {
  stages: [
    { duration: '20s', target: 20 },
    { duration: '40s', target: 50 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // p95 < 500 ms
    http_req_failed: ['rate<0.01'],
  },
};

export function setup() {
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email: 'ketua@rt.id', password: DEMO_PASSWORD }), {
    headers: { 'Content-Type': 'application/json' },
  });
  return { token: res.json('accessToken') };
}

export default function (data) {
  const authHeaders = { headers: { Authorization: `Bearer ${data.token}` } };

  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  // Endpoint list ber-pagination (server-side) + dashboard KPI (live query).
  const bills = http.get(`${BASE_URL}/api/admin/keuangan/tagihan?page=1&pageSize=20`, authHeaders);
  check(bills, { 'tagihan 200': (r) => r.status === 200 });

  const sie = http.get(`${BASE_URL}/api/executive/sie`, authHeaders);
  check(sie, { 'dashboard 200': (r) => r.status === 200 });

  sleep(1);
}
