import {
  ArgumentsHost,
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ExceptionFilter,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import type { ApiErrorDto } from '@magic/shared';
import { MissingTenantContextError } from '../context/request-context';

/**
 * معالج أخطاء موحد: يحوّل الأخطاء إلى رسائل عربية بصيغة ثابتة،
 * ولا يكشف أبدًا تفاصيل داخلية (استعلامات، مسارات ملفات) للمستخدم.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toBody(exception);
    if (body.statusCode >= 500) this.logger.error(exception);
    res.status(body.statusCode).json(body);
  }

  private toBody(e: unknown): ApiErrorDto {
    if (e instanceof ThrottlerException) {
      return {
        statusCode: 429,
        code: 'TOO_MANY_REQUESTS',
        message: 'طلبات كثيرة. انتظر قليلًا ثم حاول',
      };
    }
    if (e instanceof HttpException) {
      const r = e.getResponse();
      if (typeof r === 'object' && r && 'code' in r) return r as ApiErrorDto;
      const status = e.getStatus();
      return {
        statusCode: status,
        code: status === 404 ? 'NOT_FOUND' : 'HTTP_ERROR',
        message: status === 404 ? 'المسار غير موجود' : e.message,
      };
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      switch (e.code) {
        case 'P2025':
          return { statusCode: 404, code: 'NOT_FOUND', message: 'السجل غير موجود' };
        case 'P2002':
          return { statusCode: 409, code: 'DUPLICATE', message: 'القيمة مستخدمة من قبل' };
        case 'P2003':
          // يحدث مثلًا عند محاولة الربط بسجل من شركة أخرى (المفتاح الأجنبي المركب يرفضه)
          return { statusCode: 400, code: 'INVALID_REFERENCE', message: 'مرجع غير صالح' };
      }
    }
    if (e instanceof MissingTenantContextError) {
      return { statusCode: 401, code: 'UNAUTHORIZED', message: 'يجب تسجيل الدخول' };
    }
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'حدث خطأ غير متوقع',
    };
  }
}
