import { HttpException, HttpStatus } from '@nestjs/common';

/** خطأ تطبيقي برسالة عربية للمستخدم وكود ثابت للبرمجة. */
export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super({ statusCode: status, code, message, details }, status);
  }
}

export const Errors = {
  notFound: (what = 'السجل') =>
    new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} غير موجود`),
  unauthorized: (message = 'يجب تسجيل الدخول') =>
    new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', message),
  invalidCredentials: () =>
    new AppError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'بيانات الدخول غير صحيحة'),
  accountLocked: () =>
    new AppError(
      HttpStatus.LOCKED,
      'ACCOUNT_LOCKED',
      'تم قفل الحساب مؤقتًا بسبب محاولات دخول فاشلة. حاول لاحقًا',
    ),
  tenantSuspended: () =>
    new AppError(HttpStatus.FORBIDDEN, 'TENANT_SUSPENDED', 'حساب الشركة موقوف. تواصل مع الدعم'),
  forbidden: (message = 'ليس لديك صلاحية لتنفيذ هذه العملية') =>
    new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', message),
  conflict: (message: string) => new AppError(HttpStatus.CONFLICT, 'CONFLICT', message),
  badRequest: (message: string, details?: unknown) =>
    new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', message, details),
  validation: (details: unknown) =>
    new AppError(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', 'البيانات المدخلة غير صحيحة', details),
};
