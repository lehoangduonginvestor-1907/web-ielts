import 'server-only';
import { withLock } from './lock';
import { readText, writeText } from './storage';

// Sổ chi phí chấm bài bằng key trả phí, để không vượt mức đặt ra mỗi tháng (mặc định 2 USD).
// Trước khi gọi model thì giữ chỗ số tiền TỐI ĐA lượt đó có thể tốn; chấm xong mới sửa lại theo số token thật.
// Nhờ vậy, máy chủ bị tắt giữa chừng thì sổ ghi dư chứ không ghi thiếu, và không lượt nào làm lố ngân sách.

const KEY = 'data/grade-usage.json';
const LOCK = 'grade-usage';

export type GradeKind = 'writing' | 'speaking';

interface KindUsage {
  count: number;
  usd: number;
}

export interface GradeUsage {
  month: string; // "2026-12", theo giờ UTC
  spentUsd: number; // gồm cả phần đang giữ chỗ
  byKind: Record<GradeKind, KindUsage>; // chỉ các lượt đã chấm xong
}

export interface Reservation {
  month: string;
  usd: number;
}

/** Giá USD cho 1 triệu token [đầu vào, đầu ra gồm cả suy luận] — ai.google.dev/gemini-api/docs/pricing, xem ngày 24/12/2026. */
const PRICES: Record<string, readonly [number, number]> = {
  'gemini-4-carbon': [4, 20],
  'gemini-4-neon': [3, 15],
  'gemini-4-hydrogen': [1.5, 7.5],
  'gemini-helium': [1.5, 7.5],
  'gemini-3.8-flash': [1.5, 7.5], // giá từ 01/01/2027
};
/** Model lạ thì tính theo giá cao nhất đã biết, để sổ không ghi thiếu. */
const UNKNOWN_PRICE = PRICES['gemini-4-carbon'];

export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const [inPrice, outPrice] = PRICES[model] ?? UNKNOWN_PRICE;
  return (inputTokens * inPrice + outputTokens * outPrice) / 1e6;
}

/** Mức chi mỗi tháng. GRADE_BUDGET_USD=0 là tắt hẳn phần trả phí; giá trị không đọc được thì dùng mặc định. */
export function gradeBudgetUsd(): number {
  const raw = process.env.GRADE_BUDGET_USD?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : 2;
}

const thisMonth = () => new Date().toISOString().slice(0, 7);

const empty = (month: string): GradeUsage => ({
  month,
  spentUsd: 0,
  byKind: { writing: { count: 0, usd: 0 }, speaking: { count: 0, usd: 0 } },
});

export async function readGradeUsage(): Promise<GradeUsage> {
  const month = thisMonth();
  const raw = await readText(KEY, true);
  if (!raw) return empty(month);
  const saved = JSON.parse(raw) as GradeUsage;
  // Sổ hỏng thì ném lỗi thay vì coi như chưa tiêu đồng nào
  if (typeof saved?.spentUsd !== 'number' || !saved.byKind) throw new Error('grade-usage.json is not readable');
  return saved.month === month ? saved : empty(month);
}

/** Giữ chỗ `usd` trong ngân sách tháng này; null khi không đủ. */
export function reserveBudget(usd: number): Promise<Reservation | null> {
  return withLock(LOCK, async () => {
    const usage = await readGradeUsage();
    if (usage.spentUsd + usd > gradeBudgetUsd()) return null;
    usage.spentUsd += usd;
    await writeText(KEY, JSON.stringify(usage));
    return { month: usage.month, usd };
  });
}

/** Thay số tiền đã giữ chỗ bằng số thật. `kind` có giá trị khi lượt đó cho ra kết quả chấm dùng được. */
export function settleBudget(r: Reservation, actualUsd: number, kind?: GradeKind): Promise<void> {
  return withLock(LOCK, async () => {
    const usage = await readGradeUsage();
    if (usage.month !== r.month) return; // lượt chấm vắt qua đầu tháng: sổ tháng cũ đã đóng
    usage.spentUsd = Math.max(0, usage.spentUsd - r.usd + actualUsd);
    if (kind) {
      usage.byKind[kind].count += 1;
      usage.byKind[kind].usd += actualUsd;
    }
    await writeText(KEY, JSON.stringify(usage));
  });
}
