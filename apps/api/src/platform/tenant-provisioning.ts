import { PrismaClient, type TenantStatus } from '@prisma/client';
import {
  DEFAULTS,
  OWNER_ROLE_NAME,
  tenantCodeSchema,
  usernameSchema,
  passwordSchema,
} from '@magic/shared';
import { hashPassword } from '../auth/auth.service';

/**
 * إنشاء شركة جديدة (عملية على مستوى المنصة).
 * تعمل باتصال المالك (MIGRATION_DATABASE_URL) لأن دور التطبيق لا يملك صلاحية إنشاء شركات.
 * مستقبلًا: تُستدعى من لوحة مدير المنصة ونظام الاشتراكات.
 */
export interface ProvisionTenantInput {
  code: string;
  name: string;
  ownerUsername: string;
  ownerFullName: string;
  ownerPassword: string;
  status?: TenantStatus;
  planCode?: string;
}

export async function provisionTenant(owner: PrismaClient, input: ProvisionTenantInput) {
  const code = tenantCodeSchema.parse(input.code);
  const username = usernameSchema.parse(input.ownerUsername);
  passwordSchema.parse(input.ownerPassword);
  const passwordHash = await hashPassword(input.ownerPassword);

  return owner.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        code,
        name: input.name,
        status: input.status ?? 'ACTIVE',
        planCode: input.planCode ?? 'standard',
        defaultCurrency: DEFAULTS.currency,
        locale: DEFAULTS.locale,
        timezone: DEFAULTS.timezone,
      },
    });
    const role = await tx.role.create({
      data: {
        tenantId: tenant.id,
        name: OWNER_ROLE_NAME,
        description: 'دور نظامي يملك كل الصلاحيات',
        isSystem: true,
      },
    });
    const branch = await tx.branch.create({
      data: { tenantId: tenant.id, code: 'MAIN', name: 'الفرع الرئيسي' },
    });
    const user = await tx.user.create({
      data: {
        tenantId: tenant.id,
        username,
        fullName: input.ownerFullName,
        passwordHash,
        roles: { create: { roleId: role.id } },
        branches: { create: { branchId: branch.id } },
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: tenant.id,
        action: 'tenant.provisioned',
        entityType: 'tenant',
        entityId: tenant.id,
        after: { code, name: input.name, owner: username },
      },
    });
    return { tenant, ownerRole: role, mainBranch: branch, owner: user };
  });
}
