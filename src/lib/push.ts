import 'server-only';
import webpush, { WebPushError, type PushSubscription } from 'web-push';
import { readText, writeText } from './storage';

// Thông báo đẩy (Web Push) tới mọi thiết bị người học đã bấm "Bật thông báo trên máy này".
// Danh sách thiết bị lưu cạnh tiến độ: data/push-subscriptions.json (Blob trên Vercel).
const KEY = 'data/push-subscriptions.json';
const MAX_DEVICES = 10;

export interface SavedSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  device?: string; // mô tả ngắn của máy, chỉ để dễ nhận ra
  createdAt: number;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || '';
export const pushConfigured = () => !!pushPublicKey() && !!process.env.VAPID_PRIVATE_KEY?.trim();

function subject(): string {
  const s = process.env.VAPID_SUBJECT?.trim();
  if (s) return s;
  const app = process.env.APP_URL?.trim();
  return app?.startsWith('https://') ? app : 'mailto:reminder@sealielts.invalid';
}

/** Kiểm tra dữ liệu subscription trình duyệt gửi lên. */
export function parseSub(raw: unknown): Omit<SavedSub, 'createdAt' | 'device'> | null {
  const r = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!r || typeof r.endpoint !== 'string' || !r.endpoint.startsWith('https://') || r.endpoint.length > 2000) return null;
  const p256dh = r.keys?.p256dh;
  const auth = r.keys?.auth;
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint: r.endpoint, keys: { p256dh, auth } };
}

export async function listSubs(): Promise<SavedSub[]> {
  const raw = await readText(KEY, true);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? (list as SavedSub[]).filter(s => parseSub(s)) : [];
  } catch {
    return [];
  }
}

async function saveSubs(list: SavedSub[]) {
  await writeText(KEY, JSON.stringify(list));
}

export async function addSub(sub: Omit<SavedSub, 'createdAt'>): Promise<number> {
  const list = (await listSubs()).filter(s => s.endpoint !== sub.endpoint);
  list.push({ ...sub, createdAt: Date.now() });
  const kept = list.slice(-MAX_DEVICES); // giữ các máy đăng ký gần nhất
  await saveSubs(kept);
  return kept.length;
}

export async function removeSub(endpoint: string): Promise<number> {
  const list = await listSubs();
  const kept = list.filter(s => s.endpoint !== endpoint);
  if (kept.length !== list.length) await saveSubs(kept);
  return kept.length;
}

export interface PushResult {
  sent: number;
  failed: number;
  removed: number; // máy đã tắt thông báo / gỡ app: tự xoá khỏi danh sách
  errors: string[];
}

/** Gửi tới mọi máy (hoặc chỉ một máy nếu truyền onlyEndpoint). */
export async function sendPush(payload: PushPayload, onlyEndpoint?: string): Promise<PushResult> {
  const result: PushResult = { sent: 0, failed: 0, removed: 0, errors: [] };
  if (!pushConfigured()) return result;
  const all = await listSubs();
  const targets = onlyEndpoint ? all.filter(s => s.endpoint === onlyEndpoint) : all;
  if (!targets.length) return result;

  const options = {
    vapidDetails: { subject: subject(), publicKey: pushPublicKey(), privateKey: process.env.VAPID_PRIVATE_KEY!.trim() },
    TTL: 6 * 3600, // máy tắt nguồn quá 6 tiếng thì bỏ tin, khỏi nhắc lúc nửa đêm
    urgency: 'high' as const,
  };
  const body = JSON.stringify(payload);
  const gone = new Set<string>();

  await Promise.all(
    targets.map(async s => {
      try {
        await webpush.sendNotification(s as PushSubscription, body, options);
        result.sent++;
      } catch (e) {
        const code = e instanceof WebPushError ? e.statusCode : 0;
        if (code === 404 || code === 410) gone.add(s.endpoint);
        else {
          result.failed++;
          result.errors.push(`push:${code || (e as Error).message}`);
        }
      }
    }),
  );

  if (gone.size) {
    await saveSubs(all.filter(s => !gone.has(s.endpoint)));
    result.removed = gone.size;
  }
  return result;
}
