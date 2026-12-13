import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { randomBytes } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/config/env';
import { provisionTenant } from '../src/platform/tenant-provisioning';

export const PASSWORD = 'Passw0rd123';

export async function createTestApp(): Promise<INestApplication> {
  const env = loadEnv();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, env);
  await app.init();
  return app;
}

/** اتصال المالك (يتجاوز RLS) — لتجهيز البيانات والتحقق فقط. */
export function ownerClient(): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: process.env.MIGRATION_DATABASE_URL } } });
}

/** اتصال دور التطبيق magic_app (يخضع لـ RLS) — لاختبار العزل مباشرة على قاعدة البيانات. */
export function appClient(): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
}

export function uniqueCode(prefix: string): string {
  return `${prefix}-${randomBytes(4).toString('hex')}`;
}

export async function makeTenant(owner: PrismaClient, prefix = 't') {
  const code = uniqueCode(prefix);
  const r = await provisionTenant(owner, {
    code,
    name: `شركة ${code}`,
    ownerUsername: 'owner',
    ownerFullName: 'المالك',
    ownerPassword: PASSWORD,
  });
  return { ...r, code };
}

export async function login(
  app: INestApplication,
  tenantCode: string,
  username: string,
  password = PASSWORD,
) {
  const res = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ tenantCode, username, password });
  if (res.status !== 200)
    throw new Error(`login failed ${res.status}: ${JSON.stringify(res.body)}`);
  const cookie = ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith('mbm_rt='));
  return { token: res.body.accessToken as string, cookie: cookie!.split(';')[0]!, body: res.body };
}

/** عميل HTTP مصادَق عليه. */
export function as(app: INestApplication, token: string) {
  const server = app.getHttpServer();
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${token}`);
  return {
    get: (url: string) => auth(request(server).get(url)),
    post: (url: string, body?: object) => auth(request(server).post(url)).send(body ?? {}),
    patch: (url: string, body?: object) => auth(request(server).patch(url)).send(body ?? {}),
    delete: (url: string) => auth(request(server).delete(url)),
  };
}
