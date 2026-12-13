import {
  formatRefreshToken,
  hashesEqual,
  newRefreshSecret,
  parseRefreshToken,
  sha256,
} from './tokens';

describe('refresh tokens', () => {
  const tid = '01a26cce-4ea5-76f1-ab07-e88c4f7d5ddc';
  const sid = '01a26cce-69ec-76f9-8505-6dea344ee39c';

  it('round-trips and hashes with SHA-256', () => {
    const { secret, hash } = newRefreshSecret();
    const parsed = parseRefreshToken(formatRefreshToken(tid, sid, secret));
    expect(parsed).toEqual({ tenantId: tid, sessionId: sid, secret });
    expect(hash).toBe(sha256(secret));
    expect(hashesEqual(hash, sha256(secret))).toBe(true);
    expect(hashesEqual(hash, sha256(secret + 'x'))).toBe(false);
  });

  it('rejects malformed tokens', () => {
    for (const bad of [
      undefined,
      '',
      'a.b.c',
      `${tid}.${sid}`,
      `${tid}.${sid}.short`,
      `x${tid}.${sid}.${'a'.repeat(43)}`,
    ]) {
      expect(parseRefreshToken(bad)).toBeNull();
    }
  });
});
