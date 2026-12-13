/**
 * اختبارات عزل الشركات عبر الـ API.
 * شركتان A وB: لا يستطيع أي مستخدم في A رؤية أو تعديل أو ربط أي بيانات من B.
 */
import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import { as, createTestApp, login, makeTenant, ownerClient } from './helpers';

describe('Tenant isolation (API)', () => {
  let app: INestApplication;
  let owner: PrismaClient;
  let A: Awaited<ReturnType<typeof makeTenant>>;
  let B: Awaited<ReturnType<typeof makeTenant>>;
  let a: ReturnType<typeof as>;
  let b: ReturnType<typeof as>;

  beforeAll(async () => {
    app = await createTestApp();
    owner = ownerClient();
    A = await makeTenant(owner, 'iso-a');
    B = await makeTenant(owner, 'iso-b');
    a = as(app, (await login(app, A.code, 'owner')).token);
    b = as(app, (await login(app, B.code, 'owner')).token);
  });

  afterAll(async () => {
    await owner.$disconnect();
    await app.close();
  });

  it('lists only own users, roles, branches and audit logs', async () => {
    const users = await a.get('/api/users').expect(200);
    expect(users.body.items.map((u: { id: string }) => u.id)).toEqual([A.owner.id]);

    const roles = await a.get('/api/roles').expect(200);
    expect(roles.body.map((r: { id: string }) => r.id)).toEqual([A.ownerRole.id]);

    const branches = await a.get('/api/branches').expect(200);
    expect(branches.body.map((x: { id: string }) => x.id)).toEqual([A.mainBranch.id]);

    const logs = await a.get('/api/audit-logs?pageSize=200').expect(200);
    for (const l of logs.body.items) expect(l.tenantId).toBe(A.tenant.id);
  });

  it("returns 404 for another tenant's records by id", async () => {
    await a.get(`/api/users/${B.owner.id}`).expect(404);
    await a.get(`/api/roles/${B.ownerRole.id}`).expect(404);
    await a.get(`/api/branches/${B.mainBranch.id}`).expect(404);
  });

  it("cannot update, deactivate or reset password of another tenant's user", async () => {
    await a.patch(`/api/users/${B.owner.id}`, { fullName: 'hacked' }).expect(404);
    await a.patch(`/api/users/${B.owner.id}`, { isActive: false }).expect(404);
    await a
      .post(`/api/users/${B.owner.id}/reset-password`, { newPassword: 'Hacked1234' })
      .expect(404);
    const fresh = await owner.user.findUniqueOrThrow({ where: { id: B.owner.id } });
    expect(fresh.fullName).toBe('المالك');
    expect(fresh.isActive).toBe(true);
  });

  it("cannot update or delete another tenant's roles and branches", async () => {
    const roleB = await b
      .post('/api/roles', { name: 'محاسب', permissions: ['users.view'] })
      .expect(201);
    await a.patch(`/api/roles/${roleB.body.id}`, { name: 'x' }).expect(404);
    await a.delete(`/api/roles/${roleB.body.id}`).expect(404);
    await a.patch(`/api/branches/${B.mainBranch.id}`, { name: 'x' }).expect(404);
    expect((await owner.role.findUniqueOrThrow({ where: { id: roleB.body.id } })).name).toBe(
      'محاسب',
    );
  });

  it("cannot assign another tenant's role or branch to own user", async () => {
    const roleB = await b.post('/api/roles', { name: 'دور ب', permissions: [] }).expect(201);
    await a
      .post('/api/users', {
        username: 'u1',
        fullName: 'u1',
        password: 'Passw0rd123',
        roleIds: [roleB.body.id],
      })
      .expect(400);
    await a
      .post('/api/users', {
        username: 'u2',
        fullName: 'u2',
        password: 'Passw0rd123',
        branchIds: [B.mainBranch.id],
      })
      .expect(400);
    await a.patch(`/api/users/${A.owner.id}`, { branchIds: [B.mainBranch.id] }).expect(400);
  });

  it('ignores tenantId smuggled in request bodies', async () => {
    const res = await a
      .post('/api/branches', { code: 'SMUGGLE', name: 'فرع', tenantId: B.tenant.id })
      .expect(201);
    const row = await owner.branch.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(row.tenantId).toBe(A.tenant.id);
  });

  it('allows the same codes/usernames in different tenants', async () => {
    await a.post('/api/branches', { code: 'SAME', name: 'فرع' }).expect(201);
    await b.post('/api/branches', { code: 'SAME', name: 'فرع' }).expect(201);
    await a
      .post('/api/users', { username: 'cashier', fullName: 'كاشير', password: 'Passw0rd123' })
      .expect(201);
    await b
      .post('/api/users', { username: 'cashier', fullName: 'كاشير', password: 'Passw0rd123' })
      .expect(201);
  });

  it('company settings are scoped to the current tenant only', async () => {
    const res = await a.patch('/api/company', { name: 'اسم جديد A' }).expect(200);
    expect(res.body.id).toBe(A.tenant.id);
    expect((await owner.tenant.findUniqueOrThrow({ where: { id: B.tenant.id } })).name).not.toBe(
      'اسم جديد A',
    );
    expect((await b.get('/api/company').expect(200)).body.id).toBe(B.tenant.id);
  });

  it('a token cannot be replayed against another tenant by forging claims', async () => {
    // تعديل الحمولة بدون السر يُبطل التوقيع
    const { token } = await login(app, A.code, 'owner');
    const [h, p, s] = token.split('.');
    const payload = JSON.parse(Buffer.from(p!, 'base64url').toString());
    payload.tid = B.tenant.id;
    const forged = [h, Buffer.from(JSON.stringify(payload)).toString('base64url'), s].join('.');
    await as(app, forged).get('/api/users').expect(401);
  });
});
