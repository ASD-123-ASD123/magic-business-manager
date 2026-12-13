import type { ApiErrorDto, LoginResponseDto } from '@magic/shared';

/**
 * عميل الـ API:
 * - رمز الوصول في الذاكرة فقط (ليس localStorage) لتقليل خطر سرقته عبر XSS.
 * - رمز التجديد في كوكي HttpOnly يرسله المتصفح تلقائيًا لمسار /api/auth فقط.
 * - عند 401 يحاول التجديد مرة واحدة (طلب تجديد واحد مشترك) ثم يعيد الطلب.
 */
let accessToken: string | null = null;
let refreshing: Promise<LoginResponseDto | null> | null = null;
let onSessionEnded: (() => void) | null = null;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setSessionEndedHandler(fn: () => void) {
  onSessionEnded = fn;
}

export function refreshSession(): Promise<LoginResponseDto | null> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'same-origin' })
    .then(async (r) => {
      if (!r.ok) return null;
      const data = (await r.json()) as LoginResponseDto;
      accessToken = data.accessToken;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function toError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as ApiErrorDto;
    return new ApiError(res.status, body.code, body.message, body.details);
  } catch {
    return new ApiError(res.status, 'NETWORK', 'تعذر الاتصال بالخادم');
  }
}

export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; query?: Record<string, unknown> } = {},
  retry = true,
): Promise<T> {
  const qs = init.query
    ? '?' +
      new URLSearchParams(
        Object.entries(init.query)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => [k, String(v)]),
      ).toString()
    : '';
  let res: Response;
  try {
    res = await fetch(`/api${path}${qs}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'تعذر الاتصال بالخادم. تحقق من الإنترنت');
  }

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession();
    if (refreshed) return api<T>(path, init, false);
    accessToken = null;
    onSessionEnded?.();
  }
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
