// Vòng sửa bài Writing: bản 1 đã chấm → viết lại bản 2 → so hai bản và xem lỗi nào đã xử lý.
import type { WritingAttempt, WritingFeedback, WritingSentenceFix } from './types';

export const isRevision = (a: Pick<WritingAttempt, 'revisionOf'>) => !!a.revisionOf;

/** Chuẩn hoá để so câu: thường hoá, gộp khoảng trắng, đồng nhất nháy. */
export const normText = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

/** Bản thứ mấy của bài (bản gốc = 1), lần theo chuỗi revisionOf. */
export function versionOf(a: WritingAttempt, list: WritingAttempt[]): number {
  let v = 1;
  let cur: WritingAttempt | undefined = a;
  const seen = new Set<string>();
  while (cur?.revisionOf && !seen.has(cur.id)) {
    seen.add(cur.id);
    v++;
    const parent: string = cur.revisionOf;
    cur = list.find(x => x.id === parent);
  }
  return v;
}

export type FixStatus = 'applied' | 'changed' | 'still';

/**
 * Câu cần sửa của bản trước đã được xử lý trong bản mới chưa:
 * - applied: câu gốc không còn và câu gợi ý (hoặc gần như nguyên văn) có trong bài mới
 * - changed: câu gốc không còn, đã viết lại theo cách khác
 * - still: câu gốc vẫn còn nguyên trong bài mới
 */
export function fixStatus(fix: WritingSentenceFix, newText: string): FixStatus {
  const t = normText(newText);
  const orig = normText(fix.original);
  const improved = normText(fix.improved);
  // Câu gợi ý có thể chứa nguyên câu gốc (thêm từ nối, thêm mệnh đề): xét câu gợi ý trước
  if (improved && improved !== orig && t.includes(improved)) return 'applied';
  if (orig && t.includes(orig)) return 'still';
  return 'changed';
}

const normChar = (c: string) => {
  if (/[‘’`´]/.test(c)) return "'";
  if (/[“”]/.test(c)) return '"';
  if (/[–—]/.test(c)) return '-';
  return c.toLowerCase();
};

/**
 * Vị trí của một câu trong bài, so theo cùng cách chuẩn hoá với normText (hoa/thường, nháy cong,
 * gạch dài, khoảng trắng / xuống dòng thừa), trả về chỉ số trên văn bản gốc để tô đúng chỗ.
 */
export function locateInText(text: string, needle: string): { start: number; end: number } | null {
  const n = normText(needle);
  if (!n) return null;
  let norm = '';
  const map: number[] = []; // vị trí ký tự chuẩn hoá → vị trí trong văn bản gốc
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (/\s/.test(c)) {
      if (norm && !norm.endsWith(' ')) {
        norm += ' ';
        map.push(i);
      }
      continue;
    }
    for (const ch of normChar(c)) {
      norm += ch;
      map.push(i);
    }
  }
  const at = norm.indexOf(n);
  if (at < 0) return null;
  return { start: map[at], end: map[at + n.length - 1] + 1 };
}

/** Câu sửa có tìm thấy trong bài không (để bấm vào là nhảy tới đúng chỗ). */
export const fixInText = (fix: WritingSentenceFix, text: string) => !!locateInText(text, fix.original);

/**
 * Những việc nên sửa trước (dùng chung cho Writing và Speaking): ưu tiên câu nằm ở tiêu chí điểm thấp nhất
 * và lỗi lặp lại nhiều lần, cố chọn các lỗi khác loại. `usable` loại câu không dùng được.
 */
export function pickFocus<F extends { criterion: string; errorPattern?: string }>(
  fixes: F[],
  bandOf: (f: F) => number,
  n = 2,
  usable: (f: F) => boolean = () => true,
): number[] {
  const patternCount = new Map<string, number>();
  for (const f of fixes) {
    const k = (f.errorPattern ?? '').trim().toLowerCase();
    if (k) patternCount.set(k, (patternCount.get(k) ?? 0) + 1);
  }
  const ranked = fixes
    .map((f, idx) => {
      const k = (f.errorPattern ?? '').trim().toLowerCase();
      const score = (9 - bandOf(f)) * 2 + ((k ? patternCount.get(k)! : 1) - 1) * 1.5;
      return { idx, k: k || `${f.criterion}#${idx}`, score, ok: usable(f) };
    })
    .filter(x => x.ok)
    .sort((a, b) => b.score - a.score || a.idx - b.idx);

  const out: number[] = [];
  const kinds = new Set<string>();
  for (const r of ranked) {
    if (out.length >= n) break;
    if (kinds.has(r.k)) continue;
    kinds.add(r.k);
    out.push(r.idx);
  }
  for (const r of ranked) {
    if (out.length >= n) break;
    if (!out.includes(r.idx)) out.push(r.idx);
  }
  return out;
}

/** Hai việc nên sửa trước của bài Writing: chỉ lấy câu tìm được trong bài. */
export const pickFocusFixes = (fb: WritingFeedback, text: string, n = 2): number[] =>
  pickFocus(fb.sentenceFixes, f => fb.scores[f.criterion] ?? fb.scores.overall, n, f => fixInText(f, text));

export interface DiffSeg {
  kind: 'same' | 'add' | 'del';
  text: string;
}

/** So hai bản theo từ (giữ nguyên khoảng trắng, xuống dòng) để tô phần thêm / bỏ. */
const MAX_DIFF_CELLS = 4_000_000; // ~16 MB; bài IELTS thật chỉ vài trăm nghìn ô

export function diffWords(before: string, after: string): DiffSeg[] {
  const A = before.match(/\s+|[^\s]+/g) ?? [];
  const B = after.match(/\s+|[^\s]+/g) ?? [];
  // Phần đầu và cuối giống nhau thì không cần đưa vào bảng
  let pre = 0;
  while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0;
  while (suf < A.length - pre && suf < B.length - pre && A[A.length - 1 - suf] === B[B.length - 1 - suf]) suf++;
  const a = A.slice(pre, A.length - suf);
  const b = B.slice(pre, B.length - suf);
  const head = A.slice(0, pre).join('');
  const tail = A.slice(A.length - suf).join('');
  const wrap = (mid: DiffSeg[]): DiffSeg[] => {
    const out: DiffSeg[] = [];
    if (head) out.push({ kind: 'same', text: head });
    for (const s of mid) {
      const last = out[out.length - 1];
      if (last && last.kind === s.kind) last.text += s.text;
      else out.push({ ...s });
    }
    if (tail) {
      const last = out[out.length - 1];
      if (last && last.kind === 'same') last.text += tail;
      else out.push({ kind: 'same', text: tail });
    }
    return out;
  };
  const n = a.length;
  const m = b.length;
  // Văn bản quá dài (dán nhầm cả trang): không so từng từ, chỉ báo bỏ / thêm cả khối
  if ((n + 1) * (m + 1) > MAX_DIFF_CELLS) {
    return wrap([
      ...(n ? [{ kind: 'del' as const, text: a.join('') }] : []),
      ...(m ? [{ kind: 'add' as const, text: b.join('') }] : []),
    ]);
  }
  // LCS trên mảng phẳng để đỡ tốn bộ nhớ
  const w = m + 1;
  const dp = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);

  const out: DiffSeg[] = [];
  const push = (kind: DiffSeg['kind'], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push('same', a[i]);
      i++;
      j++;
    } else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) push('del', a[i++]);
    else push('add', b[j++]);
  }
  while (i < n) push('del', a[i++]);
  while (j < m) push('add', b[j++]);
  return wrap(out);
}
