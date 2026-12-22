import { afterEach, describe, expect, it, vi } from 'vitest';
import { speak } from './speech';

/** Bộ máy giọng nói giả: `run` quyết định các sự kiện của câu đang đọc. */
function fakeSpeech(run: (u: SpeechSynthesisUtterance) => void) {
  vi.stubGlobal('window', { speechSynthesis: { cancel: () => {}, getVoices: () => [], speak: run } });
  vi.stubGlobal('SpeechSynthesisUtterance', class {});
}
const heard = () => new Promise<boolean>(r => speak('Hello.', 0.9, r));

afterEach(() => vi.unstubAllGlobals());

describe('speak', () => {
  it('reports success after really speaking, or when interrupted by another button', async () => {
    fakeSpeech(u => {
      u.onstart?.({} as SpeechSynthesisEvent);
      u.onend?.({} as SpeechSynthesisEvent);
    });
    expect(await heard()).toBe(true);
    fakeSpeech(u => u.onerror?.({ error: 'interrupted' } as SpeechSynthesisErrorEvent));
    expect(await heard()).toBe(true);
  });

  it('reports failure when there is no speech, an error, or an end without a start', async () => {
    vi.stubGlobal('window', {});
    expect(await heard()).toBe(false);
    fakeSpeech(u => u.onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent));
    expect(await heard()).toBe(false);
    fakeSpeech(u => u.onend?.({} as SpeechSynthesisEvent));
    expect(await heard()).toBe(false);
  });
});
