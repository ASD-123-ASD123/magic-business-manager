import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { PermissionCode } from '@magic/shared';

/**
 * إعلانات الوصول — كل مسار يجب أن يحمل واحدًا منها بالضبط (Default Deny).
 * المسار بلا إعلان يُرفض تلقائيًا، ويوجد اختبار آلي يفحص ذلك.
 */
export const ACCESS_KEY = 'magic:access';

export type AccessRule =
  | { kind: 'public' }
  | { kind: 'authenticated' }
  | { kind: 'permissions'; permissions: PermissionCode[] };

/** مسار عام بدون دخول (الدخول، الصحة). */
export const Public = () => SetMetadata(ACCESS_KEY, { kind: 'public' } satisfies AccessRule);

/** أي مستخدم مسجل دخوله (مثل: بياناتي، تغيير كلمة مروري). */
export const AuthenticatedOnly = () =>
  SetMetadata(ACCESS_KEY, { kind: 'authenticated' } satisfies AccessRule);

/** يتطلب كل الصلاحيات المذكورة. */
export const RequirePermissions = (...permissions: [PermissionCode, ...PermissionCode[]]) =>
  SetMetadata(ACCESS_KEY, { kind: 'permissions', permissions } satisfies AccessRule);

/** المستخدم الموثَّق للطلب الحالي. */
export interface AuthUser {
  id: string;
  tenantId: string;
  sessionId: string;
  username: string;
  isOwner: boolean;
  permissions: ReadonlySet<PermissionCode>;
  branchIds: readonly string[];
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
  return req.user;
});
