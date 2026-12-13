import type { INestApplication } from '@nestjs/common';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import type { PrismaClient } from '@prisma/client';
import { PASSWORD, as, createTestApp, login, makeTenant, ownerClient } from './helpers';
import { ACCESS_KEY } from '../src/common/decorators/access.decorators';

describe('Permissions (RBAC)', () => {
  let app: INestApplication;
  let owner: PrismaClient;
  let T: Awaited<ReturnType<typeof makeTenant>>;
  let admin: ReturnType<typeof as>;

  async function userWith(username: string, permissions: string[]) {
    const role = await admin
      .post('/api/roles', { name: `role-${username}`, permissions })
      .expect(201);
    await admin
      .post('/api/users', {
        username,
        fullName: username,
        password: PASSWORD,
        roleIds: [role.body.id],
      })
      .expect(201);
    return {
      client: as(app, (await login(app, T.code, username)).token),
      roleId: role.body.id as string,
    };
  }

  beforeAll(async () => {
    app = await createTestApp();
    owner = ownerClient();
    T = await makeTenant(owner, 'rbac');
    admin = as(app, (await login(app, T.code, 'owner')).token);
  });

  afterAll(async () => {
    await owner.$disconnect();
    await app.close();
  });

  it('every route declares an access rule (default deny)', () => {
    const modules = app.get(ModulesContainer);
    const scanner = new MetadataScanner();
    const reflector = app.get(Reflector);
    const undeclared: string[] = [];
    let routes = 0;
    for (const wrapper of [...modules.values()].flatMap((m) => [...m.controllers.values()])) {
      const { instance, metatype } = wrapper;
      if (!instance || !metatype) continue;
      const proto = Object.getPrototypeOf(instance);
      for (const name of scanner.getAllMethodNames(proto)) {
        const handler = proto[name];
        if (Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue;
        routes++;
        const rule = reflector.getAllAndOverride(ACCESS_KEY, [handler, metatype]);
        if (!rule) {
          const path = Reflect.getMetadata(PATH_METADATA, handler);
          undeclared.push(
            `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler)]} ${metatype.name}.${name} (${path})`,
          );
        }
      }
    }
    expect(routes).toBeGreaterThan(10);
    expect(undeclared).toEqual([]);
  });

  it('a user without permissions gets 403 on protected routes', async () => {
    const { client } = await userWith('noperm', []);
    await client.get('/api/auth/me').expect(200);
    for (const url of [
      '/api/users',
      '/api/roles',
      '/api/branches',
      '/api/company',
      '/api/audit-logs',
    ]) {
      const r = await client.get(url);
      expect([url, r.status]).toEqual([url, 403]);
    }
    await client.post('/api/branches', { code: 'X', name: 'x' }).expect(403);
  });

  it('view permission does not grant write permission', async () => {
    const { client } = await userWith('viewer', ['users.view', 'branches.view']);
    await client.get('/api/users').expect(200);
    await client.get('/api/branches').expect(200);
    await client
      .post('/api/users', { username: 'x1', fullName: 'x', password: PASSWORD })
      .expect(403);
    await client.post('/api/branches', { code: 'X', name: 'x' }).expect(403);
  });

  it('revoking a permission takes effect immediately', async () => {
    const { client, roleId } = await userWith('revoked', ['branches.view']);
    await client.get('/api/branches').expect(200);
    await admin.patch(`/api/roles/${roleId}`, { permissions: [] }).expect(200);
    await client.get('/api/branches').expect(403);
  });

  it('prevents privilege escalation', async () => {
    const { client } = await userWith('manager', [
      'users.view',
      'users.create',
      'users.update',
      'roles.view',
      'roles.manage',
    ]);
    const me = (await client.get('/api/auth/me').expect(200)).body;
    const ownerRoleId = T.ownerRole.id;

    // لا يمنح نفسه أو غيره دور المالك
    await client.patch(`/api/users/${me.id}`, { roleIds: [ownerRoleId] }).expect(403);
    await client
      .post('/api/users', {
        username: 'evil',
        fullName: 'evil',
        password: PASSWORD,
        roleIds: [ownerRoleId],
      })
      .expect(403);
    // لا ينشئ دورًا بصلاحيات لا يملكها
    await client.post('/api/roles', { name: 'super', permissions: ['audit.view'] }).expect(403);
    // لا يعدّل حساب المالك
    await client.patch(`/api/users/${T.owner.id}`, { fullName: 'x' }).expect(403);
    // لا يعدّل دور المالك
    await client.patch(`/api/roles/${ownerRoleId}`, { name: 'x' }).expect(403);
    // يستطيع إنشاء دور بصلاحيات يملكها
    await client.post('/api/roles', { name: 'subset', permissions: ['users.view'] }).expect(201);
  });

  it('protects the owner role and keeps at least one active owner', async () => {
    await admin.delete(`/api/roles/${T.ownerRole.id}`).expect(403);
    await admin.patch(`/api/roles/${T.ownerRole.id}`, { permissions: [] }).expect(403);
    await admin.patch(`/api/users/${T.owner.id}`, { isActive: false }).expect(400);
    await admin.patch(`/api/users/${T.owner.id}`, { roleIds: [] }).expect(400);
  });

  it('cannot delete a role assigned to users', async () => {
    const { roleId } = await userWith('assigned', ['branches.view']);
    await admin.delete(`/api/roles/${roleId}`).expect(409);
  });

  it('rejects unknown permission codes', async () => {
    await admin.post('/api/roles', { name: 'bad', permissions: ['everything.all'] }).expect(400);
  });

  it('writes audit entries for admin actions', async () => {
    const logs = await owner.auditLog.findMany({ where: { tenantId: T.tenant.id } });
    const actions = new Set(logs.map((l) => l.action));
    expect(actions.has('roles.create')).toBe(true);
    expect(actions.has('users.create')).toBe(true);
    expect(actions.has('roles.update')).toBe(true);
  });
});
