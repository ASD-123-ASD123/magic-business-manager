import { Injectable, Logger, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ACCESS_KEY, type AccessRule, type AuthUser } from '../decorators/access.decorators';
import { AuthService } from '../../auth/auth.service';
import { getContext } from '../context/request-context';
import { Errors } from '../errors';

/**
 * الحارس العام لكل الطلبات — بالترتيب:
 *  1) المسار يجب أن يعلن قاعدة وصول، وإلا يُرفض (Default Deny).
 *  2) التحقق من توقيع رمز الدخول وصلاحيته.
 *  3) تحميل الجلسة والمستخدم والشركة من قاعدة البيانات (إلغاء/تعطيل/إيقاف يسري فورًا).
 *  4) ضبط سياق الشركة للطلب — المصدر الوحيد لـ tenantId في النظام.
 *  5) فحص الصلاحيات المطلوبة.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rule) {
      this.logger.error(
        `Route ${context.getClass().name}.${context.getHandler().name} has no access declaration — denied`,
      );
      throw Errors.forbidden();
    }
    if (rule.kind === 'public') return true;

    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    const payload = token ? this.auth.verifyAccessToken(token) : null;
    if (!payload) throw Errors.unauthorized();

    const user = await this.auth.resolveAuthUser(payload);
    if (user === 'suspended') throw Errors.tenantSuspended();
    if (!user) throw Errors.unauthorized('انتهت الجلسة. سجّل الدخول من جديد');

    const ctx = getContext();
    ctx.tenantId = user.tenantId;
    ctx.userId = user.id;
    ctx.sessionId = user.sessionId;
    req.user = user;

    if (rule.kind === 'permissions' && !rule.permissions.every((p) => user.permissions.has(p))) {
      throw Errors.forbidden();
    }
    return true;
  }
}
