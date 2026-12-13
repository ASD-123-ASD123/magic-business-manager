/**
 * اختبارات العزل على مستوى قاعدة البيانات مباشرة (Row-Level Security)
 * باتصال دور التطبيق magic_app — وهي الطبقة التي تحمي حتى لو أخطأ الكود.
 */
import type { PrismaClient } from '@prisma/client';
import { appClient, makeTenant, ownerClient } from './helpers';

describe('Row-Level Security (database)', () => {
  let owner: PrismaClient;
  let app: PrismaClient;
  let A: Awaited<ReturnType<typeof makeTenant>>;
  let B: Awaited<ReturnType<typeof makeTenant>>;

  const asTenant = <T>(tenantId: string | null, fn: (tx: PrismaClient) => Promise<T>) =>
    app.$transaction(async (tx) => {
      if (tenantId) await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return fn(tx as unknown as PrismaClient);
    });

  beforeAll(async () => {
    owner = ownerClient();
    app = appClient();
    A = await makeTenant(owner, 'rls-a');
    B = await makeTenant(owner, 'rls-b');
  });

  afterAll(async () => {
    await owner.$disconnect();
    await app.$disconnect();
  });

  it('app role is not superuser, not owner and cannot bypass RLS', async () => {
    const [role] = await app.$queryRaw<{ rolsuper: boolean; rolbypassrls: boolean }[]>`
      SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
  });

  it('every table except tenants/_prisma_migrations has forced RLS with tenant_isolation policy', async () => {
    const tables = await owner.$queryRaw<
      {
        relname: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
        has_policy: boolean;
      }[]
    >`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
             EXISTS (SELECT 1 FROM pg_policies p WHERE p.tablename = c.relname AND p.policyname = 'tenant_isolation') AS has_policy
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname NOT IN ('_prisma_migrations', 'tenants')`;
    expect(tables.length).toBeGreaterThan(0);
    for (const t of tables) {
      expect({
        table: t.relname,
        rls: t.relrowsecurity,
        force: t.relforcerowsecurity,
        policy: t.has_policy,
      }).toEqual({
        table: t.relname,
        rls: true,
        force: true,
        policy: true,
      });
    }
  });

  it('without tenant context: sees no rows at all (fail closed)', async () => {
    await asTenant(null, async (tx) => {
      expect(await tx.user.count()).toBe(0);
      expect(await tx.role.count()).toBe(0);
      expect(await tx.branch.count()).toBe(0);
      expect(await tx.auditLog.count()).toBe(0);
    });
  });

  it('with tenant A context: sees only tenant A rows', async () => {
    await asTenant(A.tenant.id, async (tx) => {
      const users = await tx.user.findMany();
      expect(users.length).toBeGreaterThan(0);
      expect(users.every((u) => u.tenantId === A.tenant.id)).toBe(true);
      expect(await tx.user.findUnique({ where: { id: B.owner.id } })).toBeNull();
    });
  });

  it('cannot insert rows for another tenant (WITH CHECK)', async () => {
    await expect(
      asTenant(A.tenant.id, (tx) =>
        tx.branch.create({ data: { tenantId: B.tenant.id, code: 'EVIL', name: 'evil' } }),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it('cannot move a row to another tenant', async () => {
    await expect(
      asTenant(A.tenant.id, (tx) =>
        tx.branch.update({ where: { id: A.mainBranch.id }, data: { tenantId: B.tenant.id } }),
      ),
    ).rejects.toThrow();
  });

  it("cannot update or delete another tenant's rows (affects 0 rows)", async () => {
    await asTenant(A.tenant.id, async (tx) => {
      const r = await tx.user.updateMany({
        where: { id: B.owner.id },
        data: { fullName: 'hacked' },
      });
      expect(r.count).toBe(0);
      const d = await tx.userRole.deleteMany({ where: { userId: B.owner.id } });
      expect(d.count).toBe(0);
    });
  });

  it('composite foreign keys block cross-tenant references even though FK checks bypass RLS', async () => {
    await expect(
      asTenant(A.tenant.id, (tx) =>
        tx.userRole.create({
          data: { tenantId: A.tenant.id, userId: A.owner.id, roleId: B.ownerRole.id },
        }),
      ),
    ).rejects.toThrow();
  });

  it('audit log is append-only for the app role', async () => {
    await expect(
      asTenant(A.tenant.id, (tx) => tx.auditLog.updateMany({ data: { action: 'tampered' } })),
    ).rejects.toThrow(/permission denied/i);
    await expect(asTenant(A.tenant.id, (tx) => tx.auditLog.deleteMany({}))).rejects.toThrow(
      /permission denied/i,
    );
  });

  it('app role cannot create tenants, delete users, or change tenant status/plan', async () => {
    await expect(app.tenant.create({ data: { code: 'evil-co', name: 'evil' } })).rejects.toThrow(
      /permission denied/i,
    );
    await expect(
      asTenant(A.tenant.id, (tx) => tx.user.deleteMany({ where: { id: A.owner.id } })),
    ).rejects.toThrow(/permission denied/i);
    await expect(
      asTenant(A.tenant.id, (tx) =>
        tx.tenant.update({ where: { id: A.tenant.id }, data: { status: 'ACTIVE' } }),
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("cannot update another tenant's company row", async () => {
    await asTenant(A.tenant.id, async (tx) => {
      const r = await tx.tenant.updateMany({
        where: { id: B.tenant.id },
        data: { name: 'hacked' },
      });
      expect(r.count).toBe(0);
    });
  });

  it('tenant context does not leak between transactions on pooled connections', async () => {
    await asTenant(A.tenant.id, async (tx) => expect(await tx.user.count()).toBeGreaterThan(0));
    // نفس الـ pool، معاملة جديدة بدون سياق ⇒ لا شيء
    for (let i = 0; i < 5; i++) {
      await asTenant(null, async (tx) => expect(await tx.user.count()).toBe(0));
    }
  });
});
