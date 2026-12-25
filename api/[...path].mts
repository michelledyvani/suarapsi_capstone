// Vercel serverless entry — membungkus aplikasi Express.
// Memakai DYNAMIC import() (bukan import statis) agar tetap bisa memuat backend
// yang ber-format ES Module, baik ketika Vercel meng-compile fungsi ini sebagai
// CommonJS maupun ESM. import() native didukung di kedua format, sehingga tidak
// terjadi lagi ERR_REQUIRE_ESM (require() of ES Module).
//
// Impor dari HASIL BUILD backend (dist/src/*.js). App di-cache antar invocation
// "hangat" supaya PrismaClient tidak dibuat ulang tiap request.

type Handler = (req: unknown, res: unknown) => void;

let appPromise: Promise<Handler> | null = null;

async function getApp(): Promise<Handler> {
  if (!appPromise) {
    appPromise = (async () => {
      const [{ createApp }, { services }, { prisma }] = await Promise.all([
        import('../backend/dist/src/app.js'),
        import('../backend/dist/src/container.js'),
        import('../backend/dist/src/lib/prisma.js'),
      ]);
      return createApp(services, {
        async pingDb() {
          await prisma.$queryRaw`SELECT 1`;
        },
      }) as unknown as Handler;
    })();
  }
  return appPromise;
}

export default async function handler(req: unknown, res: unknown): Promise<void> {
  const app = await getApp();
  app(req, res);
}
