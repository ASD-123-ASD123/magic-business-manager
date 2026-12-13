import {
  Body,
  Controller,
  Get,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  branchSchema,
  updateBranchSchema,
  type BranchInput,
  type UpdateBranchInput,
} from '@magic/shared';
import { DatabaseService } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { Errors } from '../common/errors';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/decorators/access.decorators';
import { ZodPipe } from '../common/pipes/zod.pipe';

@Injectable()
export class BranchesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  list() {
    return this.db.tx((tx) => tx.branch.findMany({ orderBy: { createdAt: 'asc' } }));
  }

  get(id: string) {
    return this.db.tx(async (tx) => {
      const b = await tx.branch.findUnique({ where: { id } });
      if (!b) throw Errors.notFound('الفرع');
      return b;
    });
  }

  create(actor: AuthUser, input: BranchInput) {
    return this.db.tx(async (tx) => {
      const dup = await tx.branch.findUnique({
        where: { tenantId_code: { tenantId: actor.tenantId, code: input.code } },
      });
      if (dup) throw Errors.conflict('كود الفرع مستخدم من قبل');
      const b = await tx.branch.create({ data: { ...input, tenantId: actor.tenantId } });
      await this.audit.log(tx, {
        action: 'branches.create',
        entityType: 'branch',
        entityId: b.id,
        after: b,
      });
      return b;
    });
  }

  update(actor: AuthUser, id: string, input: UpdateBranchInput) {
    return this.db.tx(async (tx) => {
      const before = await tx.branch.findUnique({ where: { id } });
      if (!before) throw Errors.notFound('الفرع');
      if (input.code && input.code !== before.code) {
        const dup = await tx.branch.findUnique({
          where: { tenantId_code: { tenantId: actor.tenantId, code: input.code } },
        });
        if (dup) throw Errors.conflict('كود الفرع مستخدم من قبل');
      }
      const after = await tx.branch.update({ where: { id }, data: input });
      await this.audit.log(tx, {
        action: 'branches.update',
        entityType: 'branch',
        entityId: id,
        before,
        after,
      });
      return after;
    });
  }
}

@Controller('branches')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @RequirePermissions('branches.view')
  @Get()
  list() {
    return this.branches.list();
  }

  @RequirePermissions('branches.view')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.branches.get(id);
  }

  @RequirePermissions('branches.manage')
  @Post()
  create(@CurrentUser() actor: AuthUser, @Body(new ZodPipe(branchSchema)) body: BranchInput) {
    return this.branches.create(actor, body);
  }

  @RequirePermissions('branches.manage')
  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateBranchSchema)) body: UpdateBranchInput,
  ) {
    return this.branches.update(actor, id, body);
  }
}

@Module({ controllers: [BranchesController], providers: [BranchesService] })
export class BranchesModule {}
