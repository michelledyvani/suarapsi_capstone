import { env } from '../config/env.js';
import { AppError } from '../middleware/error.js';
import { encrypt, blindIndex, currentKeyVersion } from '../lib/crypto.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signAccessToken } from '../lib/jwt.js';
import { generateRefreshToken, hashToken, newFamilyId } from '../lib/tokens.js';
import { verifyTotp } from '../lib/totp.js';
import type {
  RefreshTokenRepo,
  RtRepo,
  UserRepo,
} from '../repositories/interfaces.js';
import type { AuditService } from './auditService.js';
import type { RegisterInput, LoginInput } from '../validation/auth.schemas.js';
import type { UserRecord } from '../types/domain.js';

export interface AuthContext {
  userAgent?: string | null;
  ip?: string | null;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string; // mentah, untuk cookie
  user: PublicUser;
}
export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}
export interface PublicUser {
  id: string;
  email: string;
  role: UserRecord['role'];
  status: UserRecord['status'];
  rtId: string | null;
  fullName: string;
  block: string | null;
  houseCode: string | null;
}

export interface AuthServiceDeps {
  userRepo: UserRepo;
  rtRepo: RtRepo;
  refreshRepo: RefreshTokenRepo;
  audit: AuditService;
}

export interface AuthService {
  register(input: RegisterInput): Promise<{ id: string; status: string }>;
  login(input: LoginInput, ctx: AuthContext): Promise<LoginResult>;
  refresh(rawToken: string | undefined, ctx: AuthContext): Promise<RefreshResult>;
  logout(rawToken: string | undefined): Promise<void>;
  me(userId: string): Promise<PublicUser>;
}

const toPublic = (u: UserRecord): PublicUser => ({
  id: u.id,
  email: u.email,
  role: u.role,
  status: u.status,
  rtId: u.rtId,
  fullName: u.fullName,
  block: u.block,
  houseCode: u.houseCode,
});

const INVALID_CREDS = new AppError(401, 'AUTH', 'Email atau kata sandi salah.');

