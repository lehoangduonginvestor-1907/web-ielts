import { addSub, listSubs, parseSub, pushConfigured, pushPublicKey, removeSub } from '@/lib/push';
import { currentRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

const denied = () => new Response('Unauthorized', { status: 401 });

// Khoá công khai VAPID + số máy đã bật thông báo
export async function GET() {
  if ((await currentRole()) !== 'learner') return denied();
  const devices = pushConfigured() ? (await listSubs()).length : 0;
  return Response.json(
    { configured: pushConfigured(), publicKey: pushPublicKey(), devices },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

// Lưu máy này vào danh sách nhận nhắc học
export async function POST(req: Request) {
  if ((await currentRole()) !== 'learner') return denied();
  if (!pushConfigured()) return Response.json({ error: 'Push is not configured on the server (VAPID keys missing).' }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { subscription?: unknown; device?: unknown } | null;
  const sub = parseSub(body?.subscription);
  if (!sub) return Response.json({ error: 'Invalid subscription' }, { status: 400 });
  const device = typeof body?.device === 'string' ? body.device.slice(0, 80) : undefined;
  const devices = await addSub({ ...sub, ...(device ? { device } : {}) });
  return Response.json({ ok: true, devices });
}

// Bỏ máy này khỏi danh sách
export async function DELETE(req: Request) {
  if ((await currentRole()) !== 'learner') return denied();
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== 'string') return Response.json({ error: 'Missing endpoint' }, { status: 400 });
  const devices = await removeSub(body.endpoint);
  return Response.json({ ok: true, devices });
}
