import type { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { MAX_FAILED_LOGINS } from '@magic/shared';
import { PASSWORD, as, createTestApp, login, makeTenant, ownerClient } from './helpers';

describe('Authentication', () => {
  let app: INestApplication;
  let owner: PrismaClient;
  let T: Awaited<ReturnType<typeof makeTenant>>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    owner = ownerClient();
    T = await makeTenant(owner, 'auth');
  });

  afterAll(async () => {
    await owner.$disconnect();
    await app.close();
  });

  it('logs in and returns the current user with an HttpOnly strict refresh cookie', async () => {
    const res = await http()
      .post('/api/auth/login')
      .send({ tenantCode: T.code.toUpperCase(), username: 'OWNER', password: PASSWORD })
      .expect(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user).toMatchObject({
      username: 'owner',
      isOwner: true,
      tenant: { code: T.code },
    });
    expect(res.body.user).not.toHaveProperty('passwordHash');
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/mbm_rt=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it('returns the same generic error for unknown tenant, unknown user and wrong password', async () => {
    const bodies = await Promise.all([
      http()
        .post('/api/auth/login')
        .send({ tenantCode: 'no-such-co', username: 'owner', password: PASSWORD }),
      http()
        .post('/api/auth/login')
        .send({ tenantCode: T.code, username: 'nobody', password: PASSWORD }),
      http()
        .post('/api/auth/login')
        .send({ tenantCode: T.code, username: 'owner', password: 'Wrong1234' }),
    ]);
    for (const r of bodies) {
      expect(r.status).toBe(401);
      expect(r.body).toEqual({
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'بيانات الدخول غير صحيحة',
      });
    }
  });

  it('stores refresh tokens only as hashes', async () => {
    const { cookie } = await login(app, T.code, 'owner');
    const secret = decodeURIComponent(cookie.split('=')[1]!).split('.')[2]!;
    const sessions = await owner.userSession.findMany({ where: { tenantId: T.tenant.id } });
    expect(sessions.some((s) => s.refreshTokenHash.includes(secret))).toBe(false);
    expect(sessions.every((s) => /^[0-9a-f]{64}$/.test(s.refreshTokenHash))).toBe(true);
  });

  it('rotates refresh tokens and revokes the session when an old token is reused', async () => {
    const { cookie: first } = await login(app, T.code, 'owner');
    const r1 = await http().post('/api/auth/refresh').set('Cookie', first).expect(200);
    const second = String(r1.headers['set-cookie']).split(';')[0]!;
    expect(second).not.toBe(first);

    // إعادة استخدام الرمز القديم ⇒ رفض وإلغاء الجلسة كلها
    await http().post('/api/auth/refresh').set('Cookie', first).expect(401);
    await http().post('/api/auth/refresh').set('Cookie', second).expect(401);
    await as(app, r1.body.accessToken).get('/api/auth/me').expect(401);
  });

  it('logout revokes the session immediately (access token stops working)', async () => {
    const { token, cookie } = await login(app, T.code, 'owner');
    await as(app, token).get('/api/auth/me').expect(200);
    await http().post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await as(app, token).get('/api/auth/me').expect(401);
    await http().post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('rejects garbage, missing and expired-format tokens', async () => {
    await http().get('/api/auth/me').expect(401);
    await as(app, 'not-a-jwt').get('/api/auth/me').expect(401);
    await http().post('/api/auth/refresh').set('Cookie', 'mbm_rt=garbage').expect(401);
  });

  it(`locks the account after ${MAX_FAILED_LOGINS} failed attempts`, async () => {
    const t = await makeTenant(owner, 'lock');
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) {
      await http()
        .post('/api/auth/login')
        .send({ tenantCode: t.code, username: 'owner', password: 'Wrong1234' })
        .expect(401);
    }
    const locked = await http()
      .post('/api/auth/login')
      .send({ tenantCode: t.code, username: 'owner', password: PASSWORD })
      .expect(423);
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');
    const logs = await owner.auditLog.findMany({
      where: { tenantId: t.tenant.id, action: 'auth.account_locked' },
    });
    expect(logs).toHaveLength(1);
  });

  it('blocks suspended tenants, including users already holding a valid token', async () => {
    const t = await makeTenant(owner, 'susp');
    const { token } = await login(app, t.code, 'owner');
    await owner.tenant.update({ where: { id: t.tenant.id }, data: { status: 'SUSPENDED' } });
    const r = await as(app, token).get('/api/users').expect(403);
    expect(r.body.code).toBe('TENANT_SUSPENDED');
    await http()
      .post('/api/auth/login')
      .send({ tenantCode: t.code, username: 'owner', password: PASSWORD })
      .expect(403);
  });

  it('deactivating a user kills their sessions; password change revokes other sessions', async () => {
    const t = await makeTenant(owner, 'deact');
    const admin = as(app, (await login(app, t.code, 'owner')).token);
    await admin
      .post('/api/users', { username: 'staff', fullName: 'موظف', password: PASSWORD })
      .expect(201);
    const staff = await login(app, t.code, 'staff');
    const staffId = staff.body.user.id;
    await admin.patch(`/api/users/${staffId}`, { isActive: false }).expect(200);
    await as(app, staff.token).get('/api/auth/me').expect(401);

    const s1 = await login(app, t.code, 'owner');
    const s2 = await login(app, t.code, 'owner');
    await as(app, s1.token)
      .post('/api/auth/change-password', { currentPassword: PASSWORD, newPassword: 'NewPassw0rd9' })
      .expect(204);
    await as(app, s1.token).get('/api/auth/me').expect(200);
    await as(app, s2.token).get('/api/auth/me').expect(401);
    await login(app, t.code, 'owner', 'NewPassw0rd9');
  });

  it('records login events in the audit log without secrets', async () => {
    const logs = await owner.auditLog.findMany({ where: { tenantId: T.tenant.id } });
    expect(logs.some((l) => l.action === 'auth.login')).toBe(true);
    const dump = JSON.stringify(logs);
    expect(dump).not.toMatch(/passwordHash|refreshTokenHash|\$argon2/);
    expect(dump).not.toContain(PASSWORD);
  });
});
