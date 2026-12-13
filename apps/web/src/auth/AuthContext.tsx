import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CurrentUserDto, LoginInput, LoginResponseDto, PermissionCode } from '@magic/shared';
import { api, refreshSession, setAccessToken, setSessionEndedHandler } from '../api/client';

interface AuthState {
  user: CurrentUserDto | null;
  ready: boolean;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  can: (...permissions: PermissionCode[]) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUserDto | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSessionEndedHandler(() => setUser(null));
    // استعادة الجلسة عند فتح الصفحة عبر كوكي التجديد
    void refreshSession().then((r) => {
      setUser(r?.user ?? null);
      setReady(true);
    });
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const r = await api<LoginResponseDto>('/auth/login', { method: 'POST', body: input });
    setAccessToken(r.accessToken);
    setUser(r.user);
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  const reload = useCallback(async () => {
    setUser(await api<CurrentUserDto>('/auth/me'));
  }, []);

  const can = useCallback(
    (...permissions: PermissionCode[]) =>
      !!user && (user.isOwner || permissions.every((p) => user.permissions.includes(p))),
    [user],
  );

  const value = useMemo(
    () => ({ user, ready, login, logout, reload, can }),
    [user, ready, login, logout, reload, can],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/**
 * إظهار العنصر فقط لمن يملك الصلاحية.
 * تنبيه: هذا لتحسين التجربة فقط — الحماية الفعلية دائمًا في الخادم.
 */
export function Can({
  perm,
  children,
}: {
  perm: PermissionCode | PermissionCode[];
  children: ReactNode;
}) {
  const { can } = useAuth();
  return can(...(Array.isArray(perm) ? perm : [perm])) ? <>{children}</> : null;
}
