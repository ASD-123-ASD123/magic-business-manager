import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { getContext, requireTenantId } from '../common/context/request-context';
import { DatabaseService, type Tx } from '../database/database.service';
import type { PaginationInput } from '@magic/shared';

export interface AuditEntry {
  action: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  /** يُمرَّر صراحةً فقط في مسارات الدخول قبل اكتمال سياق الطلب */
  tenantId?: string;
  userId?: string | null;
}

/** حقول لا تُسجَّل أبدًا في سجل التدقيق. */
const SECRET_KEYS = new Set([
  'passwordHash',
  'password',
  'refreshTokenHash',
  'newPassword',
  'currentPassword',
]);

function scrub(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(
    JSON.stringify(value, (k, v) => (SECRET_KEYS.has(k) ? undefined : v)),
  ) as Prisma.InputJsonValue;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  /** يُكتب داخل نفس معاملة العملية: إما أن تُسجَّل العملية وسجلها معًا أو لا شيء. */
  async log(tx: Tx, entry: AuditEntry): Promise<void> {
    const ctx = getContext();
    await tx.auditLog.create({
      data: {
        tenantId: entry.tenantId ?? requireTenantId(),
        userId: entry.userId === undefined ? (ctx.userId ?? null) : entry.userId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        before: scrub(entry.before),
        after: scrub(entry.after),
        ip: ctx.ip?.slice(0, 64),
        userAgent: ctx.userAgent,
      },
    });
  }

  async list(q: PaginationInput & { action?: string; entityType?: string; userId?: string }) {
    return this.db.tx(async (tx) => {
      const where: Prisma.AuditLogWhereInput = {
        action: q.action ? { startsWith: q.action } : undefined,
        entityType: q.entityType,
        userId: q.userId,
      };
      const [items, total] = await Promise.all([
        tx.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (q.page - 1) * q.pageSize,
          take: q.pageSize,
        }),
        tx.auditLog.count({ where }),
      ]);
      const userIds = [...new Set(items.map((i) => i.userId).filter((v): v is string => !!v))];
      const users = await tx.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, username: true, fullName: true },
      });
      const byId = new Map(users.map((u) => [u.id, u]));
      return {
        items: items.map((i) => ({ ...i, user: i.userId ? (byId.get(i.userId) ?? null) : null })),
        total,
        page: q.page,
        pageSize: q.pageSize,
      };
    });
  }
}
