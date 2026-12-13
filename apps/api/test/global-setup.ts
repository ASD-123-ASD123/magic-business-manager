import { execSync } from 'node:child_process';
import path from 'node:path';

/**
 * تطبيق الـ migrations على قاعدة بيانات الاختبار قبل التشغيل (يشمل RLS والصلاحيات).
 * نستخدم migrate deploy (غير مدمِّر) وليس reset: لا يُحذف أي شيء، وكل اختبار ينشئ
 * شركات بأكواد فريدة فلا تتعارض التشغيلات المتتالية.
 */
export default function globalSetup(): void {
  require('./setup-env');
  if (!/_test\b/.test(process.env.MIGRATION_DATABASE_URL ?? '')) {
    throw new Error('Tests must run against a database whose name ends with _test');
  }
  execSync('pnpm exec prisma migrate deploy', {
    cwd: path.resolve(__dirname, '..'),
    env: process.env,
    stdio: 'pipe',
  });
}
