import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Attempt, Store } from '@/lib/types';

// Chạy trong một thư mục tạm riêng: không được chạm vào data/ thật hay kho Blob
const dir = vi.hoisted(() => {
  delete process.env.BLOB_READ_WRITE_TOKEN;
  return { path: '' };
});
vi.mock('@/lib/session', () => ({ currentRole: async () => 'learner' }));

import { PUT } from './route';

dir.path = fs.mkdtempSync(path.join(os.tmpdir(), 'sealielts-progress-'));
vi.spyOn(process, 'cwd').mockReturnValue(dir.path);
const file = path.join(dir.path, 'data', 'progress.json');

afterAll(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir.path, { recursive: true, force: true });
});
beforeEach(() => fs.rmSync(path.join(dir.path, 'data'), { recursive: true, force: true }));

const attempt = (id: string) =>
  ({ id, testId: 'c12t5', skill: 'reading', units: [1], mode: 'practice', startedAt: 1, finishedAt: 2, seconds: 1, answers: {}, results: {}, types: {}, score: 0, total: 1 }) as Attempt;
const store = (ids: string[], updatedAt: number) =>
  ({
    version: 1,
    updatedAt,
    attempts: ids.map(attempt),
    drafts: {},
    days: {},
    journal: {},
    words: [],
    mistakes: {},
    highlights: {},
    freezes: 0,
    frozenDays: [],
    lessons: {},
  }) as Store;
const put = (s: Store, base: number) => PUT(new Request('http://localhost/api/progress', { method: 'PUT', body: JSON.stringify({ store: s, base }) }));
const saved = () => JSON.parse(fs.readFileSync(file, 'utf8')).store as Store;

describe('PUT /api/progress khi có nhiều lượt lưu cùng lúc', () => {
  it('cùng một bản gửi nhiều lần cùng lúc (rời trang): lượt nào cũng thành công', async () => {
    const all = await Promise.all(Array.from({ length: 8 }, () => put(store(['a'], 100), 0)));
    expect(all.map(r => r.status)).toEqual(Array(8).fill(200));
    expect(saved().attempts.map(a => a.id)).toEqual(['a']);
    expect(fs.readdirSync(path.dirname(file)).filter(f => f.endsWith('.tmp'))).toEqual([]);
  });

  it('hai máy lưu cùng lúc, nội dung khác nhau: gộp cả hai, không bản nào đè bản nào', async () => {
    const first = (await (await put(store(['a'], 100), 0)).json()) as { updatedAt: number };
    const [x, y] = await Promise.all([put(store(['a', 'x'], 200), first.updatedAt), put(store(['a', 'y'], 201), first.updatedAt)]);
    expect([x.status, y.status]).toEqual([200, 200]);
    expect(
      saved()
        .attempts.map(a => a.id)
        .sort(),
    ).toEqual(['a', 'x', 'y']);
  });

  it('một lượt lưu hỏng không chặn các lượt sau', async () => {
    const rename = vi.spyOn(fs.promises, 'rename').mockRejectedValueOnce(new Error('disk'));
    const [bad, good] = await Promise.allSettled([put(store(['a'], 100), 0), put(store(['b'], 101), 0)]);
    rename.mockRestore();
    expect(bad.status).toBe('rejected');
    expect(good.status === 'fulfilled' && good.value.status).toBe(200);
    expect(saved().attempts.map(a => a.id)).toEqual(['b']);
  });
});
