import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  createUserSchema,
  paginationSchema,
  resetPasswordSchema,
  updateUserSchema,
  type CreateUserInput,
  type PaginationInput,
  type ResetPasswordInput,
  type UpdateUserInput,
} from '@magic/shared';
import { UsersService } from './users.service';
import {
  CurrentUser,
  RequirePermissions,
  type AuthUser,
} from '../common/decorators/access.decorators';
import { ZodPipe } from '../common/pipes/zod.pipe';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermissions('users.view')
  @Get()
  list(@Query(new ZodPipe(paginationSchema)) q: PaginationInput) {
    return this.users.list(q);
  }

  @RequirePermissions('users.view')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @RequirePermissions('users.create')
  @Post()
  create(
    @CurrentUser() actor: AuthUser,
    @Body(new ZodPipe(createUserSchema)) body: CreateUserInput,
  ) {
    return this.users.create(actor, body);
  }

  @RequirePermissions('users.update')
  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateUserSchema)) body: UpdateUserInput,
  ) {
    return this.users.update(actor, id, body);
  }

  @RequirePermissions('users.reset_password')
  @Post(':id/reset-password')
  @HttpCode(204)
  async resetPassword(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(resetPasswordSchema)) body: ResetPasswordInput,
  ) {
    await this.users.resetPassword(actor, id, body);
  }
}
