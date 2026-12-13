/**
 * إنشاء شركة جديدة من سطر الأوامر:
 *   pnpm --filter @magic/api tenant:create -- --code acme --name "شركة أكمي" \
 *        --owner admin --owner-name "مدير النظام" --password "StrongPass123"
 */
import { PrismaClient } from '@prisma/client';
import { parseArgs } from 'node:util';
import { provisionTenant } from '../src/platform/tenant-provisioning';

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: {
      code: { type: 'string' },
      name: { type: 'string' },
      owner: { type: 'string', default: 'admin' },
      'owner-name': { type: 'string', default: 'مدير النظام' },
      password: { type: 'string' },
      status: { type: 'string', default: 'ACTIVE' },
    },
  });
  if (!values.code || !values.name || !values.password) {
    console.error(
      'Usage: tenant:create --code <code> --name <name> --password <password> [--owner admin]',
    );
    process.exit(1);
  }
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('MIGRATION_DATABASE_URL is required');
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  try {
    const r = await provisionTenant(prisma, {
      code: values.code,
      name: values.name,
      ownerUsername: values.owner!,
      ownerFullName: values['owner-name']!,
      ownerPassword: values.password,
      status: values.status as 'ACTIVE' | 'TRIAL' | 'SUSPENDED',
    });
    console.log(`✔ Tenant created: ${r.tenant.code} (${r.tenant.id}) — owner: ${r.owner.username}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
