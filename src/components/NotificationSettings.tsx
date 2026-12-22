import { useEffect, useState } from 'react';
import { X, Bell } from 'lucide-react';

function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
function keyBytes(key: string) {
  return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(key.length/4)*4,'=')), c => c.charCodeAt(0));
}
async function request(method = 'GET', body?: unknown) {
  const r = await fetch('/api/notifications', { method, credentials:'same-origin', cache:'no-store',
    ...(body ? { headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : {}) });
  const data = r.status === 204 ? {} : await r.json();
  if (!r.ok) throw Error(data.error ?? 'Notification settings unavailable.');
  return data;
}
// Check without showing an OS permission dialog; its request must remain a user gesture.
export async function shouldOfferNotificationSetup() {
  if (!supported() || Notification.permission === 'denied') return false;
  try {
    const config = await request();
    if (!config.publicKey) return false;
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return true;
    const status = await request('POST', { action: 'status', endpoint: subscription.endpoint });
    return !status.enabled;
  } catch { return false; } // No prompt when configuration or access cannot be checked.
}

export function NotificationSettings({ onClose, onboarding = false }: { onClose: () => void; onboarding?: boolean }) {
  const [config,setConfig] = useState<{publicKey:string|null;directoryReminder:boolean}|null>(null);
  const [registration,setRegistration] = useState<ServiceWorkerRegistration|null>(null);
  const [enabled,setEnabled] = useState(false);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const available = supported();
  useEffect(() => {
    let live = true;
    async function load() {
      try {
        const c = await request();
        if (!live) return;
        setConfig(c);
        if (!available || !c.publicKey) return;
        await navigator.serviceWorker.register('/atlas-notifications-sw.js');
        const reg = await navigator.serviceWorker.ready;
        if (!live) return;
        setRegistration(reg);
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          const status = await request('POST',{ action:'status',endpoint:sub.endpoint });
          if (live) setEnabled(status.enabled);
        }
      } catch(e) { if(live) setMessage((e as Error).message); }
    }
    void load();
    return () => {live=false;};
  }, [available]);
  async function enable() {
    if (!registration || !config?.publicKey) return;
    setBusy(true); setMessage('');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw Error('Notifications are not allowed. Check the device settings and try again.');
      const sub = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.publicKey)});
      await request('POST',sub.toJSON());
      setEnabled(true); setMessage('Notifications are enabled for this Atlas account on this device.');
    } catch(e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }
  async function disable() {
    if (!registration) return;
    setBusy(true); setMessage('');
    try {
      const sub = await registration.pushManager.getSubscription();
      if (sub) { await request('DELETE',{endpoint:sub.endpoint}); await sub.unsubscribe(); }
      setEnabled(false); setMessage('Notifications are off on this device.');
    } catch(e) { setMessage((e as Error).message); }
    finally {setBusy(false);}
  }
  async function test() {
    setBusy(true); setMessage('');
    try {
      const sub = await registration?.pushManager.getSubscription();
      if(!sub) throw Error('Enable notifications first.');
      await request('POST',{action:'test',endpoint:sub.endpoint});
      setMessage('Test accepted by the push service. Check your device notification center.');
    } catch(e) {setMessage((e as Error).message);}
    finally {setBusy(false);}
  }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4">
    <section role="dialog" aria-modal="true" aria-labelledby="atlas-notify-title" className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2"><h2 id="atlas-notify-title" className="flex items-center gap-2 text-lg font-bold"><Bell className="h-5 w-5" /> {onboarding && !enabled ? 'Enable Atlas notifications?' : 'Notifications'}</h2><button onClick={onClose} aria-label="Close notifications" className="grid h-10 w-10 place-items-center rounded-lg border"><X className="h-5 w-5" /></button></div>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Atlas sends reminders to your signed-in account and this device, independently of Bullock OS. You can turn them off anytime.</p>
      {config?.directoryReminder && <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100"><strong>Monthly directory refresh</strong><p>First Sunday of each month, Mountain Time, in the morning. Only your account receives this reminder.</p></div>}
      {!available ? <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">On iPhone, add Ward Atlas to your Home Screen from Safari, then open it from that icon and enable notifications here. A supported browser is required.</p>
        : config && !config.publicKey ? <p className="mt-3 text-sm">Notifications are not configured yet.</p>
        : <div className="mt-4 flex flex-wrap gap-2">
          <button disabled={busy || !registration || !config?.publicKey} onClick={() => void (enabled ? disable() : enable())} className="min-h-11 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{enabled ? 'Disable on this device' : 'Enable notifications'}</button>
          {enabled && <button disabled={busy} onClick={() => void test()} className="min-h-11 rounded-lg border px-4 py-2 text-sm">Send test</button>}
        </div>}
      {onboarding && !enabled && <button onClick={onClose} className="mt-3 min-h-11 rounded-lg px-4 py-2 text-sm font-medium underline">Not now</button>}
      {message && <p role="status" className="mt-3 text-sm break-words">{message}</p>}
    </section>
  </div>;
}
