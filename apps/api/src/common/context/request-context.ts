import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/**
 * سياق الطلب الحالي. يُنشأ لكل طلب HTTP بشكل منفصل (AsyncLocalStorage)،
 * فلا يمكن أن تتسرب هوية شركة أو مستخدم من طلب إلى آخر حتى مع التزامن.
 *
 * tenantId يُضبط فقط من حارس المصادقة بعد التحقق من توقيع رمز الدخول.
 */
export interface RequestContext {
  tenantId?: string;
  userId?: string;
  sessionId?: string;
  ip?: string;
  userAgent?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  storage.run({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) }, next);
}

export function getContext(): RequestContext {
  return storage.getStore() ?? {};
}

/** يُستخدم في السكربتات والاختبارات لتشغيل كود داخل سياق محدد. */
export function runWithContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export class MissingTenantContextError extends Error {
  constructor() {
    super('Tenant context is missing — refusing to access tenant data');
  }
}

/** يرجع شركة السياق الحالي أو يرفض (Fail Closed). */
export function requireTenantId(): string {
  const tenantId = getContext().tenantId;
  if (!tenantId) throw new MissingTenantContextError();
  return tenantId;
}
