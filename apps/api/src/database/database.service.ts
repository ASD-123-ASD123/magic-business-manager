import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient, type Tenant } from '@prisma/client';
import { APP_ENV, type AppEnv } from '../config/env';
import { requireTenantId } from '../common/context/request-context';

export type Tx = Prisma.TransactionClient;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * نقطة الوصول الوحيدة لقاعدة البيانات في الخادم.
 *
 * لا تكشف عميل Prisma مباشرة: كل وصول لبيانات الشركات يمر عبر tx()،
 * التي تفتح معاملة وتضبط app.tenant_id قبل أي استعلام، فتطبّق PostgreSQL سياسات RLS.
 * الإعداد محلي للمعاملة (set_config(..., true)) فلا يتسرب بين الطلبات عبر الـ connection pool.
 */
@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly client: PrismaClient;

  constructor(@Inject(APP_ENV) env: AppEnv) {
    this.client = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }

  /**
   * تنفيذ عمل داخل معاملة مقيّدة بشركة.
   * tenantId الافتراضي: شركة سياق الطلب الحالي؛ إن لم يوجد يُرفض التنفيذ.
   * تمرير tenantId صراحةً مسموح فقط لمسارات المصادقة التي تثبت الشركة بنفسها (الدخول والتجديد).
   */
  async tx<T>(
    fn: (tx: Tx) => Promise<T>,
    tenantId: string = requireTenantId(),
    options?: { isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<T> {
    if (!UUID_RE.test(tenantId)) throw new Error('Invalid tenant id');
    return this.client.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return fn(tx);
    }, options);
  }

  /** قراءة شركة بالكود (جدول tenants مقروء للجميع؛ لازم لشاشة الدخول). */
  findTenantByCode(code: string): Promise<Tenant | null> {
    return this.client.tenant.findUnique({ where: { code } });
  }

  async ping(): Promise<boolean> {
    await this.client.$queryRaw`SELECT 1`;
    return true;
  }
}
