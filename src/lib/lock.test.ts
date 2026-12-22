import { afterEach, describe, expect, it, vi } from 'vitest';
import { withLock } from './lock';

afterEach(() => vi.useRealTimers());

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

describe('withLock', () => {
  it('chạy lần lượt theo thứ tự gọi, trả đúng kết quả từng việc', async () => {
    const log: string[] = [];
    const job = (id: string, ms: number) =>
      withLock('t', async () => {
        log.push(`${id}+`);
        await wait(ms);
        log.push(`${id}-`);
        return id;
      });
    expect(await Promise.all([job('a', 15), job('b', 1), job('c', 5)])).toEqual(['a', 'b', 'c']);
    expect(log).toEqual(['a+', 'a-', 'b+', 'b-', 'c+', 'c-']);
  });

  it('khác tên thì không chờ nhau', async () => {
    const log: string[] = [];
    await Promise.all([
      withLock('x', async () => {
        await wait(15);
        log.push('x');
      }),
      withLock('y', async () => void log.push('y')),
    ]);
    expect(log).toEqual(['y', 'x']);
  });

  it('việc trước lỗi: lỗi trả về đúng chỗ, việc sau vẫn chạy', async () => {
    const bad = withLock('t', async () => {
      throw new Error('hỏng');
    });
    const good = withLock('t', async () => 'ok');
    await expect(bad).rejects.toThrow('hỏng');
    expect(await good).toBe('ok');
  });

  it('việc trước treo mãi: việc sau chỉ chờ tối đa 10 giây', async () => {
    vi.useFakeTimers();
    void withLock('t', () => new Promise(() => {}));
    let done = false;
    const next = withLock('t', async () => void (done = true));
    await vi.advanceTimersByTimeAsync(9_900);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    await next;
    expect(done).toBe(true);
  });
});
