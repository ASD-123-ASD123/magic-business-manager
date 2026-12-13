/**
 * بيانات تجريبية للتطوير فقط: شركة "magic-demo" بمالك admin / Magic12345
 * ودور "كاشير" وفرع ثانٍ. يتخطى الإنشاء إذا كانت الشركة موجودة.
 */
import { PrismaClient } from '@prisma/client';
import { provisionTenant } from '../src/platform/tenant-provisioning';

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('MIGRATION_DATABASE_URL is required');
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    if (await prisma.tenant.findUnique({ where: { code: 'magic-demo' } })) {
      console.log('Seed already applied (magic-demo exists)');
      return;
    }
    const { tenant } = await provisionTenant(prisma, {
      code: 'magic-demo',
      name: 'MAGIC للتجارة (تجريبي)',
      ownerUsername: 'admin',
      ownerFullName: 'مدير النظام',
      ownerPassword: 'Magic12345',
    });
    await prisma.branch.create({
      data: {
        tenantId: tenant.id,
        code: 'BR2',
        name: 'فرع مدينة نصر',
        governorate: 'القاهرة',
        city: 'مدينة نصر',
      },
    });
    await prisma.role.create({
      data: {
        tenantId: tenant.id,
        name: 'كاشير',
        description: 'موظف نقطة البيع',
        permissions: {
          create: [{ permission: 'branches.view' }],
        },
      },
    });
    console.log('✔ Seeded tenant magic-demo — login: magic-demo / admin / Magic12345');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