export function makeAuthService(deps: AuthServiceDeps): AuthService {
  const { userRepo, rtRepo, refreshRepo, audit } = deps;

  function accessFor(u: Pick<UserRecord, 'id' | 'role' | 'rtId'>) {
    return signAccessToken({ sub: u.id, role: u.role, rtId: u.rtId });
  }

  async function issueRefresh(user: UserRecord, familyId: string, ctx: AuthContext) {
    const raw = generateRefreshToken();
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    const record = await refreshRepo.create({
      userId: user.id,
      tokenHash: hashToken(raw),
      familyId,
      expiresAt,
      userAgent: ctx.userAgent ?? null,
      ip: ctx.ip ?? null,
    });
    return { raw, record };
  }

  return {
    async register(input) {
      const rt = await rtRepo.findByJoinCode(input.rtJoinCode.trim());
      if (!rt) throw new AppError(400, 'KODE_RT', 'Kode RT tidak dikenali. Mohon periksa kembali.');

      const nikIndex = blindIndex(input.nik);
      if (await userRepo.findByNikBlindIndex(nikIndex)) {
        throw new AppError(409, 'NIK_TERDAFTAR', 'NIK sudah terdaftar di sistem.');
      }
      if (await userRepo.findByEmail(input.email.toLowerCase())) {
        throw new AppError(409, 'EMAIL_TERDAFTAR', 'Email sudah terdaftar.');
      }

      const user = await userRepo.createPending({
        email: input.email.toLowerCase(),
        passwordHash: await hashPassword(input.password),
        rtId: rt.id,
        fullName: input.fullName,
        nikEnc: encrypt(input.nik),
        kkEnc: encrypt(input.kk),
        phoneEnc: encrypt(input.phone),
        keyVersion: currentKeyVersion(),
        nikBlindIndex: nikIndex,
        privacyConsentAt: new Date(),
      });

      await audit.append({
        actorId: user.id,
        action: 'user.registered',
        entity: 'User',
        entityId: user.id,
        rtId: rt.id,
        payload: { rtNumber: rt.number },
      });

      return { id: user.id, status: user.status };
    },

    async login(input, ctx) {
      const user = await userRepo.findByEmail(input.email.toLowerCase());
      if (!user) {
        // Hash dummy agar waktu respons mirip (anti user enumeration).
        await verifyPassword(
          '$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
          input.password,
        );
        throw INVALID_CREDS;
      }

      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
        throw new AppError(
          429,
          'TERKUNCI',
          `Akun terkunci sementara karena terlalu banyak percobaan. Coba lagi dalam ${mins} menit.`,
        );
      }

      const okPass = await verifyPassword(user.passwordHash, input.password);
      if (!okPass) {
        const nextCount = user.failedLoginCount + 1;
        const locked = nextCount >= env.LOGIN_MAX_ATTEMPTS;
        await userRepo.recordLoginFailure(
          user.id,
          locked ? 0 : nextCount,
          locked ? new Date(Date.now() + env.LOGIN_LOCK_MINUTES * 60_000) : null,
        );
        if (locked) {
          await audit.append({
            actorId: user.id, action: 'user.locked', entity: 'User', entityId: user.id,
            rtId: user.rtId, payload: { minutes: env.LOGIN_LOCK_MINUTES },
          });
          throw new AppError(
            429, 'TERKUNCI',
            `Akun terkunci sementara karena ${env.LOGIN_MAX_ATTEMPTS} kali salah. Coba lagi dalam ${env.LOGIN_LOCK_MINUTES} menit.`,
          );
        }
        throw INVALID_CREDS;
      }

      // Kredensial benar -> reset counter.
      if (user.failedLoginCount > 0 || user.lockedUntil) await userRepo.recordLoginSuccess(user.id);

      if (user.status === 'PENDING') {
        throw new AppError(403, 'MENUNGGU_VERIFIKASI', 'Akun Anda menunggu persetujuan Ketua RT.');
      }
      if (user.status === 'ERASED') {
        throw new AppError(403, 'NONAKTIF', 'Akun ini sudah tidak aktif.');
      }

      // Gerbang MFA (hanya jika diaktifkan pengguna) — aditif, tak memengaruhi login tanpa MFA.
      if (user.mfaEnabled && user.mfaSecret) {
        if (!input.code) {
          throw new AppError(401, 'MFA_DIPERLUKAN', 'Masukkan kode dari aplikasi authenticator Anda.');
        }
        if (!verifyTotp(user.mfaSecret, input.code)) {
          throw new AppError(401, 'MFA_SALAH', 'Kode verifikasi salah atau kedaluwarsa. Coba lagi.');
        }
      }

      const familyId = newFamilyId();
      const { raw: refreshToken } = await issueRefresh(user, familyId, ctx);
      await audit.append({
        actorId: user.id, action: 'user.login', entity: 'User', entityId: user.id,
        rtId: user.rtId, payload: {},
      });
      return { accessToken: accessFor(user), refreshToken, user: toPublic(user) };
    },

    async refresh(rawToken, ctx) {
      if (!rawToken) throw new AppError(401, 'SESI', 'Sesi tidak valid. Silakan masuk kembali.');
      const existing = await refreshRepo.findByHash(hashToken(rawToken));
      if (!existing) throw new AppError(401, 'SESI', 'Sesi tidak valid. Silakan masuk kembali.');

      if (existing.expiresAt.getTime() < Date.now()) {
        throw new AppError(401, 'SESI', 'Sesi sudah berakhir. Silakan masuk kembali.');
      }

      if (existing.revokedAt) {
        // Token yang sudah dirotasi dipakai ulang -> indikasi pencurian token.
        if (existing.replacedById) {
          await refreshRepo.revokeFamily(existing.familyId);
          await audit.append({
            actorId: existing.userId, action: 'token.reuse_detected', entity: 'RefreshToken',
            entityId: existing.id, rtId: null, payload: { familyId: existing.familyId },
          });
        }
        throw new AppError(401, 'SESI', 'Sesi tidak valid. Silakan masuk kembali.');
      }

      const user = await userRepo.findById(existing.userId);
      if (!user || user.status !== 'ACTIVE') {
        await refreshRepo.revoke(existing.id);
        throw new AppError(401, 'SESI', 'Sesi tidak valid. Silakan masuk kembali.');
      }

      // Rotasi: buat token baru di family yang sama, cabut yang lama.
      const { raw, record: created } = await issueRefresh(user, existing.familyId, ctx);
      await refreshRepo.markReplaced(existing.id, created.id);
      await refreshRepo.revoke(existing.id);

      return { accessToken: accessFor(user), refreshToken: raw };
    },

    async logout(rawToken) {
      if (!rawToken) return;
      const existing = await refreshRepo.findByHash(hashToken(rawToken));
      if (existing && !existing.revokedAt) await refreshRepo.revoke(existing.id);
    },

    async me(userId) {
      const user = await userRepo.findById(userId);
      if (!user) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pengguna tidak ditemukan.');
      return toPublic(user);
    },
  };
}
