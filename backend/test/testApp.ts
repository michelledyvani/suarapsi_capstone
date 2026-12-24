import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { buildServices } from '../src/services/index.js';
import { hashPassword } from '../src/lib/password.js';
import { blindIndex } from '../src/lib/crypto.js';
import { createInMemoryRepos } from './inMemoryRepos.js';

export const PASSWORD = 'Password#123';

export interface TestEnv {
  app: Express;
  repos: ReturnType<typeof createInMemoryRepos>['repos'];
  store: ReturnType<typeof createInMemoryRepos>['_store'];
  mem: ReturnType<typeof createInMemoryRepos>;
  ids: {
    rt1: string;
    rt2: string;
    rt1JoinCode: string;
    ketua1: string;
    warga1: string;
    warga2: string;
    warga3: string;
    pengurus1: string;
    pending1: string;
    rw: string;
    ketua2: string;
    pending2: string;
    bill1: string;
    bill2: string;
  };
}

/** Bangun aplikasi lengkap dengan repo in-memory + data uji. */
export async function buildTestEnv(): Promise<TestEnv> {
  const mem = createInMemoryRepos();
  const rt1 = mem.addRt(1, 'RT01-1234');
  const rt2 = mem.addRt(2, 'RT02-5678');
  const pwd = await hashPassword(PASSWORD);

  const ketua1 = mem.addUser({ email: 'ketua1@rt.id', passwordHash: pwd, role: 'KETUA_RT', rtId: rt1.id, nikBlindIndex: blindIndex('1000000000000001') });
  const warga1 = mem.addUser({ email: 'warga1@rt.id', passwordHash: pwd, role: 'WARGA', rtId: rt1.id, houseCode: 'W-005', nikBlindIndex: blindIndex('1000000000000002'), nik: '3501010000009999', phone: '081298765432' });
  const warga3 = mem.addUser({ email: 'warga3@rt.id', passwordHash: pwd, role: 'WARGA', rtId: rt1.id, houseCode: 'W-006', nikBlindIndex: blindIndex('1000000000000009') });
  const pengurus1 = mem.addUser({ email: 'pengurus1@rt.id', passwordHash: pwd, role: 'PENGURUS', rtId: rt1.id, nikBlindIndex: blindIndex('1000000000000003') });
  const pending1 = mem.addUser({ email: 'pending1@rt.id', passwordHash: pwd, role: 'WARGA', status: 'PENDING', rtId: rt1.id, nikBlindIndex: blindIndex('1000000000000004') });
  const rw = mem.addUser({ email: 'rw@rt.id', passwordHash: pwd, role: 'KETUA_RW', rtId: null, nikBlindIndex: blindIndex('1000000000000005') });
  const ketua2 = mem.addUser({ email: 'ketua2@rt.id', passwordHash: pwd, role: 'KETUA_RT', rtId: rt2.id, nikBlindIndex: blindIndex('1000000000000006') });
  const pending2 = mem.addUser({ email: 'pending2@rt.id', passwordHash: pwd, role: 'WARGA', status: 'PENDING', rtId: rt2.id, nikBlindIndex: blindIndex('1000000000000007') });
  const warga2 = mem.addUser({ email: 'warga2@rt.id', passwordHash: pwd, role: 'WARGA', rtId: rt2.id, houseCode: 'W-061', nikBlindIndex: blindIndex('1000000000000008') });

  // 4 kantong kas per RT
  const POCKETS = ['OPERASIONAL', 'SOSIAL_KEMATIAN', 'PEMBANGUNAN', 'DARURAT'] as const;
  for (const rt of [rt1, rt2]) for (const t of POCKETS) mem.addPocket(rt.id, t, 0n);

  // Tagihan contoh (KAS_RT -> kantong OPERASIONAL)
  const due = new Date(Date.UTC(2026, 11, 10));
  const bill1 = mem.addBill({ userId: warga1.id, pos: 'KAS_RT', period: '2026-12', amount: 15_000n, dueDate: due });
  const bill2 = mem.addBill({ userId: warga2.id, pos: 'KAS_RT', period: '2026-12', amount: 15_000n, dueDate: due });

  const services = buildServices(mem.repos);
  const app = createApp(services, { pingDb: async () => {} });

  return {
    app,
    repos: mem.repos,
    store: mem._store,
    mem,
    ids: {
      rt1: rt1.id, rt2: rt2.id, rt1JoinCode: 'RT01-1234',
      ketua1: ketua1.id, warga1: warga1.id, warga2: warga2.id, warga3: warga3.id, pengurus1: pengurus1.id,
      pending1: pending1.id, rw: rw.id, ketua2: ketua2.id, pending2: pending2.id,
      bill1: bill1.id, bill2: bill2.id,
    },
  };
}
