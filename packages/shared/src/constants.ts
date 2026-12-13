/** الإعدادات الافتراضية للشركة الجديدة — قابلة للتغيير لكل شركة. */
export const DEFAULTS = {
  currency: 'EGP',
  locale: 'ar-EG',
  timezone: 'Africa/Cairo',
} as const;

export const SUPPORTED_CURRENCIES = ['EGP', 'USD', 'EUR', 'SAR', 'AED'] as const;
export const SUPPORTED_LOCALES = ['ar-EG'] as const;

export const TENANT_STATUSES = ['TRIAL', 'ACTIVE', 'SUSPENDED'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

/** سياسة كلمات المرور وقفل الحساب. */
export const PASSWORD_MIN_LENGTH = 8;
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;
