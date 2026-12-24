import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Bộ chấm và sổ chi phí chạy thật; chỉ thay kho lưu trữ, mạng và đồng hồ bằng bản giả
const files = new Map<string, string>();
let storageBroken = false;
vi.mock('./storage', () => ({
  readText: async (key: string) => {
    if (storageBroken) throw new Error('storage down');
    return files.get(key) ?? null;
  },
  writeText: async (key: string, text: string) => {
    files.set(key, text);
  },
}));

const { autoGrade, AutoGradeError, modelLabel } = await import('./autoGrade');
const { costUsd, gradeBudgetUsd, readGradeUsage } = await import('./gradeBudget');

const NEON = 'gemini-4-neon';
const HELIUM = 'gemini-4-helium';
const HYDROGEN = 'gemini-4-hydrogen';
const LEDGER = 'data/grade-usage.json';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const answer = (text: string, usage: object | undefined = { total_input_tokens: 2500, total_output_tokens: 3000, total_thought_tokens: 4000 }) =>
  json(200, { steps: [{ type: 'thought' }, { type: 'model_output', content: [{ text }] }], usage });
const failure = (status: number, message: string) => json(status, { error: { message } });

let replies: Record<string, (() => Response | Promise<Response>)[]>;
let calls: { model: string; key: string }[];

