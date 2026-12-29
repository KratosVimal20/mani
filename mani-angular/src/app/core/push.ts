/** Bill reminders on this phone or browser. The server sends them; public/sw.js shows them. */
export type PushState = 'on' | 'off' | 'blocked' | 'install' | 'unsupported';

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export const needsInstall = () => isApple() && !installed();

async function current(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  return (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) || null;
}

export async function pushState(): Promise<PushState> {
  if (needsInstall()) return 'install'; // iPhones only allow notifications for apps on the home screen
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && await current() ? 'on' : 'off';
}

/** Must be called straight from a tap: iPhones refuse the question otherwise. */
export async function subscribe(serverKey: Promise<string>): Promise<PushSubscription | null> {
  if (await Notification.requestPermission() !== 'granted') return null;
  const key = Uint8Array.from(atob((await serverKey).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  await navigator.serviceWorker.register('sw.js');
  const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe(); // it may belong to an earlier server key
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

export async function unsubscribe(): Promise<string> {
  const s = await current();
  if (s) await s.unsubscribe();
  return s?.endpoint || '';
}
export { current as currentSubscription };
