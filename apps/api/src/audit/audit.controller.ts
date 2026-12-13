import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { paginationSchema, uuidSchema } from '@magic/shared';
import { AuditService } from './audit.service';
import { RequirePermissions } from '../common/decorators/access.decorators';
import { ZodPipe } from '../common/pipes/zod.pipe';

const auditQuerySchema = paginationSchema.extend({
  action: z.string().trim().max(80).optional(),
  entityType: z.string().trim().max(60).optional(),
  userId: uuidSchema.optional(),
});
type AuditQuery = z.infer<typeof auditQuerySchema>;

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @RequirePermissions('audit.view')
  @Get()
  list(@Query(new ZodPipe(auditQuerySchema)) q: AuditQuery) {
    return this.audit.list(q);
  }
}
