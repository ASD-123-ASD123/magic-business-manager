import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateUserInput,
  PaginationInput,
  ResetPasswordInput,
  UpdateUserInput,
} from '@magic/shared';
import { DatabaseService, type Tx } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { hashPassword } from '../auth/auth.service';
import { Errors } from '../common/errors';
import type { AuthUser } from '../common/decorators/access.decorators';

const userSelect = {
  id: true,
  username: true,
  fullName: true,
  email: true,
  phone: true,
  isActive: true,
  lastLoginAt: true,
  lockedUntil: true,
  createdAt: true,
  updatedAt: true,
  roles: { select: { role: { select: { id: true, name: true, isSystem: true } } } },
  branches: { select: { branch: { select: { id: true, code: true, name: true } } } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toDto(u: UserRow) {
  const { roles, branches, ...rest } = u;
  return {
    ...rest,
    isOwner: roles.some((r) => r.role.isSystem),
    roles: roles.map((r) => r.role),
    branches: branches.map((b) => b.branch),
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list(q: PaginationInput) {
    return this.db.tx(async (tx) => {
      const where: Prisma.UserWhereInput = q.search
        ? {
            OR: [
              { username: { contains: q.search, mode: 'insensitive' } },
              { fullName: { contains: q.search, mode: 'insensitive' } },
            ],
          }
        : {};
      const [items, total] = await Promise.all([
        tx.user.findMany({
          where,
          select: userSelect,
          orderBy: { createdAt: 'asc' },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        tx.user.count({ where }),
      ]);
      return { items: items.map(toDto), total, page: q.page, pageSize: q.pageSize };
    });
  }

  get(id: string) {
    return this.db.tx(async (tx) => {
      // RLS: مستخدم من شركة أخرى ببساطة "غير موجود"
      const u = await tx.user.findUnique({ where: { id }, select: userSelect });
      if (!u) throw Errors.notFound('المستخدم');
      return toDto(u);
    });
  }

  create(actor: AuthUser, input: CreateUserInput) {
    return this.db.tx(async (tx) => {
      await this.assertCanAssignRoles(tx, actor, input.roleIds, []);
      await this.assertBranchesExist(tx, input.branchIds);
      const exists = await tx.user.findUnique({
        where: { tenantId_username: { tenantId: actor.tenantId, username: input.username } },
        select: { id: true },
      });
      if (exists) throw Errors.conflict('اسم المستخدم مستخدم من قبل');

      const user = await tx.user.create({
        data: {
          tenantId: actor.tenantId,
          username: input.username,
          fullName: input.fullName,
          email: input.email ?? null,
          phone: input.phone ?? null,
          passwordHash: await hashPassword(input.password),
          roles: { create: input.roleIds.map((roleId) => ({ roleId })) },
          branches: {
            create: input.branchIds.map((branchId) => ({ branchId })),
          },
        },
        select: userSelect,
      });
      const dto = toDto(user);
      await this.audit.log(tx, {
        action: 'users.create',
        entityType: 'user',
        entityId: user.id,
        after: dto,
      });
      return dto;
    });
  }

  update(actor: AuthUser, id: string, input: UpdateUserInput) {
    return this.db.tx(async (tx) => {
      const current = await tx.user.findUnique({ where: { id }, select: userSelect });
      if (!current) throw Errors.notFound('المستخدم');
      const before = toDto(current);

      // لا يعدّل حساب المالك إلا مالك
      if (before.isOwner && !actor.isOwner)
        throw Errors.forbidden('تعديل حساب المالك متاح للمالك فقط');
      if (input.isActive === false && id === actor.id) {
        throw Errors.badRequest('لا يمكنك تعطيل حسابك');
      }

      const currentRoleIds = before.roles.map((r) => r.id);
      if (input.roleIds) {
        const added = input.roleIds.filter((r) => !currentRoleIds.includes(r));
        const removed = currentRoleIds.filter((r) => !input.roleIds!.includes(r));
        await this.assertCanAssignRoles(tx, actor, added, removed);
      }
      if (input.branchIds) await this.assertBranchesExist(tx, input.branchIds);

      await tx.user.update({
        where: { id },
        data: {
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          isActive: input.isActive,
          ...(input.isActive === true ? { lockedUntil: null, failedLoginCount: 0 } : {}),
        },
      });
      if (input.roleIds) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({
          data: input.roleIds.map((roleId) => ({ tenantId: actor.tenantId, userId: id, roleId })),
        });
      }
      if (input.branchIds) {
        await tx.userBranch.deleteMany({ where: { userId: id } });
        await tx.userBranch.createMany({
          data: input.branchIds.map((branchId) => ({
            tenantId: actor.tenantId,
            userId: id,
            branchId,
          })),
        });
      }

      await this.assertActiveOwnerRemains(tx);
      if (input.isActive === false) await this.revokeSessions(tx, id, 'user_deactivated');

      const after = toDto(await tx.user.findUniqueOrThrow({ where: { id }, select: userSelect }));
      await this.audit.log(tx, {
        action: 'users.update',
        entityType: 'user',
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }

  resetPassword(actor: AuthUser, id: string, input: ResetPasswordInput) {
    return this.db.tx(async (tx) => {
      const current = await tx.user.findUnique({ where: { id }, select: userSelect });
      if (!current) throw Errors.notFound('المستخدم');
      if (toDto(current).isOwner && !actor.isOwner) {
        throw Errors.forbidden('إعادة تعيين كلمة مرور المالك متاحة للمالك فقط');
      }
      await tx.user.update({
        where: { id },
        data: {
          passwordHash: await hashPassword(input.newPassword),
          passwordChangedAt: new Date(),
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      await this.revokeSessions(tx, id, 'password_reset');
      await this.audit.log(tx, {
        action: 'users.reset_password',
        entityType: 'user',
        entityId: id,
      });
    });
  }

  // ---------------- قواعد منع تصعيد الصلاحيات ----------------

  /**
   * - دور المالك (النظامي) لا يمنحه أو يسحبه إلا مالك.
   * - غير المالك لا يمنح أو يسحب دورًا يحتوي صلاحية لا يملكها هو.
   * - الأدوار يجب أن تكون من نفس الشركة (RLS يُخفي غيرها فتظهر كغير موجودة).
   */
  private async assertCanAssignRoles(tx: Tx, actor: AuthUser, added: string[], removed: string[]) {
    const ids = [...new Set([...added, ...removed])];
    if (ids.length === 0) return;
    const roles = await tx.role.findMany({
      where: { id: { in: ids } },
      include: { permissions: true },
    });
    if (roles.length !== ids.length) throw Errors.badRequest('دور غير موجود');
    if (actor.isOwner) return;
    for (const role of roles) {
      if (role.isSystem) throw Errors.forbidden('منح أو سحب دور المالك متاح للمالك فقط');
      const missing = role.permissions.filter((p) => !actor.permissions.has(p.permission as never));
      if (missing.length) {
        throw Errors.forbidden(
          `لا يمكنك منح أو سحب الدور «${role.name}» لأنه يحتوي صلاحيات لا تملكها`,
        );
      }
    }
  }

  private async assertBranchesExist(tx: Tx, branchIds: string[]) {
    if (branchIds.length === 0) return;
    const count = await tx.branch.count({ where: { id: { in: branchIds } } });
    if (count !== new Set(branchIds).size) throw Errors.badRequest('فرع غير موجود');
  }

  private async assertActiveOwnerRemains(tx: Tx) {
    const owners = await tx.user.count({
      where: { isActive: true, roles: { some: { role: { isSystem: true } } } },
    });
    if (owners === 0) throw Errors.badRequest('يجب أن يبقى مالك واحد نشط على الأقل للشركة');
  }

  private revokeSessions(tx: Tx, userId: string, reason: string) {
    return tx.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }
}