/** Chạy bộ chấm và tua nhanh mọi quãng chờ giữa các lần thử. */
async function run(over: Partial<Parameters<typeof autoGrade>[0]> = {}) {
  const p = autoGrade({
    kind: 'writing',
    prompt: 'x'.repeat(9000),
    parse: text => {
      const raw = JSON.parse(text) as { band?: number };
      if (!raw.band) throw new Error('no band');
      return raw;
    },
    ...over,
  });
  p.catch(() => {});
  await vi.runAllTimersAsync();
  return p;
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T07:00:00Z') });
  files.clear();
  storageBroken = false;
  replies = {};
  calls = [];
  vi.stubEnv('GEMINI_GRADE_KEY', 'paid-key');
  vi.stubEnv('GEMINI_API_KEY', 'free-key');
  vi.stubEnv('GRADE_BUDGET_USD', '');
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { model } = JSON.parse(String(init.body)) as { model: string };
    calls.push({ model, key: new Headers(init.headers).get('x-goog-api-key') ?? '' });
    const queue = replies[model] ?? [];
    const next = queue.length > 1 ? queue.shift()! : queue[0];
    if (!next) throw new Error(`unexpected call to ${model}`);
    return next();
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('autoGrade', () => {
  it('uses the paid model first and records what the call really cost', async () => {
    replies[NEON] = [() => answer('{"band":6}')];
    const out = await run();
    expect(out).toEqual({ data: { band: 6 }, label: 'Gemini 4 Neon' });
    expect(calls).toEqual([{ model: NEON, key: 'paid-key' }]);
    const usage = await readGradeUsage();
    expect(usage.spentUsd).toBeCloseTo((2500 * 3 + 7000 * 15) / 1e6, 6);
    expect(usage.byKind.writing).toMatchObject({ count: 1 });
  });

  it('switches to the free model when the budget cannot cover another call', async () => {
    files.set(LEDGER, JSON.stringify({ month: '2026-12', spentUsd: 1.9, byKind: { writing: { count: 12, usd: 1.9 }, speaking: { count: 0, usd: 0 } } }));
    replies[HELIUM] = [() => answer('{"band":6}')];
    const out = await run();
    expect(out.label).toBe('Gemini 4 Helium (free)');
    expect(calls).toEqual([{ model: HELIUM, key: 'free-key' }]);
    expect((await readGradeUsage()).spentUsd).toBe(1.9);
  });

  it('never spends more than the budget, even with many calls at once', async () => {
    replies[NEON] = [() => answer('{"band":6}', undefined)]; // không báo số token: tính mức cao nhất
    replies[HELIUM] = [() => answer('{"band":5}')];
    const all = Array.from({ length: 12 }, () => run());
    await vi.runAllTimersAsync();
    const labels = (await Promise.all(all)).map(o => o.label);
    expect(new Set(labels)).toEqual(new Set(['Gemini 4 Neon', 'Gemini 4 Helium (free)']));
    expect((await readGradeUsage()).spentUsd).toBeLessThanOrEqual(gradeBudgetUsd());
  });

  it('starts a fresh budget each month', async () => {
    files.set(LEDGER, JSON.stringify({ month: '2026-11', spentUsd: 2, byKind: { writing: { count: 9, usd: 2 }, speaking: { count: 0, usd: 0 } } }));
    replies[NEON] = [() => answer('{"band":6}')];
    expect((await run()).label).toBe('Gemini 4 Neon');
  });

  it('spends nothing when the budget file cannot be read', async () => {
    storageBroken = true;
    replies[HELIUM] = [() => answer('{"band":6}')];
    expect((await run()).label).toBe('Gemini 4 Helium (free)');
    storageBroken = false;
    files.set(LEDGER, '{"month":"2026-12"}');
    expect((await run()).label).toBe('Gemini 4 Helium (free)');
    expect(calls.every(c => c.model === HELIUM)).toBe(true);
  });

  it('retries an overloaded paid model once, gives the money back, then goes free', async () => {
    replies[NEON] = [() => failure(503, 'high demand')];
    replies[HELIUM] = [() => answer('{"band":6}')];
    const out = await run();
    expect(out.label).toBe('Gemini 4 Helium (free)');
    expect(calls.map(c => c.model)).toEqual([NEON, NEON, HELIUM]);
    expect((await readGradeUsage()).spentUsd).toBe(0);
  });

  it('asks Helium before Hydrogen, and goes round again while both are overloaded', async () => {
    vi.stubEnv('GEMINI_GRADE_KEY', '');
    replies[HELIUM] = [() => failure(503, 'high demand')];
    replies[HYDROGEN] = [() => failure(503, 'high demand'), () => answer('{"band":6}')];
    expect((await run()).label).toBe('Gemini 4 Hydrogen (free)');
    expect(calls.map(c => c.model)).toEqual([HELIUM, HYDROGEN, HELIUM, HYDROGEN]);
  });

  it('pays only once for an unusable answer', async () => {
    replies[NEON] = [() => answer('{"band":')];
    replies[HELIUM] = [() => answer('{"band":6}')];
    expect((await run()).label).toBe('Gemini 4 Helium (free)');
    expect(calls.map(c => c.model)).toEqual([NEON, HELIUM]);
    const usage = await readGradeUsage();
    expect(usage.spentUsd).toBeGreaterThan(0);
    expect(usage.byKind.writing.count).toBe(0);
  });

  it('keeps the full reservation when a paid call is cut off, because it may have been billed', async () => {
    replies[NEON] = [
      () => {
        throw new TypeError('fetch failed');
      },
    ];
    replies[HELIUM] = [() => answer('{"band":6}')];
    await run();
    expect(calls.map(c => c.model)).toEqual([NEON, HELIUM]);
    expect((await readGradeUsage()).spentUsd).toBeCloseTo(costUsd(NEON, 3000, 20_000), 6);
  });

  it('stops asking a free model that has no quota left today', async () => {
    vi.stubEnv('GEMINI_GRADE_KEY', '');
    replies[HELIUM] = [() => failure(429, 'Quota exceeded: 20 requests per day')];
    replies[HYDROGEN] = [() => failure(503, 'high demand'), () => answer('{"band":6}')];
    expect((await run()).label).toBe('Gemini 4 Hydrogen (free)');
    expect(calls.map(c => c.model)).toEqual([HELIUM, HYDROGEN, HYDROGEN]);
  });

  it('gives up with a clear message when every model stays busy', async () => {
    replies[NEON] = replies[HELIUM] = replies[HYDROGEN] = [() => failure(503, 'high demand')];
    await expect(run()).rejects.toThrow(/grade it by hand/);
  });

  it('does not call a paid key as if it were free', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'paid-key');
    replies[NEON] = [() => failure(503, 'high demand')];
    await expect(run()).rejects.toThrow(AutoGradeError);
    expect(calls.every(c => c.model === NEON)).toBe(true);
  });

  it('uses the key saved in the browser when the server has none, and says so when there is no key at all', async () => {
    vi.stubEnv('GEMINI_GRADE_KEY', '');
    vi.stubEnv('GEMINI_API_KEY', '');
    replies[HELIUM] = [() => answer('{"band":6}')];
    await run({ browserKey: 'browser-key' });
    expect(calls[0].key).toBe('browser-key');
    await expect(run()).rejects.toThrow(/not set up/);
  });
});

describe('grade budget settings', () => {
  it('defaults to 2 USD, accepts 0 to switch paid grading off, and ignores bad values', () => {
    expect(gradeBudgetUsd()).toBe(2);
    vi.stubEnv('GRADE_BUDGET_USD', '0');
    expect(gradeBudgetUsd()).toBe(0);
    vi.stubEnv('GRADE_BUDGET_USD', 'two');
    expect(gradeBudgetUsd()).toBe(2);
  });

  it('prices an unknown model at the highest known rate', () => {
    expect(costUsd('gemini-9-new', 1e6, 1e6)).toBe(costUsd('gemini-4-carbon', 1e6, 1e6));
  });

  it('names models the way Google does', () => {
    expect(modelLabel(NEON)).toBe('Gemini 4 Neon');
  });
});
