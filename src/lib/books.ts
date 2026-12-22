// Cambridge 5–9 (đề 2006–2013): dạng câu vẫn như nay nhưng độ khó có thể không sát đề thi hiện tại.
// Chỉ để luyện thêm: không vào lộ trình gợi ý, kho luyện dạng, mở bậc, hay ước lượng band.
export const OLD_FORMAT_BEFORE = 10;

export const isOldFormatBook = (book: number) => book < OLD_FORMAT_BEFORE;

/** Số cuốn từ mã đề ("c6t1" → 6); mã không theo mẫu thì null. */
export function bookOfTestId(id: string): number | null {
  const m = /^c(\d+)t\d+$/.exec(id);
  return m ? Number(m[1]) : null;
}

export function isOldFormatTest(id: string): boolean {
  const b = bookOfTestId(id);
  return b !== null && isOldFormatBook(b);
}
