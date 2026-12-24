// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStudyClock, IDLE_LIMIT_MS, trackStudyTime } from './studyClock';

const MIN = 60;
const IDLE = IDLE_LIMIT_MS / 1000;

let visibility: DocumentVisibilityState;
let logged: number;
let stop: (() => void) | undefined;

const start = (isBusy?: () => boolean) => {
  stop = trackStudyTime({ onFlush: s => (logged += s), isBusy });
};
/** Dừng đồng hồ và trả về tổng số giây đã ghi. */
const total = () => {
  stop?.();
  stop = undefined;
  return logged;
};
const wait = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);
const act = (type = 'keydown', target: EventTarget = window) => target.dispatchEvent(new Event(type));
const movePointer = (screenX: number) => window.dispatchEvent(new MouseEvent('pointermove', { screenX, screenY: 5 }));
const setVisible = (v: boolean) => {
  visibility = v ? 'visible' : 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
};
const addAudio = (state: { paused: boolean; ended?: boolean; readyState?: number }) => {
  const el = document.createElement('audio');
  const s = { ended: false, readyState: 4, ...state };
  for (const k of ['paused', 'ended', 'readyState'] as const) Object.defineProperty(el, k, { get: () => s[k] });
  document.body.append(el);
  return s;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 24, 20, 0));
  visibility = 'visible';
  logged = 0;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
});
afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('idle', () => {
  it('counts every second while the learner keeps interacting', () => {
    start();
    for (let i = 0; i < 40; i++) {
      wait(30);
      act();
    }
    expect(total()).toBe(20 * MIN);
  });

  it('does not penalise reading for 4 minutes between scrolls', () => {
    start();
    for (let i = 0; i < 5; i++) {
      wait(4 * MIN);
      act('scroll', document.body); // scroll không nổi bọt: phải bắt ở pha capture
    }
    expect(total()).toBe(20 * MIN);
  });

  it('stops at the limit, so an abandoned tab cannot reach the 10 minutes that keep a streak', () => {
    start();
    wait(63 * MIN);
    expect(total()).toBe(IDLE);
    expect(IDLE).toBeLessThan(600);
  });

  it.each(['keydown', 'input', 'pointerdown', 'wheel', 'scroll', 'touchstart', 'touchmove'])('treats %s as activity', type => {
    start();
    wait(4 * MIN);
    act(type);
    wait(4 * MIN);
    expect(total()).toBe(8 * MIN);
  });

  it('ignores pointermove events when the pointer has not moved', () => {
    start();
    movePointer(1);
    for (let i = 0; i < 20; i++) {
      wait(MIN);
      movePointer(1);
    }
    expect(total()).toBe(IDLE);
  });

  it('counts a pointer that really moves', () => {
    start();
    for (let i = 0; i < 20; i++) {
      wait(MIN);
      movePointer(i);
    }
    expect(total()).toBe(20 * MIN);
  });
});

describe('return from idle', () => {
  it('resumes from the moment of return and never credits the absence', () => {
    start();
    wait(MIN);
    act();
    wait(40 * MIN); // 5 phút đầu được tính, 35 phút sau thì không
    act();
    wait(2 * MIN);
    expect(total()).toBe(MIN + IDLE + 2 * MIN);
  });

  it('does not credit time asleep', () => {
    start();
    wait(MIN);
    vi.setSystemTime(Date.now() + 2 * 3600_000); // máy ngủ 2 tiếng, không có tick nào
    act();
    wait(MIN);
    expect(total()).toBeLessThanOrEqual(2 * MIN + 5);
    expect(logged).toBeGreaterThanOrEqual(2 * MIN);
  });
});

describe('hidden tab', () => {
  it('stops at once, even with audio playing and a conversation going on', () => {
    addAudio({ paused: false });
    start(() => true);
    wait(MIN);
    setVisible(false);
    expect(logged).toBe(MIN); // ghi ngay khi ẩn tab, phòng khi tab bị đóng luôn
    wait(30 * MIN);
    expect(total()).toBe(MIN);
  });

  it('counts again when the tab comes back, without needing another interaction', () => {
    start();
    wait(MIN);
    setVisible(false);
    wait(30 * MIN);
    setVisible(true);
    wait(4 * MIN);
    expect(total()).toBe(5 * MIN);
  });

  it('counts nothing when the page starts in a background tab', () => {
    visibility = 'hidden';
    start();
    wait(10 * MIN);
    expect(total()).toBe(0);
  });
});

describe('audio and conversation', () => {
  it('counts untouched listening for as long as the audio plays, then allows one idle limit', () => {
    const audio = addAudio({ paused: false });
    start();
    wait(30 * MIN);
    audio.paused = true;
    wait(30 * MIN);
    expect(total()).toBe(30 * MIN + IDLE);
  });

  it.each([
    ['paused', { paused: true }],
    ['ended', { paused: false, ended: true }],
    ['stuck loading', { paused: false, readyState: 1 }],
  ])('does not count %s audio as study', (_, state) => {
    addAudio(state);
    start();
    wait(20 * MIN);
    expect(total()).toBe(IDLE);
  });

  it('counts a Speaking conversation, but not a session where nobody talks any more', () => {
    let talking = true;
    start(() => talking);
    wait(12 * MIN);
    talking = false;
    wait(30 * MIN);
    expect(total()).toBe(12 * MIN + IDLE);
  });
});

describe('flushing', () => {
  it('reports whole seconds periodically and the rest on stop, without losing or repeating any', () => {
    const flushes: number[] = [];
    stop = trackStudyTime({ onFlush: s => void flushes.push(s) });
    wait(75);
    window.dispatchEvent(new Event('pagehide'));
    wait(5);
    stop();
    wait(MIN);
    expect(flushes).toEqual([30, 30, 15, 5]);
  });

  it('keeps fractions of a second for the next flush', () => {
    const c = createStudyClock(0, true);
    c.advance(1600, true, false);
    expect(c.take()).toBe(1);
    c.advance(3200, true, false);
    expect(c.take()).toBe(2);
  });

  it('survives the system clock being set back', () => {
    const c = createStudyClock(10 * 3600_000, true);
    c.advance(9 * 3600_000, true, false);
    for (let t = 1; t <= 20 * MIN; t++) c.advance(9 * 3600_000 + t * 1000, true, false);
    expect(c.take()).toBe(IDLE);
  });
});
