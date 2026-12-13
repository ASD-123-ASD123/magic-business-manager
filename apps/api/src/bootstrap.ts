import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { AppEnv } from './config/env';
import { requestContextMiddleware } from './common/context/request-context';

/** إعدادات التطبيق المشتركة بين التشغيل الفعلي والاختبارات — حتى تُختبر نفس الطبقات الأمنية. */
export function configureApp(app: INestApplication, env: AppEnv): void {
  const express = app as NestExpressApplication;
  if (env.TRUST_PROXY) express.set('trust proxy', 1);
  express.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.use(helmet());
  app.use(cookieParser());
  app.use(requestContextMiddleware);
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });
  app.enableShutdownHooks();
}
