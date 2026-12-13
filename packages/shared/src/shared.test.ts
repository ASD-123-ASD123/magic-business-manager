import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSIONS,
  createRoleSchema,
  createUserSchema,
  isPermissionCode,
  loginSchema,
  passwordSchema,
} from './index.js';

describe('permissions catalog', () => {
  it('has unique codes in module.resource.action format', () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
    for (const code of ALL_PERMISSIONS) expect(code).toMatch(/^[a-z_]+(\.[a-z_]+)+$/);
  });

  it('rejects unknown permission codes', () => {
    expect(isPermissionCode('users.view')).toBe(true);
    expect(isPermissionCode('users.destroy_everything')).toBe(false);
    expect(createRoleSchema.safeParse({ name: 'x', permissions: ['nope.nope'] }).success).toBe(
      false,
    );
  });
});

describe('schemas', () => {
  it('normalizes login input', () => {
    const r = loginSchema.parse({ tenantCode: ' Magic-Demo ', username: 'Admin', password: 'x' });
    expect(r).toEqual({ tenantCode: 'magic-demo', username: 'admin', password: 'x' });
  });

  it('enforces password policy', () => {
    expect(passwordSchema.safeParse('short1').success).toBe(false);
    expect(passwordSchema.safeParse('onlyletters').success).toBe(false);
    expect(passwordSchema.safeParse('Strong123').success).toBe(true);
  });

  it('never accepts tenantId from the client', () => {
    const r = createUserSchema.parse({
      username: 'ali',
      fullName: 'علي',
      password: 'Strong123',
      tenantId: '00000000-0000-0000-0000-000000000000',
    } as never);
    expect(r).not.toHaveProperty('tenantId');
  });
});
