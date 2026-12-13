import { Global, Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_ENV, type AppEnv } from './config/env';
import { DatabaseService } from './database/database.service';
import { AuditService } from './audit/audit.service';
import { AuditController } from './audit/audit.controller';
import { AuthService } from './auth/auth.service';
import { AuthController } from './auth/auth.controller';
import { AccessGuard } from './common/guards/access.guard';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';
import { RolesController } from './roles/roles.controller';
import { RolesService } from './roles/roles.service';
import { BranchesModule } from './branches/branches.module';
import { CompanyModule } from './company/company.module';
import { HealthController } from './health/health.controller';

/** الخدمات الأساسية المتاحة لكل الوحدات. */
@Global()
@Module({})
export class CoreModule {
  static forRoot(env: AppEnv): DynamicModule {
    return {
      module: CoreModule,
      imports: [
        JwtModule.register({
          secret: env.JWT_ACCESS_SECRET,
          signOptions: {
            algorithm: 'HS256',
            expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
            issuer: 'magic-bm',
            audience: 'magic-bm-api',
          },
          verifyOptions: { algorithms: ['HS256'], issuer: 'magic-bm', audience: 'magic-bm-api' },
        }),
      ],
      providers: [{ provide: APP_ENV, useValue: env }, DatabaseService, AuditService, AuthService],
      exports: [APP_ENV, DatabaseService, AuditService, AuthService, JwtModule],
    };
  }
}

@Module({})
export class AppModule {
  static forRoot(env: AppEnv): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(env),
        ThrottlerModule.forRoot({
          throttlers: [
            { name: 'default', ttl: 60_000, limit: env.NODE_ENV === 'test' ? 10_000 : 300 },
          ],
        }),
        BranchesModule,
        CompanyModule,
      ],
      controllers: [
        HealthController,
        AuthController,
        UsersController,
        RolesController,
        AuditController,
      ],
      providers: [
        UsersService,
        RolesService,
        // الترتيب مهم: حد الطلبات أولًا ثم حارس الوصول
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    };
  }
}
