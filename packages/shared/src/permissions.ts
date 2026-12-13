/**
 * كتالوج الصلاحيات — مصدر الحقيقة الوحيد لكل صلاحيات النظام.
 *
 * الصيغة: `وحدة.مورد.عملية`. كل وحدة جديدة تضيف مجموعتها هنا،
 * فتظهر تلقائيًا في شاشة الأدوار ويتعرّف عليها الخادم.
 */
export const PERMISSION_GROUPS = [
  {
    key: 'company',
    label: 'الشركة',
    permissions: [
      { code: 'company.settings.view', label: 'عرض بيانات وإعدادات الشركة' },
      { code: 'company.settings.update', label: 'تعديل بيانات وإعدادات الشركة' },
    ],
  },
  {
    key: 'branches',
    label: 'الفروع',
    permissions: [
      { code: 'branches.view', label: 'عرض الفروع' },
      { code: 'branches.manage', label: 'إضافة وتعديل الفروع' },
    ],
  },
  {
    key: 'users',
    label: 'المستخدمون',
    permissions: [
      { code: 'users.view', label: 'عرض المستخدمين' },
      { code: 'users.create', label: 'إضافة مستخدم' },
      { code: 'users.update', label: 'تعديل مستخدم وتفعيله وتعطيله' },
      { code: 'users.reset_password', label: 'إعادة تعيين كلمة مرور مستخدم' },
    ],
  },
  {
    key: 'roles',
    label: 'الأدوار والصلاحيات',
    permissions: [
      { code: 'roles.view', label: 'عرض الأدوار' },
      { code: 'roles.manage', label: 'إضافة وتعديل وحذف الأدوار' },
    ],
  },
  {
    key: 'audit',
    label: 'سجل التدقيق',
    permissions: [{ code: 'audit.view', label: 'عرض سجل التدقيق' }],
  },
] as const;

type Group = (typeof PERMISSION_GROUPS)[number];
export type PermissionCode = Group['permissions'][number]['code'];

export const ALL_PERMISSIONS: readonly PermissionCode[] = PERMISSION_GROUPS.flatMap((g) =>
  g.permissions.map((p) => p.code),
);

const PERMISSION_SET = new Set<string>(ALL_PERMISSIONS);

export function isPermissionCode(value: string): value is PermissionCode {
  return PERMISSION_SET.has(value);
}

/** اسم دور المالك النظامي الذي يملك كل الصلاحيات ضمنيًا. */
export const OWNER_ROLE_NAME = 'المالك';
