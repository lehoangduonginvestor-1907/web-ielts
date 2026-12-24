// Đọc phản hồi từ /api/{writing,speaking}/grade phía trình duyệt, cả khi app tự chấm lẫn khi người học dán JSON.
// Khi máy chủ lỗi hoặc phiên đăng nhập hết hạn, nền tảng có thể trả về trang lỗi chứ không phải JSON
// của app: đổi những trường hợp đó thành lời báo dễ hiểu thay vì "Unexpected token".

export async function readGradeResponse<T extends { feedback?: unknown; error?: string }>(
  res: Response,
  fallback: string,
): Promise<T & { feedback: NonNullable<T['feedback']> }> {
  const data = (await res.json().catch(() => null)) as T | null;
  if (res.ok && data?.feedback) return data as T & { feedback: NonNullable<T['feedback']> };
  throw new Error(data?.error || gradeStatusMessage(res.status) || fallback);
}

export function gradeStatusMessage(status: number): string | null {
  if (status === 401) return 'Your session has expired. Sign in again, then try once more — your work is saved.';
  if (status === 413) return 'This recording is too large to grade automatically. Grade it by hand below.';
  if (status === 504) return 'Grading took too long. Your work is saved — try again in a minute.';
  if (status >= 500) return 'The server had a problem. Your work is saved — try again in a minute.';
  return null;
}
