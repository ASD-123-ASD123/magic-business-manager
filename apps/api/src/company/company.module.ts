import { Body, Controller, Get, Injectable, Module, Patch } from '@nestjs/common';
import { updateCompanySchema, type UpdateCompanyInput } from '@magic/shared';
import { DatabaseService } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { requireTenantId } from '../common/context/request-context';
import { RequirePermissions } from '../common/decorators/access.decorators';
import { ZodPipe } from '../common/pipes/zod.pipe';

/**
 * بيانات الشركة الحالية فقط — المعرّف يؤخذ من سياق الطلب، لا من الرابط.
 * الكود والحالة والباقة غير قابلة للتعديل من هنا (قاعدة البيانات نفسها تمنع ذلك لدور التطبيق).
 */
@Injectable()
export class CompanyService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  get() {
    return this.db.tx((tx) => tx.tenant.findUniqueOrThrow({ where: { id: requireTenantId() } }));
  }

  update(input: UpdateCompanyInput) {
    return this.db.tx(async (tx) => {
      const id = requireTenantId();
      const before = await tx.tenant.findUniqueOrThrow({ where: { id } });
      const after = await tx.tenant.update({ where: { id }, data: input });
      await this.audit.log(tx, {
        action: 'company.update',
        entityType: 'tenant',
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }
}

@Controller('company')
export class CompanyController {
  constructor(private readonly company: CompanyService) {}

  @RequirePermissions('company.settings.view')
  @Get()
  get() {
    return this.company.get();
  }

  @RequirePermissions('company.settings.update')
  @Patch()
  update(@Body(new ZodPipe(updateCompanySchema)) body: UpdateCompanyInput) {
    return this.company.update(body);
  }
}

@Module({ controllers: [CompanyController], providers: [CompanyService] })
export class CompanyModule {}
