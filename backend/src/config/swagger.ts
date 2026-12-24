/** Dokumen OpenAPI untuk Swagger UI di /api/docs. */
export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'API Sistem Manajemen RT Digital',
    version: '0.2.0',
    description:
      'API manajemen RT/RW. Tahap 2: autentikasi, refresh rotation, RBAC, ' +
      'verifikasi warga, dan verifikasi rantai audit.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Cek kesehatan layanan & koneksi DB',
        tags: ['Sistem'],
        responses: { 200: { description: 'Sehat' }, 503: { description: 'DB tidak terjangkau' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Registrasi warga (Kode RT + persetujuan privasi)',
        tags: ['Auth'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['rtJoinCode', 'email', 'password', 'fullName', 'nik', 'kk', 'phone', 'agreePrivacy'],
                properties: {
                  rtJoinCode: { type: 'string', example: 'RT01-1234' },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  fullName: { type: 'string' },
                  nik: { type: 'string', example: '3501010000000001' },
                  kk: { type: 'string', example: '3501010000000002' },
                  phone: { type: 'string', example: '081234567890' },
                  agreePrivacy: { type: 'boolean', example: true },
                },
              },
            },
          },
        },
        responses: { 201: { description: 'Terdaftar (status PENDING)' }, 400: { description: 'Validasi/Kode RT salah' }, 409: { description: 'Email/NIK sudah terdaftar' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Masuk (set cookie refresh HttpOnly, kembalikan access token)',
        tags: ['Auth'],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string' }, password: { type: 'string' } } } } },
        },
        responses: { 200: { description: 'Berhasil' }, 401: { description: 'Kredensial salah' }, 403: { description: 'Menunggu verifikasi' }, 429: { description: 'Terkunci/terlalu banyak percobaan' } },
      },
    },
    '/auth/refresh': {
      post: { summary: 'Perbarui access token (rotasi refresh token)', tags: ['Auth'], responses: { 200: { description: 'Token baru' }, 401: { description: 'Sesi tidak valid' } } },
    },
    '/auth/logout': {
      post: { summary: 'Keluar (cabut refresh token)', tags: ['Auth'], responses: { 204: { description: 'Berhasil' } } },
    },
    '/auth/me': {
      get: { summary: 'Profil pengguna saat ini', tags: ['Auth'], security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' }, 401: { description: 'Belum login' } } },
    },
    '/admin/warga': {
      get: { summary: 'Daftar warga PENDING (hanya KETUA_RT, RT sendiri)', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' }, 403: { description: 'Akses ditolak' } } },
    },
    '/admin/warga/{id}/verify': {
      post: { summary: 'Verifikasi warga (hanya KETUA_RT)', tags: ['Admin'], security: [{ bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Terverifikasi' }, 403: { description: 'Akses ditolak' }, 404: { description: 'Bukan warga RT Anda' } } },
    },
    '/audit/verify': {
      get: { summary: 'Verifikasi keutuhan rantai audit', tags: ['Audit'], security: [{ bearerAuth: [] }], responses: { 200: { description: 'Rantai utuh' }, 409: { description: 'Terdeteksi manipulasi' } } },
    },
    '/executive/sie': {
      get: { summary: 'Dashboard eksekutif (KETUA_RT scope sendiri, KETUA_RW baca semua)', tags: ['Executive'], security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' }, 403: { description: 'WARGA/PENGURUS ditolak' } } },
    },
  },
  tags: [{ name: 'Sistem' }, { name: 'Auth' }, { name: 'Admin' }, { name: 'Audit' }, { name: 'Executive' }],
} as const;
