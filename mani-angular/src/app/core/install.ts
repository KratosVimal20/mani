import { signal } from '@angular/core';
import { installed } from './push';
import { Browser, WEEK, browserOf, mayAsk } from './install-rules';

/** Suggests adding MANI to the phone's home screen, where it opens full screen and can send reminders. */
const KEY = 'mani.install'; // 'never', or the time from which it may ask again. Kept per phone, also after logging out.

export const browser: Browser | null = browserOf(navigator.userAgent, navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** On a phone, and not already opened from the home screen. */
export const canInstall = () => !!browser && !installed();

function saved() { try { return localStorage.getItem(KEY); } catch { return 'never'; } } // storage blocked: it could not remember the answer
function save(v: string) { try { localStorage.setItem(KEY, v); } catch { /* nothing to remember */ } }
export const askNow = () => canInstall() && mayAsk(saved(), Date.now());
export const askLater = () => save(String(Date.now() + WEEK));
export const askNever = () => save('never');

/** Android can offer a real Install button. The browser decides when, often only after half a minute of use, so this may stay empty. */
export const installOffer = signal<any>(null);
if (browser?.os === 'android') {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installOffer.set(e); });
  addEventListener('appinstalled', () => { installOffer.set(null); askNever(); });
}
/** Must be called straight from a tap. True when the person agreed. An offer works only once. */
export async function install(): Promise<boolean> {
  const offer = installOffer(); if (!offer) return false;
  installOffer.set(null);
  await offer.prompt();
  return (await offer.userChoice).outcome === 'accepted';
}
