// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Store } from './types';
import { getStore, saveWritingDraft, useStore } from './store';

// Rời trang: các phòng cất nháp trong pagehide / visibilitychange, còn store phải gửi đúng một lần, kèm nháp mới nhất
const puts: Store[] = [];
let visibility: DocumentVisibilityState = 'visible';

const draft = (text: string) => saveWritingDraft({ promptId: 'p', mode: 'full', text, stepTexts: [], seconds: 1, startedAt: 1 });
const settle = () => act(async () => void (await new Promise(r => setTimeout(r, 20))));

beforeAll(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  vi.stubGlobal('fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'PUT') return Response.json({ store: null });
    puts.push((JSON.parse(String(init.body)) as { store: Store }).store);
    return Response.json({ ok: true, updatedAt: Date.now() });
  });
  const root = createRoot(document.createElement('div'));
  const Probe = () => (useStore(), null);
  await act(async () => root.render(createElement(Probe)));
  await settle();
});
afterEach(() => {
  puts.length = 0;
  visibility = 'visible';
});

describe('lưu lên máy chủ khi rời trang', () => {
  it('pagehide rồi visibilitychange: chỉ gửi một lần, có nháp cất trong lúc rời trang', async () => {
    const onHide = () => draft('cất ở pagehide');
    const onVis = () => draft('cất ở visibilitychange');
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    window.dispatchEvent(new Event('pagehide'));
    visibility = 'hidden';
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    await settle();
    window.removeEventListener('pagehide', onHide);
    document.removeEventListener('visibilitychange', onVis);
    expect(puts.map(s => s.writingDrafts?.p.text)).toEqual(['cất ở visibilitychange']);
  });

  it('tab đang ẩn sẵn mà bị đóng (chỉ có pagehide): vẫn gửi', async () => {
    visibility = 'hidden';
    draft('sửa lúc đang ẩn');
    window.dispatchEvent(new Event('pagehide'));
    await settle();
    expect(puts.map(s => s.writingDrafts?.p.text)).toEqual(['sửa lúc đang ẩn']);
    expect(getStore().writingDrafts?.p.text).toBe('sửa lúc đang ẩn');
  });
});
