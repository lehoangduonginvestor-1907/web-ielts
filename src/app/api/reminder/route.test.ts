import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import type { Store } from '@/lib/types';
import { emptyStore, word } from '@/test/factories';

// Tiến độ do từng test đặt (mặc định chưa có hồ sơ). Không cấu hình kênh gửi nào nên route không gửi gì ra ngoài.
let saved: { store: Store } | null = null;
vi.mock('@/lib/progressFile', () => ({ loadProgress: async () => saved }));
vi.mock('@/lib/push', () => ({ pushConfigured: () => false, sendPush: async () => ({ sent: 0, errors: [] }) }));
vi.mock('@/lib/auth', () => ({ authEnabled: () => true }));

const { GET } = await import('./route');

const call = (token?: string) =>
  GET(
    new NextRequest('http://localhost/api/reminder', {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
  saved = null;
});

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

describe('/api/reminder message', () => {
  const messageAfter = async (lastDay: string) => {
    vi.stubEnv('CRON_SECRET', 'cron-secret-123');
    for (const k of ['TELEGRAM_BOT_TOKEN', 'REMINDER_WEBHOOK_URL']) vi.stubEnv(k, '');
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-30T20:00:00+07:00') });
    saved = {
      store: emptyStore({
        profile: { name: 'An', target: 6.5, goalMinutes: 30, createdAt: Date.UTC(2026, 10, 1) },
        days: { [lastDay]: { seconds: 0, units: 1, cards: 0 } },
        words: [word('one'), word('two')],
      }),
    };
    return ((await (await call('cron-secret-123')).json()) as { message: string }).message;
  };

  it('keeps the streak and due list for a learner who studied yesterday', async () => {
    const m = await messageAfter('2026-11-29');
    expect(m).toContain('1-day IELTS streak');
    expect(m).toContain('Due today: 2 flashcards');
  });

  it('drops the backlog after 3 days away', async () => {
    const m = await messageAfter('2026-11-27');
    expect(m).toContain('nothing to catch up on');
    expect(m).not.toMatch(/Due today|flashcards|streak/);
  });
});
