import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { services } from './container.js';

const app = createApp(services, {
  async pingDb() {
    await prisma.$queryRaw`SELECT 1`;
  },
});

const server = app.listen(env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`▶ API berjalan di http://localhost:${env.PORT}`);
  // eslint-disable-next-line no-console
  console.log(`  Dokumentasi: http://localhost:${env.PORT}/api/docs`);
  // eslint-disable-next-line no-console
  console.log(`  Health     : http://localhost:${env.PORT}/api/health`);
});

async function shutdown(signal: string) {
  // eslint-disable-next-line no-console
  console.log(`\n${signal} diterima, menutup server...`);
  server.close(() => void 0);
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
