// Ghi âm micro cho các đoạn ngắn (vòng "nói lại"), và chọn định dạng ghi trình duyệt hỗ trợ.

/** Pick a browser-supported audio recording format (prefer Opus in WebM). */
export function pickRecorderMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

/** Lời báo cho từng lý do không ghi được, kèm cách xử lý. */
export function micErrorMessage(err: unknown): string {
  switch ((err as { name?: string } | null)?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access is blocked. Allow the microphone for this site in your browser’s site settings, then press Record again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No microphone was found. Plug one in or turn it on, then press Record again.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The microphone is busy in another app. Close that app, then press Record again.';
    case 'NotSupportedError':
      return 'This browser can’t record here. Open the site over https in an up-to-date Chrome, Edge or Safari.';
    default:
      return 'Recording didn’t start. Press Record to try again.';
  }
}

export interface MicTake {
  /** Xong khi ghi dừng vì bất kỳ lý do gì (bấm dừng, rút micro); micro đã được tắt. */
  done: Promise<Blob>;
  stop: () => void;
}

export async function startMicRecording(): Promise<MicTake> {
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('Recording unsupported', 'NotSupportedError');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const release = () => stream.getTracks().forEach(t => t.stop());
  try {
    const mimeType = pickRecorderMime();
    const rec = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 48000 });
    const chunks: Blob[] = [];
    const done = new Promise<Blob>(resolve => {
      rec.ondataavailable = e => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        release();
        resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
      };
    });
    rec.start();
    return {
      done,
      stop: () => {
        if (rec.state !== 'inactive') rec.stop();
      },
    };
  } catch (e) {
    release();
    throw e;
  }
}
