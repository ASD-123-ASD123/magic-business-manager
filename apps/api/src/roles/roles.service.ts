import { Injectable } from '@nestjs/common';
import { ALL_PERMISSIONS, type CreateRoleInput, type UpdateRoleInput } from '@magic/shared';
import { DatabaseService } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { Errors } from '../common/errors';
import type { AuthUser } from '../common/decorators/access.decorators';

const roleInclude = { permissions: true, _count: { select: { users: true } } } as const;

type RoleRow = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: { permission: string }[];
  _count: { users: number };
};

function toDto(r: RoleRow) {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    // دور المالك يملك كل الصلاحيات ضمنيًا
    permissions: r.isSystem ? [...ALL_PERMISSIONS] : r.permissions.map((p) => p.permission),
    userCount: r._count.users,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

@Injectable()
export class RolesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.db.tx(async (tx) => {
      const roles = await tx.role.findMany({
        include: roleInclude,
        orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
      });
      return roles.map(toDto);
    });
  }

  get(id: string) {
    return this.db.tx(async (tx) => {
      const r = await tx.role.findUnique({ where: { id }, include: roleInclude });
      if (!r) throw Errors.notFound('الدور');
      return toDto(r);
    });
  }

  create(actor: AuthUser, input: CreateRoleInput) {
    this.assertCanGrant(actor, input.permissions);
    return this.db.tx(async (tx) => {
      const dup = await tx.role.findUnique({
        where: { tenantId_name: { tenantId: actor.tenantId, name: input.name } },
      });
      if (dup) throw Errors.conflict('يوجد دور بنفس الاسم');
      const role = await tx.role.create({
        data: {
          tenantId: actor.tenantId,
          name: input.name,
          description: input.description ?? null,
          permissions: {
            create: [...new Set(input.permissions)].map((permission) => ({ permission })),
          },
        },
        include: roleInclude,
      });
      const dto = toDto(role);
      await this.audit.log(tx, {
        action: 'roles.create',
        entityType: 'role',
        entityId: role.id,
        after: dto,
      });
      return dto;
    });
  }

  update(actor: AuthUser, id: string, input: UpdateRoleInput) {
    return this.db.tx(async (tx) => {
      const current = await tx.role.findUnique({ where: { id }, include: roleInclude });
      if (!current) throw Errors.notFound('الدور');
      if (current.isSystem) throw Errors.forbidden('لا يمكن تعديل دور المالك');
      const before = toDto(current);

      if (input.permissions) {
        const next = new Set<string>(input.permissions);
        const prev = new Set<string>(before.permissions);
        const changed = [...next]
          .filter((p) => !prev.has(p))
          .concat([...prev].filter((p) => !next.has(p)));
        this.assertCanGrant(actor, changed);
      }
      if (input.name && input.name !== current.name) {
        const dup = await tx.role.findUnique({
          where: { tenantId_name: { tenantId: actor.tenantId, name: input.name } },
        });
        if (dup) throw Errors.conflict('يوجد دور بنفس الاسم');
      }

      await tx.role.update({
        where: { id },
        data: { name: input.name, description: input.description },
      });
      if (input.permissions) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        await tx.rolePermission.createMany({
          data: [...new Set(input.permissions)].map((permission) => ({
            tenantId: actor.tenantId,
            roleId: id,
            permission,
          })),
        });
      }
      const after = toDto(await tx.role.findUniqueOrThrow({ where: { id }, include: roleInclude }));
      await this.audit.log(tx, {
        action: 'roles.update',
        entityType: 'role',
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }

  remove(id: string) {
    return this.db.tx(async (tx) => {
      const current = await tx.role.findUnique({ where: { id }, include: roleInclude });
      if (!current) throw Errors.notFound('الدور');
      if (current.isSystem) throw Errors.forbidden('لا يمكن حذف دور المالك');
      if (current._count.users > 0) throw Errors.conflict('لا يمكن حذف دور مُسند لمستخدمين');
      await tx.role.delete({ where: { id } });
      await this.audit.log(tx, {
        action: 'roles.delete',
        entityType: 'role',
        entityId: id,
        before: toDto(current),
      });
    });
  }

  /** غير المالك لا يستطيع منح أو سحب صلاحية لا يملكها (منع تصعيد الصلاحيات). */
  private assertCanGrant(actor: AuthUser, permissions: string[]) {
    if (actor.isOwner) return;
    const missing = permissions.filter((p) => !actor.permissions.has(p as never));
    if (missing.length) throw Errors.forbidden('لا يمكنك منح أو سحب صلاحيات لا تملكها');
  }
}
