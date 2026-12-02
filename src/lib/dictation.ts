// Chấm chép chính tả: căn câu gõ với câu gốc theo từng từ (khoảng cách sửa ở cấp từ),
// để chỉ rõ từ nào đúng, sai chính tả / nghe nhầm, bị thiếu, hay gõ thừa.

export type DictOp =
  | { kind: 'ok'; word: string } // khớp
  | { kind: 'wrong'; word: string; typed: string } // gõ sai / nghe nhầm thành từ khác
  | { kind: 'missing'; word: string } // có trong câu gốc nhưng không gõ
  | { kind: 'extra'; typed: string }; // gõ thêm từ không có trong câu gốc

export interface DictResult {
  ops: DictOp[];
  ok: number;
  wrong: number;
  missing: number;
  extra: number;
  /** số từ (không tính dấu câu đứng riêng) của câu gốc */
  total: number;
}

// Gạch ngang / gạch chéo viết liền ("yes—actually", "10–12", "and/or") cũng tách thành hai từ
export const dictWords = (s: string) => s.split(/[\s—–−/]+/).filter(Boolean);

export const normWord = (w: string) =>
  w
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[^a-z0-9']/g, '')
    .replace(/^'+|'+$/g, '');

/** So câu gõ với câu gốc. Dấu câu đứng riêng trong câu gốc (vd. "–") được bỏ qua, không tính thiếu. */
export function compareDictation(targetText: string, typedText: string): DictResult {
  const target = dictWords(targetText).filter(w => normWord(w));
  const typed = dictWords(typedText).filter(w => normWord(w));
  const a = target.map(normWord);
  const b = typed.map(normWord);
  const n = a.length;
  const m = b.length;

  // d[i][j] = chi phí ít nhất để căn a[i..] với b[j..]. Mỗi chỉnh sửa tốn W, riêng "sai" tốn thêm 1:
  // ưu tiên ít chỉnh sửa nhất, rồi trong các cách bằng nhau thì giữ được nhiều từ đúng nhất
  // (vd. "on Monday" / "Monday morning" → thiếu "on", đúng "Monday", thừa "morning", không phải hai từ sai).
  const W = n + m + 1;
  const SUB = W + 1;
  const d = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n; i >= 0; i--)
    for (let j = m; j >= 0; j--) {
      if (i === n) d[i][j] = (m - j) * W;
      else if (j === m) d[i][j] = (n - i) * W;
      else {
        const sub = d[i + 1][j + 1] + (a[i] === b[j] ? 0 : SUB);
        d[i][j] = Math.min(sub, d[i + 1][j] + W, d[i][j + 1] + W);
      }
    }

  const ops: DictOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j] && d[i][j] === d[i + 1][j + 1]) {
      ops.push({ kind: 'ok', word: target[i] });
      i++;
      j++;
    } else if (i < n && j < m && a[i] !== b[j] && d[i][j] === d[i + 1][j + 1] + SUB) {
      ops.push({ kind: 'wrong', word: target[i], typed: typed[j] });
      i++;
      j++;
    } else if (i < n && (j === m || d[i][j] === d[i + 1][j] + W)) {
      ops.push({ kind: 'missing', word: target[i] });
      i++;
    } else {
      ops.push({ kind: 'extra', typed: typed[j] });
      j++;
    }
  }

  const count = (k: DictOp['kind']) => ops.filter(o => o.kind === k).length;
  return { ops, ok: count('ok'), wrong: count('wrong'), missing: count('missing'), extra: count('extra'), total: n };
}
