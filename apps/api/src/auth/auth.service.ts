import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { uuidv7 } from '../common/uuid';
import {
  ALL_PERMISSIONS,
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  isPermissionCode,
  type ChangePasswordInput,
  type CurrentUserDto,
  type LoginInput,
  type PermissionCode,
} from '@magic/shared';
import type { Tenant } from '@prisma/client';
import { APP_ENV, type AppEnv } from '../config/env';
import { DatabaseService, type Tx } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { Errors } from '../common/errors';
import type { AuthUser } from '../common/decorators/access.decorators';
import {
  formatRefreshToken,
  hashesEqual,
  newRefreshSecret,
  parseRefreshToken,
  sha256,
  type AccessTokenPayload,
} from './tokens';

/** إعدادات Argon2id حسب توصيات OWASP. */
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export interface IssuedTokens {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
}

@Injectable()
export class AuthService implements OnModuleInit {
  /** هاش وهمي لموازنة زمن الاستجابة عند عدم وجود الشركة أو المستخدم (منع استنتاج وجود الحساب). */
  private dummyHash = '';

  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await hashPassword('dummy-password-for-timing-1');
  }

  // ===================== الدخول =====================
  async login(input: LoginInput, meta: { ip?: string; userAgent?: string }) {
    const tenant = await this.db.findTenantByCode(input.tenantCode);
    if (!tenant) {
      await argon2.verify(this.dummyHash, input.password).catch(() => false);
      throw Errors.invalidCredentials();
    }

    type Outcome =
      | { ok: true; tokens: IssuedTokens; user: CurrentUserDto }
      | { ok: false; error: ReturnType<typeof Errors.invalidCredentials> };

    // المحاولة الفاشلة تُسجَّل (العداد والقفل والتدقيق) ثم يُرمى الخطأ خارج المعاملة حتى لا تُلغى.
    const outcome: Outcome = await this.db.tx(async (tx) => {
      const user = await tx.user.findUnique({
        where: { tenantId_username: { tenantId: tenant.id, username: input.username } },
      });
      if (!user) {
        await argon2.verify(this.dummyHash, input.password).catch(() => false);
        return { ok: false, error: Errors.invalidCredentials() };
      }

      const passwordOk = await argon2.verify(user.passwordHash, input.password).catch(() => false);
      const now = new Date();

      if (user.lockedUntil && user.lockedUntil > now) {
        // نكشف القفل فقط لمن يعرف كلمة المرور الصحيحة
        return {
          ok: false,
          error: passwordOk ? Errors.accountLocked() : Errors.invalidCredentials(),
        };
      }

      if (!passwordOk || !user.isActive) {
        const failed = passwordOk ? user.failedLoginCount : user.failedLoginCount + 1;
        const lock = failed >= MAX_FAILED_LOGINS;
        await tx.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: lock ? 0 : failed,
            lockedUntil: lock
              ? new Date(now.getTime() + LOCKOUT_MINUTES * 60_000)
              : user.lockedUntil,
          },
        });
        await this.audit.log(tx, {
          tenantId: tenant.id,
          userId: user.id,
          action: lock ? 'auth.account_locked' : 'auth.login_failed',
          entityType: 'user',
          entityId: user.id,
          after: { reason: user.isActive ? 'bad_password' : 'inactive_user' },
        });
        return { ok: false, error: Errors.invalidCredentials() };
      }

      if (tenant.status === 'SUSPENDED') {
        return { ok: false, error: Errors.tenantSuspended() };
      }

      if (argon2.needsRehash(user.passwordHash, ARGON2_OPTIONS)) {
        await tx.user.update({
          where: { id: user.id },
          data: { passwordHash: await hashPassword(input.password) },
        });
      }

      await tx.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
      });
      const tokens = await this.createSession(tx, tenant.id, user.id, meta);
      await this.audit.log(tx, {
        tenantId: tenant.id,
        userId: user.id,
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
      });
      const dto = await this.buildCurrentUser(tx, tenant, user.id);
      return { ok: true, tokens, user: dto };
    }, tenant.id);

    if (!outcome.ok) throw outcome.error;
    return outcome;
  }

  // ===================== التجديد مع التدوير =====================
  async refresh(rawToken: string | undefined, meta: { ip?: string; userAgent?: string }) {
    const parsed = parseRefreshToken(rawToken);
    if (!parsed) throw Errors.unauthorized('انتهت الجلسة. سجّل الدخول من جديد');

    type Outcome =
      { ok: true; tokens: IssuedTokens; user: CurrentUserDto } | { ok: false; error: Error };

    const outcome: Outcome = await this.db.tx(async (tx) => {
      const session = await tx.userSession.findUnique({ where: { id: parsed.sessionId } });
      const expired = Errors.unauthorized('انتهت الجلسة. سجّل الدخول من جديد');
      if (!session || session.revokedAt || session.expiresAt <= new Date()) {
        return { ok: false, error: expired };
      }
      if (!hashesEqual(session.refreshTokenHash, sha256(parsed.secret))) {
        // رمز قديم استُخدم مرة ثانية ⇒ احتمال سرقة: نُلغي الجلسة بالكامل
        await tx.userSession.update({
          where: { id: session.id },
          data: { revokedAt: new Date(), revokedReason: 'reuse_detected' },
        });
        await this.audit.log(tx, {
          tenantId: parsed.tenantId,
          userId: session.userId,
          action: 'auth.refresh_reuse_detected',
          entityType: 'session',
          entityId: session.id,
        });
        return { ok: false, error: expired };
      }

      const [user, tenant] = await Promise.all([
        tx.user.findUnique({ where: { id: session.userId } }),
        tx.tenant.findUnique({ where: { id: parsed.tenantId } }),
      ]);
      if (!user || !user.isActive || !tenant) return { ok: false, error: expired };
      if (tenant.status === 'SUSPENDED') return { ok: false, error: Errors.tenantSuspended() };

      const { secret, hash } = newRefreshSecret();
      const refreshExpiresAt = new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
      await tx.userSession.update({
        where: { id: session.id },
        data: {
          refreshTokenHash: hash,
          lastUsedAt: new Date(),
          expiresAt: refreshExpiresAt,
          ip: meta.ip?.slice(0, 64),
          userAgent: meta.userAgent,
        },
      });
      const tokens: IssuedTokens = {
        ...this.signAccess({ sub: user.id, tid: tenant.id, sid: session.id }),
        refreshToken: formatRefreshToken(tenant.id, session.id, secret),
        refreshExpiresAt,
      };
      return { ok: true, tokens, user: await this.buildCurrentUser(tx, tenant, user.id) };
    }, parsed.tenantId);

    if (!outcome.ok) throw outcome.error;
    return outcome;
  }

  // ===================== الخروج =====================
  async logout(rawToken: string | undefined, authSessionId?: string, authTenantId?: string) {
    const parsed = parseRefreshToken(rawToken);
    const tenantId = authTenantId ?? parsed?.tenantId;
    const sessionId = authSessionId ?? parsed?.sessionId;
    if (!tenantId || !sessionId) return;
    await this.db.tx(async (tx) => {
      const session = await tx.userSession.findUnique({ where: { id: sessionId } });
      if (!session || session.revokedAt) return;
      // بدون رمز دخول صالح: يجب أن يطابق سر رمز التجديد حتى لا يُلغي أحد جلسة غيره
      if (
        !authSessionId &&
        !(parsed && hashesEqual(session.refreshTokenHash, sha256(parsed.secret)))
      ) {
        return;
      }
      await tx.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), revokedReason: 'logout' },
      });
      await this.audit.log(tx, {
        tenantId,
        userId: session.userId,
        action: 'auth.logout',
        entityType: 'session',
        entityId: session.id,
      });
    }, tenantId);
  }

  // ===================== تغيير كلمة المرور =====================
  async changePassword(user: AuthUser, input: ChangePasswordInput): Promise<void> {
    await this.db.tx(async (tx) => {
      const row = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
      const ok = await argon2.verify(row.passwordHash, input.currentPassword).catch(() => false);
      if (!ok) throw Errors.badRequest('كلمة المرور الحالية غير صحيحة');
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await hashPassword(input.newPassword),
          passwordChangedAt: new Date(),
        },
      });
      // إلغاء كل الجلسات الأخرى؛ الجلسة الحالية تبقى
      await tx.userSession.updateMany({
        where: { userId: user.id, revokedAt: null, id: { not: user.sessionId } },
        data: { revokedAt: new Date(), revokedReason: 'password_changed' },
      });
      await this.audit.log(tx, {
        action: 'auth.password_changed',
        entityType: 'user',
        entityId: user.id,
      });
    });
  }

  // ===================== التحقق من كل طلب =====================
  verifyAccessToken(token: string): AccessTokenPayload | null {
    try {
      const p = this.jwt.verify<AccessTokenPayload>(token);
      return p.sub && p.tid && p.sid ? p : null;
    } catch {
      return null;
    }
  }

  /**
   * تحميل المستخدم وصلاحياته من قاعدة البيانات مع كل طلب:
   * أي إلغاء لجلسة أو تعطيل لمستخدم أو سحب صلاحية أو إيقاف شركة يسري فورًا.
   */
  async resolveAuthUser(p: AccessTokenPayload): Promise<AuthUser | 'suspended' | null> {
    return this.db.tx(async (tx) => {
      const [session, tenant, user] = await Promise.all([
        tx.userSession.findUnique({ where: { id: p.sid } }),
        tx.tenant.findUnique({ where: { id: p.tid } }),
        tx.user.findUnique({
          where: { id: p.sub },
          include: {
            roles: { include: { role: { include: { permissions: true } } } },
            branches: true,
          },
        }),
      ]);
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        session.userId !== p.sub
      ) {
        return null;
      }
      if (!tenant || !user || !user.isActive) return null;
      if (tenant.status === 'SUSPENDED') return 'suspended';

      const isOwner = user.roles.some((ur) => ur.role.isSystem);
      const permissions = new Set<PermissionCode>(
        isOwner
          ? ALL_PERMISSIONS
          : user.roles.flatMap((ur) =>
              ur.role.permissions.map((rp) => rp.permission).filter(isPermissionCode),
            ),
      );
      return {
        id: user.id,
        tenantId: tenant.id,
        sessionId: session.id,
        username: user.username,
        isOwner,
        permissions,
        branchIds: user.branches.map((b) => b.branchId),
      };
    }, p.tid);
  }

  async me(user: AuthUser): Promise<CurrentUserDto> {
    return this.db.tx(async (tx) => {
      const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: user.tenantId } });
      return this.buildCurrentUser(tx, tenant, user.id);
    });
  }

  // ===================== مساعدات =====================
  private async createSession(
    tx: Tx,
    tenantId: string,
    userId: string,
    meta: { ip?: string; userAgent?: string },
  ): Promise<IssuedTokens> {
    const sessionId = uuidv7();
    const { secret, hash } = newRefreshSecret();
    const refreshExpiresAt = new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    await tx.userSession.create({
      data: {
        id: sessionId,
        tenantId,
        userId,
        refreshTokenHash: hash,
        expiresAt: refreshExpiresAt,
        ip: meta.ip?.slice(0, 64),
        userAgent: meta.userAgent?.slice(0, 300),
      },
    });
    return {
      ...this.signAccess({ sub: userId, tid: tenantId, sid: sessionId }),
      refreshToken: formatRefreshToken(tenantId, sessionId, secret),
      refreshExpiresAt,
    };
  }

  private signAccess(payload: AccessTokenPayload) {
    return { accessToken: this.jwt.sign(payload), expiresIn: this.env.ACCESS_TOKEN_TTL_SECONDS };
  }

  private async buildCurrentUser(tx: Tx, tenant: Tenant, userId: string): Promise<CurrentUserDto> {
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        roles: { include: { role: { include: { permissions: true } } } },
        branches: true,
      },
    });
    const isOwner = user.roles.some((ur) => ur.role.isSystem);
    const permissions = isOwner
      ? [...ALL_PERMISSIONS]
      : [
          ...new Set(
            user.roles.flatMap((ur) =>
              ur.role.permissions.map((rp) => rp.permission).filter(isPermissionCode),
            ),
          ),
        ];
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      isOwner,
      permissions,
      branchIds: user.branches.map((b) => b.branchId),
      tenant: {
        id: tenant.id,
        code: tenant.code,
        name: tenant.name,
        status: tenant.status,
        defaultCurrency: tenant.defaultCurrency,
        locale: tenant.locale,
        timezone: tenant.timezone,
      },
    };
  }
}
