# MAGIC Business Manager

نظام احترافي متكامل لإدارة الشركات والمحلات والمخازن. يعمل كنظام SaaS متعدد الشركات، بواجهة عربية (RTL) وهوية MAGIC بالأسود والذهبي.

> **الحالة الحالية:** انتهت **المرحلة صفر (الأساس)**. الجاهز الآن: عزل الشركات، والمصادقة، والصلاحيات، والمستخدمون، والأدوار، والفروع، وبيانات الشركة، وسجل التدقيق.
> الخطة الكاملة في [`docs/`](docs).

## التوثيق

| الملف | المحتوى |
|---|---|
| [`docs/01-architecture.md`](docs/01-architecture.md) | المعمارية والتقنيات والقرارات ومراحل البناء |
| [`docs/02-security-tenancy-auth-rbac.md`](docs/02-security-tenancy-auth-rbac.md) | عزل الشركات وقاعدة البيانات والمصادقة والصلاحيات |
| [`docs/03-phase-0-plan.md`](docs/03-phase-0-plan.md) | خطة تنفيذ المرحلة صفر |

## التقنيات

| الطبقة | التقنيات |
|---|---|
| الخادم | TypeScript، NestJS 11، Prisma 6، PostgreSQL 16 |
| الواجهة | React 19، Vite، Ant Design 6 (RTL)، TanStack Query |
| الأدوات | pnpm workspaces، Docker Compose، GitHub Actions |

## هيكل المستودع

```
apps/api          الخادم (NestJS)
apps/web          الواجهة (React)
packages/shared   كتالوج الصلاحيات ومخططات التحقق المشتركة
docker/postgres   سكربت إنشاء دور قاعدة البيانات المقيَّد
docs/             التوثيق
```

## التشغيل بـ Docker (سيرفر محلي أو سحابي)

1. انسخ ملف الإعدادات وغيّر كل كلمات المرور والأسرار:

   ```bash
   cp .env.example .env
   ```

   لتوليد قيمة لـ `JWT_ACCESS_SECRET`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

2. شغّل النظام:

   ```bash
   docker compose up -d --build
   ```

3. أنشئ أول شركة:

   ```bash
   docker compose exec api pnpm exec tsx scripts/create-tenant.ts \
     --code mycompany --name "شركتي" --owner admin --password "StrongPass123"
   ```

ثم افتح `http://localhost:8080` وادخل بكود الشركة واسم المستخدم وكلمة المرور.

> في الإنتاج: ضع النظام خلف HTTPS (عبر Nginx أو Traefik أو Caddy). كوكي الجلسة يُرسَل بعلامة `Secure` في وضع الإنتاج، فلن يعمل بدون HTTPS.

## التطوير المحلي

**المتطلبات:** Node 22، pnpm 10، PostgreSQL 16.

### 1) إنشاء أدوار قاعدة البيانات (مرة واحدة)

دور المالك للـ migrations، ودور التطبيق المقيَّد الذي يخضع لعزل الشركات:

```sql
CREATE ROLE magic_owner LOGIN SUPERUSER PASSWORD '...';
CREATE ROLE magic_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '...';
CREATE DATABASE magic OWNER magic_owner;
CREATE DATABASE magic_test OWNER magic_owner;  -- للاختبارات
```

### 2) التثبيت والتجهيز

```bash
cp .env.example .env                     # عدّل روابط قاعدة البيانات
pnpm install
pnpm --filter @magic/shared build
pnpm --filter @magic/api db:migrate      # تطبيق الـ migrations
pnpm --filter @magic/api db:seed         # بيانات تجريبية: magic-demo / admin / Magic12345
```

### 3) التشغيل

```bash
pnpm dev:api      # http://localhost:3000/api
pnpm dev:web      # http://localhost:5173
```

## الأوامر

| الأمر | الوظيفة |
|---|---|
| `pnpm test` | كل الاختبارات. اختبارات الخادم تعمل على قاعدة `magic_test` الحقيقية |
| `pnpm typecheck` | فحص الأنواع |
| `pnpm build` | بناء كل الحزم |
| `pnpm --filter @magic/api tenant:create -- --code X --name "..." --password "..."` | إنشاء شركة جديدة |

> متغيرات قاعدة الاختبار: `TEST_DATABASE_URL` و `TEST_MIGRATION_DATABASE_URL`. القيم الافتراضية للتطوير المحلي موجودة في `apps/api/test/setup-env.ts`.

## مبادئ أمنية إلزامية لكل وحدة جديدة

1. **عزل الجداول:** كل جدول خاص بالشركات يحتوي `tenant_id`، وعليه RLS مفعّل ومفروض، وسياسة `tenant_isolation`. يوجد اختبار آلي يفشل إذا نُسي ذلك.
2. **العلاقات:** كل علاقة بين جداول الشركات تكون على المفتاح المركب `(tenant_id, id)`.
3. **الوصول للبيانات:** يتم فقط عبر `DatabaseService.tx()`.
4. **قواعد الوصول:** كل مسار يعلن صراحة `@Public` أو `@AuthenticatedOnly` أو `@RequirePermissions`. المسار بلا إعلان يُرفض، وعليه اختبار آلي.
5. **الصلاحيات:** صلاحيات الوحدة الجديدة تُضاف إلى `packages/shared/src/permissions.ts`.
6. **المستندات المعتمدة:** لا تُحذف ولا تُعدَّل، والتصحيح يكون بمستند عكسي.
