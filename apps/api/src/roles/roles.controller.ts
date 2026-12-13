import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  PERMISSION_GROUPS,
  createRoleSchema,
  updateRoleSchema,
  type CreateRoleInput,
  type UpdateRoleInput,
} from '@magic/shared';
import { RolesService } from './roles.service';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/decorators/access.decorators';
import { ZodPipe } from '../common/pipes/zod.pipe';

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  /** كتالوج الصلاحيات المتاحة لبناء شاشة الأدوار. */
  @RequirePermissions('roles.view')
  @Get('permissions-catalog')
  catalog() {
    return PERMISSION_GROUPS;
  }

  @RequirePermissions('roles.view')
  @Get()
  list() {
    return this.roles.list();
  }

  @RequirePermissions('roles.view')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.roles.get(id);
  }

  @RequirePermissions('roles.manage')
  @Post()
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodPipe(createRoleSchema)) body: CreateRoleInput,
  ) {
    return this.roles.create(actor, body);
  }

  @RequirePermissions('roles.manage')
  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateRoleSchema)) body: UpdateRoleInput,
  ) {
    return this.roles.update(actor, id, body);
  }

  @RequirePermissions('roles.manage')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.roles.remove(id);
  }
}
