import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, Can } from './AuthContext';

function mockSession(user: object | null) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      user
        ? new Response(JSON.stringify({ accessToken: 't', expiresIn: 900, user }), { status: 200 })
        : new Response('{}', { status: 401 }),
    ),
  );
}

const baseUser = {
  id: 'u1',
  username: 'ali',
  fullName: 'علي',
  email: null,
  branchIds: [],
  tenant: {
    id: 't1',
    code: 'c',
    name: 'ش',
    status: 'ACTIVE',
    defaultCurrency: 'EGP',
    locale: 'ar-EG',
    timezone: 'Africa/Cairo',
  },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('<Can>', () => {
  it('shows only elements the user has permission for', async () => {
    mockSession({ ...baseUser, isOwner: false, permissions: ['users.view'] });
    render(
      <AuthProvider>
        <Can perm="users.view">VIEW_USERS</Can>
        <Can perm="roles.manage">MANAGE_ROLES</Can>
        <Can perm={['users.view', 'users.create']}>BOTH</Can>
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('VIEW_USERS')).toBeTruthy());
    expect(screen.queryByText('MANAGE_ROLES')).toBeNull();
    expect(screen.queryByText('BOTH')).toBeNull();
  });

  it('owner sees everything', async () => {
    mockSession({ ...baseUser, isOwner: true, permissions: [] });
    render(
      <AuthProvider>
        <Can perm="audit.view">AUDIT</Can>
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('AUDIT')).toBeTruthy());
  });

  it('shows nothing without a session', async () => {
    mockSession(null);
    render(
      <AuthProvider>
        <Can perm="users.view">VIEW_USERS</Can>
      </AuthProvider>,
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText('VIEW_USERS')).toBeNull();
  });
});
