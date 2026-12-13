import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * رمز التجديد: `<tenantId>.<sessionId>.<secret>`
 * - tenantId وsessionId لتحديد الجلسة وضبط سياق الشركة قبل البحث عنها (RLS).
 * - secret: 256 بت عشوائية؛ تُخزَّن في قاعدة البيانات كـ SHA-256 فقط.
 * معرفة tenantId أو sessionId وحدهما لا تكفي: يجب مطابقة السر.
 */
export interface ParsedRefreshToken {
  tenantId: string;
  sessionId: string;
  secret: string;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const TOKEN_RE = new RegExp(`^(${UUID})\\.(${UUID})\\.([A-Za-z0-9_-]{43})$`, 'i');

export function newRefreshSecret(): { secret: string; hash: string } {
  const secret = randomBytes(32).toString('base64url');
  return { secret, hash: sha256(secret) };
}

export function formatRefreshToken(tenantId: string, sessionId: string, secret: string): string {
  return `${tenantId}.${sessionId}.${secret}`;
}

export function parseRefreshToken(token: string | undefined): ParsedRefreshToken | null {
  if (!token) return null;
  const m = TOKEN_RE.exec(token);
  if (!m) return null;
  return { tenantId: m[1]!.toLowerCase(), sessionId: m[2]!.toLowerCase(), secret: m[3]! };
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hashesEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export const REFRESH_COOKIE = 'mbm_rt';
export const REFRESH_COOKIE_PATH = '/api/auth';

export interface AccessTokenPayload {
  sub: string; // userId
  tid: string; // tenantId
  sid: string; // sessionId
}
