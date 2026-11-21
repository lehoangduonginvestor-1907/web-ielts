import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Chỉ kiểm tra lớp mã bí mật: tiến độ được thay bằng "chưa có hồ sơ" nên route không gửi gì ra ngoài.
vi.mock('@/lib/progressFile', () => ({ loadProgress: async () => null }));
vi.mock('@/lib/auth', () => ({ authEnabled: () => true }));

const { GET } = await import('./route');

const call = (token?: string) =>
  GET(
    new NextRequest('http://localhost/api/reminder', {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
  );

afterEach(() => vi.unstubAllEnvs());

describe('/api/reminder secret', () => {
  it('accepts the Vercel Cron secret even when REMINDER_SECRET is also set', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-secret-123');
    vi.stubEnv('REMINDER_SECRET', 'other-secret-456');
    expect((await call('cron-secret-123')).status).toBe(200);
    expect((await call('other-secret-456')).status).toBe(200);
  });

  it('rejects a missing or wrong token', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-secret-123');
    expect((await call()).status).toBe(401);
    expect((await call('cron-secret-12X')).status).toBe(401);
  });

  it('stays closed when login is on but no secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    vi.stubEnv('REMINDER_SECRET', '');
    expect((await call('anything')).status).toBe(401);
  });
});
