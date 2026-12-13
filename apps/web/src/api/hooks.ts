import { App } from 'antd';
import { useCallback } from 'react';
import { ApiError } from './client';

/** إظهار أخطاء الـ API برسائل عربية واضحة، وربط أخطاء التحقق بحقول النموذج. */
export function useNotifyError() {
  const { message } = App.useApp();
  return useCallback(
    (e: unknown) => {
      if (e instanceof ApiError) {
        const details = Array.isArray(e.details) ? (e.details as { message: string }[]) : [];
        void message.error(
          details.length ? `${e.message}: ${details.map((d) => d.message).join('، ')}` : e.message,
        );
      } else {
        void message.error('حدث خطأ غير متوقع');
      }
    },
    [message],
  );
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}

export interface BranchDto {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  governorate: string | null;
  city: string | null;
  street: string | null;
  buildingNumber: string | null;
  isActive: boolean;
}

export interface UserDto {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  isActive: boolean;
  isOwner: boolean;
  lastLoginAt: string | null;
  lockedUntil: string | null;
  roles: { id: string; name: string; isSystem: boolean }[];
  branches: { id: string; code: string; name: string }[];
}
