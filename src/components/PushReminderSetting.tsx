'use client';

import { useEffect, useState } from 'react';
import { BellRing, Send } from 'lucide-react';
import { currentPushSub, disablePush, enablePush, pushServerInfo, pushSupported, sendTestPush, type PushServerInfo } from '@/lib/pushClient';

type State = 'loading' | 'unsupported' | 'unconfigured' | 'off' | 'on';

/** Nhắc học bằng thông báo đẩy: đến cả khi đã đóng app (máy chủ gửi lúc 20:00 nếu hôm nay chưa học). */
export default function PushReminderSetting() {
  const [state, setState] = useState<State>('loading');
  const [info, setInfo] = useState<PushServerInfo | null>(null);
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!pushSupported()) return alive && setState('unsupported');
      const [i, s] = await Promise.all([pushServerInfo(), currentPushSub()]);
      if (!alive) return;
      setInfo(i);
      setSub(s);
      setState(!i?.configured ? 'unconfigured' : s && Notification.permission === 'granted' ? 'on' : 'off');
    })().catch(() => alive && setState('unsupported'));
    return () => {
      alive = false;
    };
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () =>
    run(async () => {
      const s = await enablePush(info!.publicKey);
      setSub(s);
      setState('on');
      await sendTestPush(s);
      setMsg('Push reminders are on for this device. A test notification is on its way.');
    });

  const turnOff = () =>
    run(async () => {
      await disablePush();
      setSub(null);
      setState('off');
      setMsg('Push reminders turned off for this device.');
    });

  const test = () =>
    run(async () => {
      await sendTestPush(sub!);
      setMsg('Test notification sent. If nothing shows up, check that notifications for this browser are allowed in your phone / OS settings.');
    });

  return (
    <div className="rounded-lg border border-line bg-paper/60 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
            <BellRing size={14} className="text-ember" /> Push reminder on this device (even when the app is closed)
          </p>
          <p className="text-xs text-muted">
            Around 20:00 each evening, if today’s flame isn’t lit yet, your phone or computer gets a notification with your streak and what’s due.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state === 'on' && (
            <button type="button" className="btn-ghost px-3 py-1.5 text-xs" disabled={busy} onClick={test}>
              <Send size={13} /> Send test
            </button>
          )}
          {(state === 'on' || state === 'off') && (
            <button
              type="button"
              className={state === 'on' ? 'btn-primary px-3 py-1.5 text-xs' : 'btn-ghost px-3 py-1.5 text-xs'}
              disabled={busy}
              onClick={state === 'on' ? turnOff : turnOn}
            >
              {busy ? 'Working…' : state === 'on' ? 'Push on' : 'Enable push'}
            </button>
          )}
        </div>
      </div>
      {state === 'unsupported' && <p className="mt-2 text-xs text-ink-2">This browser can’t receive push notifications. Use Chrome on Android or on your computer.</p>}
      {state === 'unconfigured' && (
        <p className="mt-2 text-xs text-ink-2">
          Not set up on the server yet: add <code>VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> (see DEPLOY.md).
        </p>
      )}
      {state === 'on' && info && info.devices > 1 && <p className="mt-2 text-xs text-muted">{info.devices} devices receive reminders.</p>}
      {msg && <p className="mt-2 text-xs text-ink-2">{msg}</p>}
    </div>
  );
}
