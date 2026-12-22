// Sự kiện theo mùa: Giáng sinh. Lặp lại mỗi năm, tính theo ngày trên máy người học (như streak).
// Muốn đổi ngày hay số vé tặng thì sửa ở đây.
export const NOEL = {
  from: '12-24', // mở quà, Wrapped và giao diện Giáng sinh
  themeTo: '12-25', // ngày cuối của giao diện Giáng sinh
  to: '12-31', // ngày cuối còn mở quà và xem Wrapped (phòng khi người học nghỉ đúng hai ngày lễ)
  freezes: 3, // số vé nghỉ tặng thêm, được vượt mức giữ tối đa thông thường
};

export interface Season {
  id: string; // khoá ghi nhận quà, vd. "noel-2026"
  year: number;
  themed: boolean; // có đổi giao diện không
  preview: boolean; // xem trước bằng ?event=noel: không ghi gì vào dữ liệu học
}

/** Sự kiện đang mở vào ngày `today` (YYYY-MM-DD), hoặc null. */
export function seasonOn(today: string): Season | null {
  const year = Number(today.slice(0, 4));
  const md = today.slice(5);
  if (md < NOEL.from || md > NOEL.to) return null;
  return { id: `noel-${year}`, year, themed: md <= NOEL.themeTo, preview: false };
}

/** Bản xem trước, dùng khi chưa tới ngày. */
export function previewSeason(today: string): Season {
  const year = Number(today.slice(0, 4));
  return { id: `noel-${year}`, year, themed: true, preview: true };
}
