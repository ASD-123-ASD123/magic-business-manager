import type { PermissionCode } from './permissions.js';
import type { TenantStatus } from './constants.js';

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CurrentUserDto {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  isOwner: boolean;
  permissions: PermissionCode[];
  branchIds: string[];
  tenant: {
    id: string;
    code: string;
    name: string;
    status: TenantStatus;
    defaultCurrency: string;
    locale: string;
    timezone: string;
  };
}

export interface LoginResponseDto {
  accessToken: string;
  expiresIn: number;
  user: CurrentUserDto;
}

export interface ApiErrorDto {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}
