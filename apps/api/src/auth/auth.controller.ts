import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  changePasswordSchema,
  loginSchema,
  type ChangePasswordInput,
  type CurrentUserDto,
  type LoginInput,
  type LoginResponseDto,
} from '@magic/shared';
import { AuthService, type IssuedTokens } from './auth.service';
import { REFRESH_COOKIE, REFRESH_COOKIE_PATH } from './tokens';
import {
  AuthenticatedOnly,
  CurrentUser,
  Public,
  type AuthUser,
} from '../common/decorators/access.decorators';
import { ZodPipe } from '../common/pipes/zod.pipe';
import { APP_ENV, type AppEnv } from '../config/env';

/** حد محاولات الدخول لكل IP في الدقيقة (مرتفع في الاختبارات فقط). */
const authLimit = (production: number) => () =>
  process.env.NODE_ENV === 'test' ? 10_000 : production;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_ENV) private readonly env: AppEnv,
  ) {}

  @Public()
  @Throttle({ default: { limit: authLimit(10), ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponseDto> {
    const { tokens, user } = await this.auth.login(body, this.meta(req));
    this.setRefreshCookie(res, tokens);
    return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn, user };
  }

  @Public()
  @Throttle({ default: { limit: authLimit(30), ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponseDto> {
    try {
      const { tokens, user } = await this.auth.refresh(this.cookie(req), this.meta(req));
      this.setRefreshCookie(res, tokens);
      return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn, user };
    } catch (e) {
      this.clearRefreshCookie(res);
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(this.cookie(req));
    this.clearRefreshCookie(res);
  }

  @AuthenticatedOnly()
  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<CurrentUserDto> {
    return this.auth.me(user);
  }

  @AuthenticatedOnly()
  @Throttle({ default: { limit: authLimit(10), ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(changePasswordSchema)) body: ChangePasswordInput,
  ): Promise<void> {
    await this.auth.changePassword(user, body);
  }

  private meta(req: Request) {
    return { ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) };
  }

  private cookie(req: Request): string | undefined {
    const v = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
    return typeof v === 'string' ? v : undefined;
  }

  private setRefreshCookie(res: Response, tokens: IssuedTokens) {
    res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
      expires: tokens.refreshExpiresAt,
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
    });
  }
}
