import { createHash } from 'node:crypto';
import 'server-only';

// Kiểm tra kết quả chấm, dù do app gọi Gemini hay do người học dán từ Gemini trong Chrome.
// Thiếu điểm một tiêu chí mà vẫn dùng thì tiêu chí đó thành 0 và kéo band tổng xuống mà không ai biết,
// nên kết quả như vậy bị từ chối.

/** Lấy phần JSON từ câu trả lời: bỏ khối suy nghĩ <think>, rào ```json, chữ thừa trước/sau. */
export function extractJson(raw: string): string {
  let s = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  return first >= 0 && last > first ? s.slice(first, last + 1) : s;
}

/** Các tiêu chí thiếu điểm hợp lệ (số 0–9), vd. ['lr', 'gra']. */
export function missingBands(assessment: unknown, keys: readonly string[]): string[] {
  const a = (assessment && typeof assessment === 'object' ? assessment : {}) as Record<string, { band?: unknown } | undefined>;
  return keys.filter(k => {
    const raw = a[k]?.band;
    const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
    return typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 9;
  });
}

/** Đọc câu trả lời của model thành kết quả chấm; ném lỗi khi JSON hỏng hoặc `problem` báo thiếu điểm. */
export function parseGrade<T extends { assessment?: unknown }>(text: string, problem: (raw: T) => string[]): T {
  const raw = JSON.parse(extractJson(text)) as T;
  if (!raw || typeof raw !== 'object' || !raw.assessment) throw new Error('no assessment in the answer');
  const missing = problem(raw);
  if (missing.length) throw new Error(`no band for ${missing.join(', ')}`);
  return raw;
}

export const hashKey = (...parts: (string | Uint8Array)[]) => {
  const h = createHash('sha256');
  for (const p of parts) {
    h.update(p);
    h.update('\u0000');
  }
  return h.digest('hex');
};

const TTL = 30 * 60_000;
const MAX_ENTRIES = 30;
const entries = new Map<string, { at: number; value: Promise<unknown> }>();

/**
 * Chạy `run` một lần cho mỗi `key`: bấm chấm lại sau khi rớt mạng thì nhận kết quả của lượt đang chấm
 * hoặc vừa chấm xong (trong 30 phút), không tốn thêm một lượt gọi model. Lượt lỗi không được nhớ.
 * Bộ nhớ nằm trong tiến trình máy chủ, nên trên Vercel chỉ có tác dụng khi cùng một instance còn ấm.
 */
export function dedupeGrade<T>(key: string, run: () => Promise<T>): Promise<T> {
  const now = Date.now();
  for (const [k, e] of entries) if (now - e.at > TTL) entries.delete(k);
  const hit = entries.get(key);
  if (hit) return hit.value as Promise<T>;

  const value = run();
  entries.set(key, { at: now, value });
  value.catch(() => {
    if (entries.get(key)?.value === value) entries.delete(key);
  });
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
  return value;
}

/** Chỉ dùng trong test. */
export function clearGradeCache() {
  entries.clear();
}
