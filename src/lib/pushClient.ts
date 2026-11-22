'use client';

// Phía trình duyệt của Web Push: đăng ký service worker, xin quyền, gửi subscription lên máy chủ.

const SYNC_KEY = 'deu:push:synced';

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : 'Browser';
  return `${os} · ${br}`;
}

export interface PushServerInfo {
  configured: boolean;
  publicKey: string;
  devices: number;
}

export async function pushServerInfo(): Promise<PushServerInfo | null> {
  try {
    const r = await fetch('/api/push', { cache: 'no-store' });
    return r.ok ? ((await r.json()) as PushServerInfo) : null;
  } catch {
    return null;
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  return navigator.serviceWorker.ready;
}

/** Subscription hiện có của máy này (không xin quyền, không tạo mới). */
export async function currentPushSub(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function postSub(sub: PushSubscription): Promise<void> {
  const r = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON(), device: deviceLabel() }),
  });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${r.status}`);
}

/** Xin quyền và bật thông báo đẩy cho máy này. */
export async function enablePush(publicKey: string): Promise<PushSubscription> {
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notification permission was blocked. Allow notifications for this site in your browser settings.');
  const reg = await registration();
  const key = keyBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  // Khoá máy chủ đổi thì subscription cũ không dùng được nữa
  const old = sub?.options.applicationServerKey;
  if (sub && old && !sameBytes(new Uint8Array(old), key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await postSub(sub);
  markSynced();
  return sub;
}

export async function disablePush(): Promise<void> {
  const sub = await currentPushSub();
  if (!sub) return;
  await fetch('/api/push', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe();
}

export async function sendTestPush(sub: PushSubscription): Promise<void> {
  const r = await fetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  if (r.status === 404 || r.status === 410) throw new Error('This device is no longer registered. Turn push off and on again.');
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${r.status}`);
}

function markSynced() {
  try {
    localStorage.setItem(SYNC_KEY, new Date().toISOString().slice(0, 10));
  } catch {}
}

/**
 * Mỗi ngày một lần khi mở app: gửi lại subscription của máy này lên máy chủ,
 * phòng khi trình duyệt đã đổi subscription hoặc danh sách trên máy chủ bị mất.
 */
export async function syncPushSub(): Promise<void> {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return;
    const today = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem(SYNC_KEY) === today) return;
    const sub = await currentPushSub();
    if (!sub) return;
    await postSub(sub);
    markSynced();
  } catch {
    // Bỏ qua: lần mở app sau sẽ thử lại
  }
}
