/**
 * بيئة الاختبار: قاعدة بيانات منفصلة (magic_test) — لا تلمس بيانات التطوير أبدًا.
 * في CI تُمرَّر TEST_DATABASE_URL و TEST_MIGRATION_DATABASE_URL.
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://magic_app:magic_app_dev@localhost:5432/magic_test?schema=public';
process.env.MIGRATION_DATABASE_URL =
  process.env.TEST_MIGRATION_DATABASE_URL ??
  'postgresql://magic_owner:magic_owner_dev@localhost:5432/magic_test?schema=public';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-test-secret-test-secret-123456';
process.env.CORS_ORIGINS ??= 'http://localhost:5173';
