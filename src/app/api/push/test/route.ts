import { pushConfigured, sendPush } from '@/lib/push';
import { currentRole } from '@/lib/session';

export const dynamic = 'force-dynamic';

// Gửi thử một thông báo tới đúng máy vừa bấm nút
export async function POST(req: Request) {
  if ((await currentRole()) !== 'learner') return new Response('Unauthorized', { status: 401 });
  if (!pushConfigured()) return Response.json({ error: 'Push is not configured on the server (VAPID keys missing).' }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== 'string') return Response.json({ error: 'Missing endpoint' }, { status: 400 });
  const r = await sendPush(
    {
      title: '🔥 SealIELTS reminders are on',
      body: 'This is how your evening streak reminder will look on this device.',
      url: '/',
      tag: 'sealielts-test',
    },
    body.endpoint,
  );
  if (!r.sent) return Response.json({ ok: false, ...r }, { status: r.removed ? 410 : r.failed ? 502 : 404 });
  return Response.json({ ok: true, ...r });
}
