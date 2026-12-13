import { z } from 'zod';
import { PASSWORD_MIN_LENGTH, SUPPORTED_CURRENCIES, SUPPORTED_LOCALES } from './constants.js';
import { isPermissionCode } from './permissions.js';

/**
 * مخططات التحقق المشتركة: نفس القواعد تُطبَّق في نماذج الواجهة وفي الخادم.
 * ملاحظة أمنية: لا يحتوي أي مخطط على tenantId — هوية الشركة تأتي من رمز الدخول فقط.
 */

const trimmed = (max: number) => z.string().trim().min(1, 'هذا الحقل مطلوب').max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === '' ? null : v));

export const uuidSchema = z.uuid('معرّف غير صالح');

export const tenantCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/,
    'كود الشركة: حروف إنجليزية صغيرة وأرقام وشرطة (3-40)',
  );

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,50}$/, 'اسم المستخدم: حروف إنجليزية وأرقام و . _ - (3-50)');

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `كلمة المرور ${PASSWORD_MIN_LENGTH} أحرف على الأقل`)
  .max(128)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'كلمة المرور يجب أن تحتوي حروفًا وأرقامًا');

// ---------- المصادقة ----------
export const loginSchema = z.object({
  tenantCode: tenantCodeSchema,
  username: usernameSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ---------- المستخدمون ----------
export const createUserSchema = z.object({
  username: usernameSchema,
  fullName: trimmed(120),
  email: z.email('بريد غير صالح').optional().nullable(),
  phone: optionalText(30),
  password: passwordSchema,
  roleIds: z.array(uuidSchema).max(50).default([]),
  branchIds: z.array(uuidSchema).max(500).default([]),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  fullName: trimmed(120).optional(),
  email: z.email('بريد غير صالح').optional().nullable(),
  phone: optionalText(30),
  isActive: z.boolean().optional(),
  roleIds: z.array(uuidSchema).max(50).optional(),
  branchIds: z.array(uuidSchema).max(500).optional(),
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const resetPasswordSchema = z.object({ newPassword: passwordSchema });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

// ---------- الأدوار ----------
const permissionCodeSchema = z.string().refine(isPermissionCode, 'صلاحية غير معروفة');

export const createRoleSchema = z.object({
  name: trimmed(80),
  description: optionalText(300),
  permissions: z.array(permissionCodeSchema).max(1000).default([]),
});
export type CreateRoleInput = z.infer<typeof createRoleSchema>;

export const updateRoleSchema = z.object({
  name: trimmed(80).optional(),
  description: optionalText(300),
  permissions: z.array(permissionCodeSchema).max(1000).optional(),
});
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

// ---------- الفروع ----------
/** العنوان منظَّم بحقول منفصلة ليتوافق لاحقًا مع متطلبات الفاتورة الإلكترونية المصرية. */
export const branchSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,20}$/, 'كود الفرع: حروف إنجليزية وأرقام (حتى 20)'),
  name: trimmed(120),
  phone: optionalText(30),
  governorate: optionalText(80),
  city: optionalText(80),
  street: optionalText(200),
  buildingNumber: optionalText(20),
  isActive: z.boolean().default(true),
});
export type BranchInput = z.infer<typeof branchSchema>;
export const updateBranchSchema = branchSchema.partial();
export type UpdateBranchInput = z.infer<typeof updateBranchSchema>;

// ---------- إعدادات الشركة ----------
export const updateCompanySchema = z.object({
  name: trimmed(150).optional(),
  legalName: optionalText(200),
  taxRegistrationNumber: z
    .string()
    .trim()
    .regex(/^\d{9}$/, 'رقم التسجيل الضريبي 9 أرقام')
    .optional()
    .nullable()
    .or(z.literal('').transform(() => null)),
  commercialRegister: optionalText(50),
  etaActivityCode: optionalText(10),
  phone: optionalText(30),
  email: z
    .email('بريد غير صالح')
    .optional()
    .nullable()
    .or(z.literal('').transform(() => null)),
  address: optionalText(300),
  defaultCurrency: z.enum(SUPPORTED_CURRENCIES).optional(),
  locale: z.enum(SUPPORTED_LOCALES).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
});
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;

// ---------- الترقيم ----------
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  search: z.string().trim().max(100).optional(),
});
export type PaginationInput = z.infer<typeof paginationSchema>;
