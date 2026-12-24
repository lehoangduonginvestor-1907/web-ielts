// Phát lần lượt các đoạn âm thanh (đoạn gốc, bản nói lại) bằng một thẻ audio duy nhất:
// không bao giờ chồng tiếng, và trên iPhone đoạn thứ hai vẫn phát được dù không có cú chạm mới.

export interface Clip {
  src: string | Blob;
  from?: number;
  to?: number;
}

export interface ClipPlayer {
  /** Phát các đoạn nối nhau. `onEnd(ok)` chỉ được gọi khi phát hết hoặc lỗi, không gọi khi bị dừng. */
  play: (clips: Clip[], onEnd: (ok: boolean) => void) => void;
  stop: () => void;
}

export function createClipPlayer(): ClipPlayer {
  let el: HTMLAudioElement | null = null;
  let blobUrl: string | null = null;
  let run = 0; // mỗi lượt phát một số, để sự kiện trễ của lượt cũ không ảnh hưởng lượt mới

  const clear = () => {
    if (el) {
      el.onloadedmetadata = el.ontimeupdate = el.onended = el.onerror = null;
      el.pause();
    }
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
  };

  return {
    play(clips, onEnd) {
      const me = ++run;
      const audio = (el ??= new Audio());
      const next = (i: number) => {
        clear();
        const clip = clips[i];
        if (!clip) return onEnd(true);
        let settled = false;
        const finish = (ok: boolean) => {
          if (settled || me !== run) return;
          settled = true;
          if (ok) return next(i + 1);
          clear();
          onEnd(false);
        };
        audio.onloadedmetadata = () => {
          if (clip.from) audio.currentTime = clip.from;
        };
        audio.ontimeupdate = () => {
          if (clip.to !== undefined && audio.currentTime >= clip.to) finish(true);
        };
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        audio.src = typeof clip.src === 'string' ? clip.src : (blobUrl = URL.createObjectURL(clip.src));
        audio.play().catch(() => finish(false));
      };
      next(0);
    },
    stop() {
      run++;
      clear();
    },
  };
}
