export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/**
 * Đọc từ/câu bằng giọng có sẵn của trình duyệt (ưu tiên giọng Anh-Anh).
 * `onDone(ok)` được gọi một lần khi đọc xong, bị ngắt, hoặc lỗi (ok = false: máy không đọc được).
 */
export function speak(text: string, rate = 0.9, onDone?: (ok: boolean) => void) {
  if (!canSpeak()) {
    onDone?.(false);
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  const voice =
    voices.find(v => v.lang === 'en-GB' && /natural|neural|online/i.test(v.name)) ??
    voices.find(v => v.lang === 'en-GB') ??
    voices.find(v => v.lang.startsWith('en'));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? 'en-GB';
  u.rate = rate;
  if (onDone) {
    // Có máy báo "xong" mà chưa hề đọc (thiếu bộ máy giọng nói): coi là không đọc được
    let started = false;
    u.onstart = () => {
      started = true;
    };
    u.onend = () => onDone(started);
    // Bị ngắt vì bấm nút khác thì không phải lỗi
    u.onerror = e => onDone(e.error === 'canceled' || e.error === 'interrupted');
  }
  synth.speak(u);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
