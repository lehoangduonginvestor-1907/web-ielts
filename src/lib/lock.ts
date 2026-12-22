// Xếp hàng các việc dùng chung một tài nguyên (vd. đọc–gộp–ghi file tiến độ) để chúng chạy lần lượt.
// Chỉ có tác dụng trong một tiến trình máy chủ. Hàng đợi để trên globalThis vì Next có thể nạp module này nhiều lần.

const MAX_WAIT = 10_000; // việc phía trước treo quá lâu (mạng đứng) thì thôi chờ, để không kẹt mọi lượt sau

const holder = globalThis as typeof globalThis & { __sealLocks?: Map<string, Promise<void>> };
const tails = (holder.__sealLocks ??= new Map());

export async function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const before = tails.get(name);
  let release = () => {};
  const mine = new Promise<void>(r => (release = r));
  tails.set(name, mine);
  try {
    if (before) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([before, new Promise<void>(r => (timer = setTimeout(r, MAX_WAIT)))]);
      clearTimeout(timer);
    }
    return await fn();
  } finally {
    release();
    if (tails.get(name) === mine) tails.delete(name);
  }
}
