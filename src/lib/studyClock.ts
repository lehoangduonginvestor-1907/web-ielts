// Đồng hồ ghi "phút học trong ngày". Quy tắc duy nhất, dùng chung cho mọi phòng học:
// chỉ đếm khi tab đang hiện VÀ người học vừa có hoạt động (phím, chuột, cuộn, chạm),
// hoặc audio đang phát, hoặc đang hội thoại Speaking (xem `isBusy`).
// Đồng hồ làm bài / thi thử là chuyện khác: từng phòng tự đếm, không đi qua đây.

/**
 * Không có hoạt động nào lâu hơn mức này thì ngừng đếm.
 * 5 phút: đọc chậm và kỹ (~80–100 từ/phút) hết một màn hình chữ (~300–400 từ của bài đọc Cambridge)
 * mất chừng 3–5 phút mới phải cuộn, nên người đọc chậm không bị trừ. Và vì một lần bỏ máy đi chỉ
 * được tính thêm tối đa 5 phút, nó không tự đủ mức 10 phút để giữ chuỗi ngày học (isActive).
 */
export const IDLE_LIMIT_MS = 5 * 60_000;

const TICK_MS = 1000;
/** Mỗi lần đếm cộng tối đa chừng này: máy ngủ rồi thức dậy thì khoảng ngủ không thành giờ học. */
const MAX_STEP_MS = 5000;

/** Phần tính toán thuần (không đụng tới DOM hay đồng hồ hệ thống). */
export function createStudyClock(start: number, startVisible: boolean) {
  let last = start; // đã tính tới thời điểm này
  let activeAt = start; // lần hoạt động gần nhất
  let visible = startVisible;
  let ms = 0;

  /** Tính khoảng từ lần gọi trước tới `now`. `busy` = đang phát audio / đang nói chuyện: coi như có hoạt động. */
  const advance = (now: number, nowVisible: boolean, busy: boolean) => {
    if (now < last) activeAt = Math.min(activeAt, now); // đồng hồ máy bị chỉnh lùi
    if (visible) {
      if (busy) activeAt = now;
      const until = Math.min(now, activeAt + IDLE_LIMIT_MS);
      ms += Math.min(MAX_STEP_MS, Math.max(0, until - last));
    } else if (nowVisible) {
      activeAt = now; // quay lại tab cũng là một hoạt động
    }
    visible = nowVisible;
    last = now;
  };

  return {
    advance,
    /** Người học vừa thao tác. Khoảng đã bỏ máy trước đó không được cộng bù. */
    touch(now: number, nowVisible: boolean, busy: boolean) {
      advance(now, nowVisible, busy);
      activeAt = now;
    },
    /** Lấy số giây tròn đã đếm; phần lẻ để dành cho lần sau. */
    take(): number {
      const s = Math.floor(ms / 1000);
      ms -= s * 1000;
      return s;
    },
  };
}

/** Có audio/video nào trong trang đang thật sự phát không (đang chờ tải thì không tính). */
export function mediaPlaying(): boolean {
  return [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some(
    m => !m.paused && !m.ended && m.readyState >= 3, // 3 = HAVE_FUTURE_DATA
  );
}

const ACTIVITY_EVENTS = ['keydown', 'input', 'pointerdown', 'pointermove', 'wheel', 'scroll', 'touchstart', 'touchmove'] as const;

export interface StudyTimeOptions {
  /** Nhận số giây học mới (số nguyên ≥ 1), định kỳ và khi ẩn tab / rời trang / dừng. */
  onFlush: (seconds: number) => void;
  /** Hoạt động mà trình duyệt không tự báo, vd. đang nói chuyện với giám khảo Speaking. */
  isBusy?: () => boolean;
  flushEveryMs?: number;
}

/** Bắt đầu đếm giờ học trên trang hiện tại; trả về hàm dừng (ghi nốt phần còn lại). */
export function trackStudyTime({ onFlush, isBusy, flushEveryMs = 30_000 }: StudyTimeOptions): () => void {
  const isVisible = () => document.visibilityState === 'visible';
  const busy = () => mediaPlaying() || !!isBusy?.();
  const clock = createStudyClock(Date.now(), isVisible());

  const tick = () => clock.advance(Date.now(), isVisible(), busy());
  const flush = () => {
    tick();
    const s = clock.take();
    if (s >= 1) onFlush(s);
  };

  let touchedAt = 0;
  let pointer = '';
  const onActivity = (e: Event) => {
    if (e.type === 'pointermove') {
      // Trang đổi bố cục dưới con trỏ đứng yên cũng có thể sinh pointermove: toạ độ không đổi thì bỏ qua
      const { screenX, screenY } = e as PointerEvent;
      const at = `${screenX},${screenY}`;
      if (at === pointer) return;
      pointer = at;
    }
    const now = Date.now();
    if (Math.abs(now - touchedAt) < TICK_MS) return; // cuộn / rê chuột bắn sự kiện liên tục
    touchedAt = now;
    clock.touch(now, isVisible(), busy());
  };
  const onVisibility = () => (isVisible() ? tick() : flush());

  const ticker = setInterval(tick, TICK_MS);
  const flusher = setInterval(flush, flushEveryMs);
  const opts = { capture: true, passive: true }; // capture: "scroll" của khung con không nổi lên window
  ACTIVITY_EVENTS.forEach(t => window.addEventListener(t, onActivity, opts));
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', flush);

  return () => {
    clearInterval(ticker);
    clearInterval(flusher);
    ACTIVITY_EVENTS.forEach(t => window.removeEventListener(t, onActivity, opts));
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', flush);
    flush();
  };
}
